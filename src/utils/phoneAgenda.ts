/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Contacto, Empresa, ContactoDatoAdicional, EmpresaTipo } from '../types';
import { generateVCard } from './shareContact';

export type DuplicateResolutionAction = 'skip' | 'merge' | 'overwrite' | 'create_new';
export type CompanyAssignMode = 'existing' | 'auto_create' | 'none';

export interface DuplicateMatchInfo {
  existingId: string;
  existingNombre: string;
  reason: 'email' | 'telefono' | 'nombre';
}

export interface ParsedPhoneContact {
  nombre: string;
  cargo?: string;
  empresaNombre?: string;
  assignedEmpresaId?: string;
  companyMode?: CompanyAssignMode;
  newCompanyTipo?: EmpresaTipo;
  telefono?: string;
  telefonosAdicionales?: ContactoDatoAdicional[];
  email?: string;
  emailsAdicionales?: ContactoDatoAdicional[];
  linkedin?: string;
  cumpleanos?: string;
  notas?: string;
  source?: 'phone' | 'vcard' | 'linkedin' | 'csv';
  selected?: boolean;
  discarded?: boolean;
  previouslyDiscarded?: boolean;
  isDuplicate?: boolean;
  duplicateMatch?: DuplicateMatchInfo | null;
  duplicateAction?: DuplicateResolutionAction;
}

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'hotmail.es',
  'outlook.com',
  'outlook.es',
  'live.com',
  'msn.com',
  'yahoo.com',
  'yahoo.es',
  'icloud.com',
  'me.com',
  'proton.me',
  'protonmail.com',
  'telefonica.net',
  'movistar.es',
]);

const makeDatoId = (prefix: string) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

export function getImportSourceTag(source?: ParsedPhoneContact['source']): string {
  if (source === 'linkedin') return 'LinkedIn';
  if (source === 'vcard') return 'vCard';
  if (source === 'csv') return 'CSV';
  return 'Agenda';
}

/**
 * Comprueba si el navegador actual soporta la Contact Picker API nativa (disponible en Android Chrome/Edge/Samsung).
 */
export function isContactPickerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window;
}

/**
 * Abre el selector nativo de contactos del sistema operativo móvil.
 */
export async function pickContactsFromPhone(): Promise<ParsedPhoneContact[]> {
  if (!isContactPickerSupported()) {
    throw new Error('Contact Picker API no está soportada en este navegador o dispositivo.');
  }

  const nav = navigator as any;
  const props = ['name', 'tel', 'email'];
  const opts = { multiple: true };

  try {
    const rawContacts = await nav.contacts.select(props, opts);
    if (!rawContacts || !Array.isArray(rawContacts)) {
      return [];
    }

    return rawContacts.map((c: any) => {
      const nombre = c.name && c.name[0] ? String(c.name[0]).trim() : '';
      const tels: string[] = Array.isArray(c.tel)
        ? Array.from(new Set(c.tel.map((t: any) => String(t || '').trim()).filter(Boolean)))
        : [];
      const emails: string[] = Array.isArray(c.email)
        ? Array.from(new Set(c.email.map((e: any) => String(e || '').trim()).filter(Boolean)))
        : [];

      const telefono = tels[0] || '';
      const telefonosAdicionales: ContactoDatoAdicional[] = tels.slice(1).map((val) => ({
        id: makeDatoId('tel'),
        etiqueta: 'Otro',
        valor: val,
      }));

      const email = emails[0] || '';
      const emailsAdicionales: ContactoDatoAdicional[] = emails.slice(1).map((val) => ({
        id: makeDatoId('mail'),
        etiqueta: 'Personal',
        valor: val,
      }));

      return {
        nombre: nombre || 'Sin nombre',
        telefono,
        ...(telefonosAdicionales.length > 0 ? { telefonosAdicionales } : {}),
        email,
        ...(emailsAdicionales.length > 0 ? { emailsAdicionales } : {}),
        source: 'phone' as const,
        selected: true,
      };
    });
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return [];
    }
    console.error('Error al acceder a los contactos del teléfono:', err);
    throw err;
  }
}

/**
 * Despliega líneas continuas en un archivo vCard (Line Unfolding según RFC 2425/2426).
 */
function unfoldVCardLines(rawContent: string): string[] {
  const normalized = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const unfolded = normalized.replace(/\n[ \t]/g, '');
  return unfolded.split('\n');
}

function inferVCardPhoneLabel(keyPart: string): string {
  if (keyPart.includes('CELL') || keyPart.includes('MOBILE')) return 'Móvil';
  if (keyPart.includes('HOME')) return 'Personal';
  if (keyPart.includes('WORK')) return 'Oficina';
  return 'Otro';
}

function inferVCardEmailLabel(keyPart: string): string {
  if (keyPart.includes('HOME')) return 'Personal';
  if (keyPart.includes('WORK')) return 'Trabajo';
  return 'Personal';
}

/**
 * Parsea un archivo vCard (.vcf) que puede contener uno o múltiples contactos,
 * conservando todos los teléfonos y correos adicionales.
 */
export function parseVCard(vcfText: string): ParsedPhoneContact[] {
  const lines = unfoldVCardLines(vcfText);
  const contacts: ParsedPhoneContact[] = [];

  let currentContact: Partial<ParsedPhoneContact> | null = null;
  let inVCard = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.toUpperCase() === 'BEGIN:VCARD') {
      inVCard = true;
      currentContact = {
        source: 'vcard',
        selected: true,
        telefonosAdicionales: [],
        emailsAdicionales: [],
      };
      continue;
    }

    if (line.toUpperCase() === 'END:VCARD') {
      if (currentContact && (currentContact.nombre || currentContact.telefono || currentContact.email)) {
        const extraTels = currentContact.telefonosAdicionales || [];
        const extraEmails = currentContact.emailsAdicionales || [];
        contacts.push({
          nombre: currentContact.nombre?.trim() || 'Sin nombre',
          cargo: currentContact.cargo?.trim() || '',
          empresaNombre: currentContact.empresaNombre?.trim() || '',
          telefono: currentContact.telefono?.trim() || '',
          ...(extraTels.length > 0 ? { telefonosAdicionales: extraTels } : {}),
          email: currentContact.email?.trim() || '',
          ...(extraEmails.length > 0 ? { emailsAdicionales: extraEmails } : {}),
          linkedin: currentContact.linkedin?.trim() || '',
          cumpleanos: currentContact.cumpleanos?.trim() || '',
          notas: currentContact.notas?.trim() || '',
          source: 'vcard',
          selected: true,
        });
      }
      currentContact = null;
      inVCard = false;
      continue;
    }

    if (!inVCard || !currentContact) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const rawKey = line.substring(0, colonIdx);
    // Apple/iOS vCards sometimes prefix fields like "item1.TEL;..."
    const keyPart = rawKey.replace(/^item\d+\./i, '').toUpperCase();
    const valPart = line.substring(colonIdx + 1).trim();

    if (keyPart === 'FN' || keyPart.startsWith('FN;')) {
      if (!currentContact.nombre || currentContact.nombre === 'Sin nombre') {
        currentContact.nombre = cleanVCardValue(valPart);
      }
    } else if ((keyPart === 'N' || keyPart.startsWith('N;')) && !currentContact.nombre) {
      const parts = valPart.split(';');
      const lastName = cleanVCardValue(parts[0] || '');
      const firstName = cleanVCardValue(parts[1] || '');
      const fullName = `${firstName} ${lastName}`.trim();
      if (fullName) {
        currentContact.nombre = fullName;
      }
    } else if (keyPart === 'ORG' || keyPart.startsWith('ORG;')) {
      const org = cleanVCardValue(valPart.split(';')[0] || '');
      if (org) currentContact.empresaNombre = org;
    } else if (keyPart === 'TITLE' || keyPart.startsWith('TITLE;')) {
      const title = cleanVCardValue(valPart);
      if (title) currentContact.cargo = title;
    } else if (keyPart === 'TEL' || keyPart.startsWith('TEL;')) {
      const tel = cleanVCardValue(valPart);
      if (!tel) continue;
      const telDigits = tel.replace(/\D/g, '');
      if (!currentContact.telefono) {
        currentContact.telefono = tel;
      } else {
        const primaryDigits = currentContact.telefono.replace(/\D/g, '');
        const existingExtras = currentContact.telefonosAdicionales || [];
        const dup =
          (telDigits && primaryDigits === telDigits) ||
          currentContact.telefono.toLowerCase() === tel.toLowerCase() ||
          existingExtras.some(
            (e) => e.valor.toLowerCase() === tel.toLowerCase() || (telDigits && e.valor.replace(/\D/g, '') === telDigits)
          );
        if (!dup) {
          existingExtras.push({
            id: makeDatoId('tel'),
            etiqueta: inferVCardPhoneLabel(keyPart),
            valor: tel,
          });
          currentContact.telefonosAdicionales = existingExtras;
        }
      }
    } else if (keyPart === 'EMAIL' || keyPart.startsWith('EMAIL;')) {
      const mail = cleanVCardValue(valPart);
      if (!mail) continue;
      const lowMail = mail.toLowerCase();
      if (!currentContact.email) {
        currentContact.email = mail;
      } else {
        const existingExtras = currentContact.emailsAdicionales || [];
        const dup =
          currentContact.email.toLowerCase() === lowMail ||
          existingExtras.some((e) => e.valor.toLowerCase() === lowMail);
        if (!dup) {
          existingExtras.push({
            id: makeDatoId('mail'),
            etiqueta: inferVCardEmailLabel(keyPart),
            valor: mail,
          });
          currentContact.emailsAdicionales = existingExtras;
        }
      }
    } else if (keyPart === 'URL' || keyPart.startsWith('URL;')) {
      const url = cleanVCardValue(valPart);
      if (url.toLowerCase().includes('linkedin.com') || !currentContact.linkedin) {
        currentContact.linkedin = url;
      }
    } else if (keyPart === 'BDAY' || keyPart.startsWith('BDAY;')) {
      const rawBday = cleanVCardValue(valPart).replace(/T.*$/, '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawBday)) {
        currentContact.cumpleanos = rawBday;
      } else if (/^\d{8}$/.test(rawBday)) {
        currentContact.cumpleanos = `${rawBday.slice(0, 4)}-${rawBday.slice(4, 6)}-${rawBday.slice(6, 8)}`;
      }
    } else if (keyPart === 'NOTE' || keyPart.startsWith('NOTE;')) {
      const note = cleanVCardValue(valPart).replace(/\\n/g, '\n');
      currentContact.notas = note;
    }
  }

  return contacts;
}

/**
 * Limpia escapes comunes en vCard (ej: \, \;, \:)
 */
function cleanVCardValue(val: string): string {
  return val
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\:/g, ':')
    .trim();
}

/**
 * Parsea una matriz CSV respetando comillas, saltos de línea internos y delimitador coma o punto y coma.
 */
function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const linesSample = text.split(/\r?\n/).slice(0, 10).join('\n');
  const commaCount = (linesSample.match(/,/g) || []).length;
  const semiCount = (linesSample.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentVal += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentVal += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentVal.trim());
        currentVal = '';
      } else if (ch === '\r') {
        continue;
      } else if (ch === '\n') {
        currentRow.push(currentVal.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentVal = '';
      } else {
        currentVal += ch;
      }
    }
  }

  if (currentVal.length > 0 || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

const normalizeHeader = (h: string): string =>
  h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

/**
 * Parsea archivos CSV de contactos de LinkedIn (Connections.csv, saltando líneas de aviso previas),
 * Google Contacts o CSV genéricos.
 */
export function parseContactsCsv(csvText: string): ParsedPhoneContact[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) return [];

  // Encontrar la fila real de cabeceras (LinkedIn incluye 2-3 líneas de "Notes:" al inicio)
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const normCells = matrix[i].map(normalizeHeader);
    const hasFirstAndLast = normCells.includes('firstname') && normCells.includes('lastname');
    const hasNameAndContact =
      (normCells.includes('name') || normCells.includes('nombre') || normCells.includes('fullname')) &&
      (normCells.some((c) => c.includes('email') || c.includes('mail') || c.includes('phone') || c.includes('telefono') || c.includes('company') || c.includes('empresa')));
    const hasLinkedInCols =
      normCells.includes('emailaddress') || (normCells.includes('company') && normCells.includes('position'));

    if (hasFirstAndLast || hasNameAndContact || hasLinkedInCols) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx === -1) return [];

  const headers = matrix[headerRowIdx].map(normalizeHeader);
  const isLinkedInFormat =
    headers.includes('connectedon') ||
    (headers.includes('firstname') && headers.includes('lastname') && headers.includes('company'));

  const findColIdx = (candidates: string[]): number => {
    for (const c of candidates) {
      const exact = headers.indexOf(c);
      if (exact !== -1) return exact;
    }
    for (let i = 0; i < headers.length; i++) {
      if (candidates.some((c) => headers[i].includes(c))) return i;
    }
    return -1;
  };

  const idxFirstName = findColIdx(['firstname', 'givenname', 'nombrepila']);
  const idxLastName = findColIdx(['lastname', 'familyname', 'apellidos', 'apellido']);
  const idxName = findColIdx(['fullname', 'name', 'nombre', 'contacto']);
  const idxEmail = findColIdx(['emailaddress', 'email1value', 'email', 'correo', 'mail']);
  const idxEmail2 = findColIdx(['email2value', 'email2', 'otroemail', 'otrosemails']);
  const idxPhone = findColIdx(['phone1value', 'mobilephone', 'phone', 'telefono', 'movil', 'tel']);
  const idxPhone2 = findColIdx(['phone2value', 'phone2', 'workphone', 'telefono2', 'otrostelefonos']);
  const idxCompany = findColIdx(['company', 'organizationname', 'organization1name', 'empresa', 'compania']);
  const idxPosition = findColIdx(['position', 'title', 'organizationtitle', 'organization1title', 'cargo', 'puesto']);
  const idxUrl = findColIdx(['url', 'linkedin', 'profileurl', 'website1value', 'website']);
  const idxBirthday = findColIdx(['birthday', 'cumpleanos', 'fechanacimiento']);
  const idxNotes = findColIdx(['notes', 'notas', 'observaciones']);

  const contacts: ParsedPhoneContact[] = [];

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    const get = (idx: number) => (idx >= 0 && idx < row.length ? String(row[idx] || '').trim() : '');

    const firstName = get(idxFirstName);
    const lastName = get(idxLastName);
    const fullName = `${firstName} ${lastName}`.trim() || get(idxName);

    const email1 = get(idxEmail);
    const email2 = get(idxEmail2);
    const phone1 = get(idxPhone);
    const phone2 = get(idxPhone2);
    const company = get(idxCompany);
    const position = get(idxPosition);
    const url = get(idxUrl);
    const birthdayRaw = get(idxBirthday);
    const notesRaw = get(idxNotes);

    if (!fullName && !email1 && !phone1) continue;

    // Google Contacts sometimes stores multiple values separated by " ::: "
    const splitMulti = (val: string) =>
      val
        .split(/\s*:::\s*/)
        .map((s) => s.trim())
        .filter(Boolean);

    const allPhones = Array.from(new Set([...splitMulti(phone1), ...splitMulti(phone2)]));
    const allEmails = Array.from(new Set([...splitMulti(email1), ...splitMulti(email2)]));

    const telefono = allPhones[0] || '';
    const telefonosAdicionales: ContactoDatoAdicional[] = allPhones.slice(1).map((val) => ({
      id: makeDatoId('tel'),
      etiqueta: 'Otro',
      valor: val,
    }));

    const email = allEmails[0] || '';
    const emailsAdicionales: ContactoDatoAdicional[] = allEmails.slice(1).map((val) => ({
      id: makeDatoId('mail'),
      etiqueta: 'Personal',
      valor: val,
    }));

    let cumpleanos = '';
    if (/^\d{4}-\d{2}-\d{2}/.test(birthdayRaw)) {
      cumpleanos = birthdayRaw.slice(0, 10);
    }

    const source: ParsedPhoneContact['source'] =
      isLinkedInFormat || url.toLowerCase().includes('linkedin.com') ? 'linkedin' : 'csv';

    contacts.push({
      nombre: fullName || 'Sin nombre',
      cargo: position,
      empresaNombre: company,
      telefono,
      ...(telefonosAdicionales.length > 0 ? { telefonosAdicionales } : {}),
      email,
      ...(emailsAdicionales.length > 0 ? { emailsAdicionales } : {}),
      linkedin: url,
      ...(cumpleanos ? { cumpleanos } : {}),
      notas: notesRaw.trim(),
      source,
      selected: true,
    });
  }

  return contacts;
}

const normalizePersonName = (val: string) =>
  (val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/**
 * Busca si un contacto importado coincide con un contacto existente en el SRM
 * (comprobando emails principales/adicionales, teléfonos principales/adicionales y nombre).
 */
export function findContactDuplicate(
  contact: ParsedPhoneContact,
  existingContacts: Contacto[]
): { existing: Contacto; reason: 'email' | 'telefono' | 'nombre' } | null {
  const incomingEmails = [contact.email, ...(contact.emailsAdicionales || []).map((e) => e.valor)]
    .map((e) => (e || '').toLowerCase().trim())
    .filter(Boolean);

  const incomingTels = [contact.telefono, ...(contact.telefonosAdicionales || []).map((t) => t.valor)]
    .map((t) => (t || '').replace(/\D/g, ''))
    .filter((d) => d.length >= 8);

  const normName = normalizePersonName(contact.nombre || '');

  for (const exist of existingContacts) {
    // 1. Coincidencia de email
    if (incomingEmails.length > 0) {
      const existEmails = [exist.email, ...(exist.emailsAdicionales || []).map((e) => e.valor)]
        .map((e) => (e || '').toLowerCase().trim())
        .filter(Boolean);
      if (incomingEmails.some((em) => existEmails.includes(em))) {
        return { existing: exist, reason: 'email' };
      }
    }

    // 2. Coincidencia de teléfono (al menos 8 dígitos)
    if (incomingTels.length > 0) {
      const existTels = [exist.telefono, ...(exist.telefonosAdicionales || []).map((t) => t.valor)]
        .map((t) => (t || '').replace(/\D/g, ''))
        .filter((d) => d.length >= 8);
      const matchedTel = incomingTels.some((t) =>
        existTels.some((et) => et === t || et.endsWith(t) || t.endsWith(et))
      );
      if (matchedTel) {
        return { existing: exist, reason: 'telefono' };
      }
    }

    // 3. Coincidencia de nombre exacto si es largo
    if (normName.length >= 4 && exist.nombre) {
      if (normalizePersonName(exist.nombre) === normName) {
        return { existing: exist, reason: 'nombre' };
      }
    }
  }

  return null;
}

/**
 * Comprueba si un contacto ya existe en la lista de contactos del SRM
 */
export function checkContactDuplicate(
  contact: ParsedPhoneContact,
  existingContacts: Contacto[]
): boolean {
  return Boolean(findContactDuplicate(contact, existingContacts));
}

function extractDomain(raw: string): string {
  const val = (raw || '').trim().toLowerCase();
  if (!val) return '';
  if (val.includes('@')) {
    return val.split('@')[1] || '';
  }
  const clean = val.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  return clean.includes('.') ? clean : '';
}

/**
 * Busca la mejor empresa coincidente en el SRM por nombre exacto, similitud o dominio de correo corporativo.
 */
export function findBestCompanyMatch(contact: ParsedPhoneContact, empresas: Empresa[]): Empresa | null {
  const rawName = normalizePersonName(contact.empresaNombre || '');

  if (rawName) {
    const exact = empresas.find((e) => normalizePersonName(e.nombre) === rawName);
    if (exact) return exact;

    if (rawName.length >= 4) {
      const fuzzy = empresas.find((e) => {
        const empNorm = normalizePersonName(e.nombre);
        return empNorm.length >= 4 && (empNorm.includes(rawName) || rawName.includes(empNorm));
      });
      if (fuzzy) return fuzzy;
    }
  }

  // Coincidencia por dominio corporativo de email
  const allEmails = [contact.email, ...(contact.emailsAdicionales || []).map((e) => e.valor)].filter(Boolean) as string[];
  for (const em of allEmails) {
    const dom = extractDomain(em);
    if (!dom || FREE_EMAIL_DOMAINS.has(dom)) continue;
    const matchedByDomain = empresas.find((e) => {
      const webDom = extractDomain(e.web || '');
      const mailDom = extractDomain(e.email || '');
      return (webDom && webDom === dom) || (mailDom && mailDom === dom);
    });
    if (matchedByDomain) return matchedByDomain;
  }

  return null;
}

/**
 * Fusiona o sobrescribe un contacto existente del SRM con los datos importados sin perder campos adicionales.
 */
export function mergeImportedContact(
  existing: Contacto,
  incoming: ParsedPhoneContact,
  mode: 'merge' | 'overwrite',
  resolvedEmpresaId: string
): Contacto {
  const existingPhones = [...(existing.telefonosAdicionales || [])];
  const seenPhoneDigits = new Set<string>();
  const registerPhone = (val: string) => {
    const d = val.replace(/\D/g, '');
    seenPhoneDigits.add(d || val.trim().toLowerCase());
  };

  let primaryPhone = (existing.telefono || '').trim();
  if (mode === 'overwrite' && incoming.telefono?.trim()) {
    if (primaryPhone && primaryPhone !== incoming.telefono.trim()) {
      existingPhones.unshift({
        id: makeDatoId('tel'),
        etiqueta: 'Anterior',
        valor: primaryPhone,
      });
    }
    primaryPhone = incoming.telefono.trim();
  } else if (!primaryPhone && incoming.telefono?.trim()) {
    primaryPhone = incoming.telefono.trim();
  }

  if (primaryPhone) registerPhone(primaryPhone);
  existingPhones.forEach((t) => {
    if (t.valor?.trim()) registerPhone(t.valor);
  });

  const incomingPhonesList: ContactoDatoAdicional[] = [
    ...(incoming.telefono?.trim() ? [{ id: makeDatoId('tel'), etiqueta: 'Importado', valor: incoming.telefono.trim() }] : []),
    ...(incoming.telefonosAdicionales || []),
  ];
  for (const t of incomingPhonesList) {
    const val = (t.valor || '').trim();
    if (!val) continue;
    const key = val.replace(/\D/g, '') || val.toLowerCase();
    if (!seenPhoneDigits.has(key)) {
      seenPhoneDigits.add(key);
      existingPhones.push({
        id: t.id || makeDatoId('tel'),
        etiqueta: (t.etiqueta || 'Otro').trim() || 'Otro',
        valor: val,
      });
    }
  }

  const existingEmails = [...(existing.emailsAdicionales || [])];
  const seenEmails = new Set<string>();
  let primaryEmail = (existing.email || '').trim();
  if (mode === 'overwrite' && incoming.email?.trim()) {
    if (primaryEmail && primaryEmail.toLowerCase() !== incoming.email.trim().toLowerCase()) {
      existingEmails.unshift({
        id: makeDatoId('mail'),
        etiqueta: 'Anterior',
        valor: primaryEmail,
      });
    }
    primaryEmail = incoming.email.trim();
  } else if (!primaryEmail && incoming.email?.trim()) {
    primaryEmail = incoming.email.trim();
  }

  if (primaryEmail) seenEmails.add(primaryEmail.toLowerCase());
  existingEmails.forEach((e) => {
    if (e.valor?.trim()) seenEmails.add(e.valor.trim().toLowerCase());
  });

  const incomingEmailsList: ContactoDatoAdicional[] = [
    ...(incoming.email?.trim() ? [{ id: makeDatoId('mail'), etiqueta: 'Importado', valor: incoming.email.trim() }] : []),
    ...(incoming.emailsAdicionales || []),
  ];
  for (const e of incomingEmailsList) {
    const val = (e.valor || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seenEmails.has(key)) {
      seenEmails.add(key);
      existingEmails.push({
        id: e.id || makeDatoId('mail'),
        etiqueta: (e.etiqueta || 'Personal').trim() || 'Personal',
        valor: val,
      });
    }
  }

  const currentEmpresaId = existing.empresaId && existing.empresaId !== 'sin_empresa' ? existing.empresaId : '';
  const finalEmpresaId =
    mode === 'overwrite'
      ? resolvedEmpresaId || currentEmpresaId
      : currentEmpresaId || resolvedEmpresaId;

  const incomingNotes = (incoming.notas || '').trim();
  let finalNotas = (existing.notas || '').trim();
  if (incomingNotes && !finalNotas.includes(incomingNotes)) {
    finalNotas = finalNotas ? `${finalNotas}\n${incomingNotes}` : incomingNotes;
  }

  const finalCumple =
    mode === 'overwrite'
      ? incoming.cumpleanos?.trim() || existing.cumpleanos
      : existing.cumpleanos || incoming.cumpleanos?.trim();

  const sourceTag = getImportSourceTag(incoming.source);
  const existingTags = Array.isArray(existing.tags) ? existing.tags : [];
  const finalTags = existingTags.some((t) => t.toLowerCase() === sourceTag.toLowerCase())
    ? existingTags
    : [...existingTags, sourceTag];

  return {
    ...existing,
    nombre: mode === 'overwrite' && incoming.nombre?.trim() ? incoming.nombre.trim() : existing.nombre,
    cargo:
      mode === 'overwrite'
        ? incoming.cargo?.trim() || existing.cargo || ''
        : existing.cargo || incoming.cargo?.trim() || '',
    empresaId: finalEmpresaId,
    telefono: primaryPhone,
    telefonosAdicionales: existingPhones,
    email: primaryEmail,
    emailsAdicionales: existingEmails,
    linkedin:
      mode === 'overwrite'
        ? incoming.linkedin?.trim() || existing.linkedin || ''
        : existing.linkedin || incoming.linkedin?.trim() || '',
    ...(finalCumple ? { cumpleanos: finalCumple } : {}),
    notas: finalNotas,
    tags: finalTags,
  };
}

/**
 * Exporta múltiples contactos en un único archivo vCard (.vcf) para la agenda del teléfono.
 */
export function exportBulkVCards(contactos: Contacto[], empresas: Empresa[], filename = 'agenda_contactos_srm.vcf'): void {
  if (!contactos.length) return;

  const empresaMap = new Map<string, string>();
  empresas.forEach((e) => {
    if (e.id) empresaMap.set(e.id, e.nombre);
  });

  const allVCards = contactos
    .map((contacto) => {
      const empNombre = contacto.empresaId ? empresaMap.get(contacto.empresaId) : undefined;
      return generateVCard(contacto, empNombre);
    })
    .join('\r\n\r\n');

  const blob = new Blob([allVCards], { type: 'text/vcard;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const DISCARDED_IMPORT_STORAGE_KEY = 'srm_discarded_import_contacts_v1';

/**
 * Genera una clave estable para recordar contactos descartados en futuras importaciones
 * (especialmente útil al volver a exportar Connections.csv desde LinkedIn).
 */
export function getContactDiscardKey(contact: Pick<ParsedPhoneContact, 'linkedin' | 'email' | 'nombre' | 'empresaNombre'>): string {
  const linkedinClean = (contact.linkedin || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/\/+$/, '');
  if (linkedinClean) return `li:${linkedinClean}`;

  const emailClean = (contact.email || '').trim().toLowerCase();
  if (emailClean) return `em:${emailClean}`;

  const nameClean = (contact.nombre || '').trim().toLowerCase();
  const compClean = (contact.empresaNombre || '').trim().toLowerCase();
  if (nameClean) return `nm:${nameClean}|${compClean}`;

  return '';
}

export function loadDiscardedImportKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISCARDED_IMPORT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === 'string' && x.length > 0));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export function saveDiscardedImportKeys(keys: Iterable<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(new Set(Array.from(keys).filter(Boolean)));
    window.localStorage.setItem(DISCARDED_IMPORT_STORAGE_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage errors
  }
}

export function clearDiscardedImportKeys(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DISCARDED_IMPORT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

