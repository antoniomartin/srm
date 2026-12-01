/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  addDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  getDocs, 
  onSnapshot, 
  serverTimestamp,
  getDocFromServer,
  writeBatch,
  FirestoreError
} from 'firebase/firestore';

// Default Firebase Config (the user's project)
const firebaseConfig = {
  apiKey: "AIzaSyBz4x-M0SUWOSnL86sdN44vVBhKXakrJFY",
  authDomain: "my-srm-82dfc.firebaseapp.com",
  projectId: "my-srm-82dfc",
  storageBucket: "my-srm-82dfc.firebasestorage.app",
  messagingSenderId: "400960013428",
  appId: "1:400960013428:web:de159b0828b17c8a1e3d21"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
auth.languageCode = 'es';
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Recursively removes undefined values from objects and arrays so Firestore
 * does not reject writes with "Unsupported field value: undefined".
 * Also sanitizes NaN or non-finite numbers to null to avoid Firestore conversion errors.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === undefined) return undefined as any;
  if (typeof data === 'number') {
    if (isNaN(data) || !isFinite(data)) return null as any;
    return data;
  }
  if (data === null || typeof data !== 'object') return data;
  if (data instanceof Date) return data;
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as any;
  }
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) {
      clean[key] = sanitizeForFirestore(val);
    }
  }
  return clean as T;
}

/**
 * High-performance batch saving/updating helper using Firestore writeBatch in chunks of 400.
 */
export async function batchSaveDocuments(colName: string, items: { id?: string; data: any }[]): Promise<string[]> {
  if (!items || items.length === 0) return [];
  const path = getUserCollectionPath(colName);
  const CHUNK_SIZE = 400;
  const resultIds: string[] = [];

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of chunk) {
      const sanitized = sanitizeForFirestore(item.data);
      if (item.id) {
        const docRef = doc(db, path, item.id);
        batch.set(docRef, sanitized, { merge: true });
        resultIds.push(item.id);
      } else {
        const docRef = doc(collection(db, path));
        batch.set(docRef, {
          ...sanitized,
          fecha_creacion: sanitized?.fecha_creacion || new Date().toISOString()
        });
        resultIds.push(docRef.id);
      }
    }

    await batch.commit();
  }

  return resultIds;
}

// Test Connection on boot
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration or connection.");
    }
  }
}

// Path helper
export function getUserCollectionPath(colName: string, targetUid?: string) {
  const uid = targetUid || auth.currentUser?.uid;
  if (!uid) throw new Error("User must be authenticated to access Firestore.");
  return `users/${uid}/${colName}`;
}

// Check offline status helper
export function isOfflineError(error: any): boolean {
  return error && error.code === 'unavailable';
}
