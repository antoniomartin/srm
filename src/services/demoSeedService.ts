/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { collection, doc, getDocs, limit, query, writeBatch } from 'firebase/firestore';
import { db, getUserCollectionPath, sanitizeForFirestore } from '../firebase';
import { buildDemoDataset } from '../data/demoDataset';

const seedingUids = new Set<string>();

/**
 * Populates a brand-new user account with the SRM demo dataset once.
 * Never overwrites existing user data if `empresas` already has any documents.
 */
export async function seedDemoDataForUser(uid: string): Promise<boolean> {
  if (!uid || seedingUids.has(uid)) return false;
  seedingUids.add(uid);

  try {
    const existingEmpresasSnap = await getDocs(
      query(collection(db, getUserCollectionPath('empresas', uid)), limit(1))
    );

    if (!existingEmpresasSnap.empty) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'app_users', uid), { demoSeeded: true }, { merge: true });
      await batch.commit();
      return false;
    }

    const dataset = buildDemoDataset();
    const batch = writeBatch(db);

    const writeCollection = (colName: string, items: Array<{ id?: string }>) => {
      const colPath = getUserCollectionPath(colName, uid);
      for (const item of items) {
        if (!item.id) continue;
        const { id: _id, ...rest } = item;
        batch.set(doc(db, colPath, item.id), sanitizeForFirestore(rest));
      }
    };

    writeCollection('empresas', dataset.empresas);
    writeCollection('contactos', dataset.contactos);
    writeCollection('interacciones', dataset.interacciones);
    writeCollection('relaciones', dataset.relaciones);
    writeCollection('documentos', dataset.documentos);

    batch.set(doc(db, 'app_users', uid), { demoSeeded: true }, { merge: true });
    await batch.commit();

    return true;
  } catch (err) {
    console.warn('Notice seeding demo data for new user:', err);
    return false;
  } finally {
    seedingUids.delete(uid);
  }
}
