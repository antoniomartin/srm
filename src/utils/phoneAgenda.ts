/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Contacto, Empresa } from '../types';
import { generateVCard } from './shareContact';

export interface ParsedPhoneContact {
  nombre: string;
  cargo?: string;
  empresaNombre?: string;
  assignedEmpresaId?: string;
  telefono?: string;
  email?: string;
  linkedin?: string;
  cumpleanos?: string;
  notas?: string;
  selected?: boolean;
  isDuplicate?: boolean;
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
      const nombre = (c.name && c.name[0]) ? String(c.name[0]).trim() : '';
      const telefono = (c.tel && c.tel[0]) ? String(c.tel[0]).trim() : '';
      const email = (c.email && c.email[0]) ? String(c.email[0]).trim() : '';

      return {
        nombre: nombre || 'Sin nombre',
        telefono,
        email,
        selected: true,
      };
    });
  } catch (err: any) {
    if (err.name === 'AbortError') {
      // El usuario canceló la selección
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
  // Reemplazar saltos CRLF por LF
  const normalized = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Unfold: línea que empieza por espacio o tabulación continúa la línea anterior
  const unfolded = normalized.replace(/\n[ \t]/g, '');
  return unfolded.split('\n');
}

/**
 * Parsea un archivo vCard (.vcf) que puede contener uno o múltiples contactos.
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
        selected: true,
      };
      continue;
    }

    if (line.toUpperCase() === 'END:VCARD') {
      if (currentContact && (currentContact.nombre || currentContact.telefono || currentContact.email)) {
        contacts.push({
          nombre: currentContact.nombre?.trim() || 'Sin nombre',
          cargo: currentContact.cargo?.trim() || '',
          empresaNombre: currentContact.empresaNombre?.trim() || '',
          telefono: currentContact.telefono?.trim() || '',
          email: currentContact.email?.trim() || '',
          linkedin: currentContact.linkedin?.trim() || '',
          cumpleanos: currentContact.cumpleanos?.trim() || '',
          notas: currentContact.notas?.trim() || '',
          selected: true,
        });
      }
      currentContact = null;
      inVCard = false;
      continue;
    }

    if (!inVCard || !currentContact) continue;

    // Extraer campo y valor (ej: "TEL;TYPE=CELL:+34600000000" o "FN:Juan Perez")
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const keyPart = line.substring(0, colonIdx).toUpperCase();
    const valPart = line.substring(colonIdx + 1).trim();

    // Nombre completo (FN: Formatted Name)
    if (keyPart === 'FN' || keyPart.startsWith('FN;')) {
      if (!currentContact.nombre || currentContact.nombre === 'Sin nombre') {
        currentContact.nombre = cleanVCardValue(valPart);
      }
    } 
    // Si no hay FN, intentar con N: Apellidos;Nombre;...
    else if ((keyPart === 'N' || keyPart.startsWith('N;')) && !currentContact.nombre) {
      const parts = valPart.split(';');
      const lastName = cleanVCardValue(parts[0] || '');
      const firstName = cleanVCardValue(parts[1] || '');
      const fullName = `${firstName} ${lastName}`.trim();
      if (fullName) {
        currentContact.nombre = fullName;
      }
    }
    // Organización / Empresa
    else if (keyPart === 'ORG' || keyPart.startsWith('ORG;')) {
      const org = cleanVCardValue(valPart.split(';')[0] || '');
      if (org) currentContact.empresaNombre = org;
    }
    // Cargo / Puesto
    else if (keyPart === 'TITLE' || keyPart.startsWith('TITLE;')) {
      const title = cleanVCardValue(valPart);
      if (title) currentContact.cargo = title;
    }
    // Teléfono
    else if (keyPart === 'TEL' || keyPart.startsWith('TEL;')) {
      const tel = cleanVCardValue(valPart);
      // Si ya hay teléfono, mantener el primero o concatenar
      if (!currentContact.telefono) {
        currentContact.telefono = tel;
      }
    }
    // Email
    else if (keyPart === 'EMAIL' || keyPart.startsWith('EMAIL;')) {
      const mail = cleanVCardValue(valPart);
      if (!currentContact.email) {
        currentContact.email = mail;
      }
    }
    // URL / LinkedIn
    else if (keyPart === 'URL' || keyPart.startsWith('URL;')) {
      const url = cleanVCardValue(valPart);
      if (url.includes('linkedin.com') || !currentContact.linkedin) {
        currentContact.linkedin = url;
      }
    }
    // Cumpleaños (BDAY:YYYY-MM-DD o YYYYMMDD)
    else if (keyPart === 'BDAY' || keyPart.startsWith('BDAY;')) {
      const rawBday = cleanVCardValue(valPart).replace(/T.*$/, '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawBday)) {
        currentContact.cumpleanos = rawBday;
      } else if (/^\d{8}$/.test(rawBday)) {
        currentContact.cumpleanos = `${rawBday.slice(0, 4)}-${rawBday.slice(4, 6)}-${rawBday.slice(6, 8)}`;
      }
    }
    // Notas
    else if (keyPart === 'NOTE' || keyPart.startsWith('NOTE;')) {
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
 * Comprueba si un contacto ya existe en la lista de contactos del SRM
 */
export function checkContactDuplicate(
  contact: ParsedPhoneContact,
  existingContacts: Contacto[]
): boolean {
  const normTel = (contact.telefono || '').replace(/\D/g, '');
  const normEmail = (contact.email || '').toLowerCase().trim();
  const normName = (contact.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  return existingContacts.some(exist => {
    // Coincidencia de email
    if (normEmail && exist.email && exist.email.toLowerCase().trim() === normEmail) {
      return true;
    }
    // Coincidencia de teléfono (al menos 8 dígitos)
    if (normTel.length >= 8 && exist.telefono) {
      const existTel = exist.telefono.replace(/\D/g, '');
      if (existTel === normTel || existTel.endsWith(normTel) || normTel.endsWith(existTel)) {
        return true;
      }
    }
    // Coincidencia de nombre exacto si es largo
    if (normName.length >= 4 && exist.nombre) {
      const existName = exist.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (existName === normName) {
        return true;
      }
    }
    return false;
  });
}

/**
 * Exporta múltiples contactos en un único archivo vCard (.vcf) para la agenda del teléfono.
 */
export function exportBulkVCards(contactos: Contacto[], empresas: Empresa[], filename = 'agenda_contactos_srm.vcf'): void {
  if (!contactos.length) return;

  const empresaMap = new Map<string, string>();
  empresas.forEach(e => {
    if (e.id) empresaMap.set(e.id, e.nombre);
  });

  const allVCards = contactos.map(contacto => {
    const empNombre = contacto.empresaId ? empresaMap.get(contacto.empresaId) : undefined;
    return generateVCard(contacto, empNombre);
  }).join('\r\n\r\n');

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
