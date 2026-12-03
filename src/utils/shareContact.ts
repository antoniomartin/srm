/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Contacto } from '../types';

/**
 * Genera el texto plano formateado con los datos básicos del contacto.
 */
export function generateContactShareText(contacto: Partial<Contacto>, empresaNombre?: string): string {
  const lines: string[] = [];

  if (contacto.nombre) {
    lines.push(`👤 ${contacto.nombre}`);
  }

  if (contacto.cargo) {
    lines.push(`💼 ${contacto.cargo}`);
  }

  if (empresaNombre) {
    lines.push(`🏢 ${empresaNombre}`);
  }

  if (contacto.telefono) {
    lines.push(`📞 ${contacto.telefono}`);
  }

  (contacto.telefonosAdicionales || []).forEach((t) => {
    if (t.valor?.trim()) {
      lines.push(`📞 ${t.valor.trim()}${t.etiqueta ? ` (${t.etiqueta})` : ''}`);
    }
  });

  if (contacto.email) {
    lines.push(`✉️ ${contacto.email}`);
  }

  (contacto.emailsAdicionales || []).forEach((e) => {
    if (e.valor?.trim()) {
      lines.push(`✉️ ${e.valor.trim()}${e.etiqueta ? ` (${e.etiqueta})` : ''}`);
    }
  });

  if (contacto.linkedin) {
    const url = contacto.linkedin.startsWith('http') ? contacto.linkedin : `https://${contacto.linkedin}`;
    lines.push(`🔗 ${url}`);
  }

  return lines.join('\n');
}

/**
 * Genera el archivo vCard 3.0 (.vcf) para importar en la agenda de teléfonos y gestores de correo.
 */
export function generateVCard(contacto: Partial<Contacto>, empresaNombre?: string): string {
  const parts = (contacto.nombre || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.slice(1).join(' ') || '';

  const vCardLines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${contacto.nombre || 'Contacto'}`,
    `N:${lastName};${firstName};;;`,
  ];

  if (empresaNombre) {
    vCardLines.push(`ORG:${empresaNombre}`);
  }

  if (contacto.cargo) {
    vCardLines.push(`TITLE:${contacto.cargo}`);
  }

  if (contacto.telefono) {
    vCardLines.push(`TEL;TYPE=CELL,VOICE:${contacto.telefono}`);
  }

  (contacto.telefonosAdicionales || []).forEach((t) => {
    const val = (t.valor || '').trim();
    if (!val) return;
    const lbl = (t.etiqueta || '').toLowerCase();
    const type = lbl.includes('móvil') || lbl.includes('movil') ? 'CELL' : lbl.includes('personal') ? 'HOME' : 'WORK';
    vCardLines.push(`TEL;TYPE=${type},VOICE:${val}`);
  });

  if (contacto.email) {
    vCardLines.push(`EMAIL;TYPE=INTERNET,WORK:${contacto.email}`);
  }

  (contacto.emailsAdicionales || []).forEach((e) => {
    const val = (e.valor || '').trim();
    if (!val) return;
    const lbl = (e.etiqueta || '').toLowerCase();
    const type = lbl.includes('personal') ? 'HOME' : 'WORK';
    vCardLines.push(`EMAIL;TYPE=INTERNET,${type}:${val}`);
  });

  if (contacto.linkedin) {
    const url = contacto.linkedin.startsWith('http') ? contacto.linkedin : `https://${contacto.linkedin}`;
    vCardLines.push(`URL:${url}`);
  }

  if (contacto.cumpleanos) {
    vCardLines.push(`BDAY:${contacto.cumpleanos}`);
  }

  if (contacto.notas) {
    const cleanNotes = contacto.notas.replace(/\n/g, '\\n');
    vCardLines.push(`NOTE:${cleanNotes}`);
  }

  vCardLines.push('END:VCARD');
  return vCardLines.join('\r\n');
}

/**
 * Descarga el archivo vCard (.vcf) en el navegador del usuario.
 */
export function downloadVCard(contacto: Partial<Contacto>, empresaNombre?: string): void {
  const vCardContent = generateVCard(contacto, empresaNombre);
  const blob = new Blob([vCardContent], { type: 'text/vcard;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  
  const safeName = (contacto.nombre || 'contacto').replace(/[^a-zA-Z0-9_-]/g, '_');
  link.href = url;
  link.setAttribute('download', `${safeName}.vcf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Intenta compartir nativamente en móviles o navegadores compatibles (Web Share API).
 */
export async function shareContactNative(contacto: Partial<Contacto>, empresaNombre?: string): Promise<boolean> {
  const text = generateContactShareText(contacto, empresaNombre);
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: contacto.nombre || 'Contacto',
        text: text,
      });
      return true;
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.warn('Error al compartir nativamente:', err);
      }
      return false;
    }
  }
  return false;
}

/**
 * Copia el texto del contacto al portapapeles.
 */
export async function copyContactToClipboard(contacto: Partial<Contacto>, empresaNombre?: string): Promise<boolean> {
  const text = generateContactShareText(contacto, empresaNombre);
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textarea);
    return successful;
  } catch {
    return false;
  }
}
