/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { 
  Empresa, 
  Contacto, 
  Interaccion, 
  Relacion, 
  Documento,
  EmpresaTipo, 
  EmpresaEstado, 
  InteraccionTipo,
  InteraccionEstado,
  PasoInteraccion, 
  EvaluacionDesempeno, 
  NotaItem, 
  DireccionSecundaria, 
  RelacionContacto,
  RelacionPersonalTipo,
  ContactoDatoAdicional,
  UnspscCode, 
  UNSPSC_OPTIONS, 
  findUnspscCode 
} from '../types';

export interface ParsedEmpresaRow {
  id?: string;
  nombre: string;
  tipo: EmpresaTipo;
  estado: EmpresaEstado;
  nit: string;
  duns?: string;
  direccion: string;
  cp: string;
  ciudad: string;
  provincia: string;
  pais: string;
  _lat?: number;
  _lon?: number;
  _geoAddr?: string;
  _manual?: boolean;
  telefono: string;
  email: string;
  web: string;
  grupo: string;
  facturacion?: string;
  empleados?: string;
  anoFundacion?: string;
  formaJuridica?: string;
  cnae?: string;
  capitalSocial?: string;
  plazoPago?: string;
  metodoPago?: string;
  iban?: string;
  tags: string[];
  esTambien: EmpresaTipo[];
  notas: string;
  notasHistorial?: NotaItem[];
  unspscCodes?: UnspscCode[];
  evaluacion?: EvaluacionDesempeno;
  otrasDirecciones?: DireccionSecundaria[];
  viesValido?: boolean;
  viesFechaConsulta?: string;
  viesNombreOficial?: string;
  viesDireccionOficial?: string;
  fecha_creacion?: string;
}

export interface ParsedContactoRow {
  id?: string;
  empresaId?: string;
  empresaIds?: string[];
  reportaAId?: string;
  nombre: string;
  empresaNombre?: string;
  cargo: string;
  reportaA?: string;
  telefono: string;
  telefonosAdicionales?: ContactoDatoAdicional[];
  email: string;
  emailsAdicionales?: ContactoDatoAdicional[];
  linkedin: string;
  cumpleanos?: string;
  foto?: string;
  estado: 'activo' | 'inactivo';
  motivoInactivo?: string;
  intereses: string[];
  relacionesPersonales?: RelacionContacto[];
  empresasAnteriores: string[];
  dondeSeConocio: string[];
  tags?: string[];
  notas: string;
  notasHistorial?: NotaItem[];
  fecha_creacion?: string;
}

export interface ParsedInteraccionRow {
  id?: string;
  asunto: string;
  tipo: InteraccionTipo;
  fecha: string;
  fechaLimite?: string;
  lugar?: string;
  estado: InteraccionEstado;
  contactosNombres: string[];
  contactoIds?: string[];
  empresasNombres: string[];
  empresaIds?: string[];
  descripcion: string;
  resolucion: string;
  archivo?: string;
  pasosRaw?: string;
  pasos?: PasoInteraccion[];
  tags?: string[];
}

export interface ParsedRelacionRow {
  id?: string;
  fabricanteNombre: string;
  fabricanteId?: string;
  distribuidorNombre: string;
  distribuidorId?: string;
  preferente: 'si' | 'no';
  notas: string;
}

export interface ParsedDocumentoRow {
  id?: string;
  empresaId?: string;
  empresaNombre?: string;
  nombre: string;
  fecha: string;
  fechaCaducidad?: string;
  url: string;
}

export interface ParsedExcelData {
  empresas: ParsedEmpresaRow[];
  contactos: ParsedContactoRow[];
  interacciones: ParsedInteraccionRow[];
  relaciones: ParsedRelacionRow[];
  documentos?: ParsedDocumentoRow[];
  sheetNamesFound: string[];
}

/**
 * Safely parses coordinate float from string, number, handling Spanish commas (40,4167)
 */
export const parseCoordinate = (val: any): number | undefined => {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') {
    return isFinite(val) && !isNaN(val) ? val : undefined;
  }
  const clean = String(val).trim().replace(',', '.');
  const num = parseFloat(clean);
  if (!isNaN(num) && isFinite(num)) {
    return num;
  }
  return undefined;
};

export const normalizeMultilineText = (val?: string | null): string => {
  if (!val) return '';
  return String(val)
    .replace(/_x000D_\n?/g, '\n')
    .replace(/\r\n?/g, '\n')
    .trim();
};

/**
 * Collapses accidental exact repeated blocks (e.g. "Minuta A\nMinuta A") produced by legacy imports
 */
export const deduplicateRepeatedTextBlock = (val?: string | null): string => {
  let text = normalizeMultilineText(val);
  if (!text) return '';

  let changed = true;
  while (changed) {
    changed = false;
    const lines = text.split('\n');
    if (lines.length >= 2 && lines.length % 2 === 0) {
      const half = lines.length / 2;
      const firstHalf = lines.slice(0, half).map((l) => l.trim()).join('\n');
      const secondHalf = lines.slice(half).map((l) => l.trim()).join('\n');
      if (firstHalf && firstHalf === secondHalf) {
        text = lines.slice(0, half).join('\n').trim();
        changed = true;
      }
    }
  }
  return text;
};

export const getMaxPasoDate = (pasos?: PasoInteraccion[]): string => {
  if (!Array.isArray(pasos) || pasos.length === 0) return '';
  const validDates = pasos
    .map((p) => parseOptionalExcelDate(p.fecha))
    .filter((d): d is string => Boolean(d));
  if (validDates.length === 0) return '';
  return validDates.reduce((max, cur) => (cur > max ? cur : max), validDates[0]);
};

const splitStepLineIntoChunks = (line: string): string[] => {
  const trimmed = line.trim();
  if (!trimmed) return [];

  // 1. Split before repeated [YYYY-MM-DD] / [DD-MM-YYYY] OR repeated [HECHO]/[PENDIENTE]/[COMPLETADO] markers
  const bracketSplit = trimmed
    .split(
      /(?:;|\s*\||\s+)?(?=\[\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\]|\[\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\]|\[(?:HECHO|PENDIENTE|COMPLETAD[OA]|FINALIZAD[OA]|DONE|PENDING)\](?:\s|$))/i
    )
    .map((s) => s.trim())
    .filter(Boolean);

  if (bracketSplit.length > 1) {
    return bracketSplit.flatMap(splitStepLineIntoChunks);
  }

  // 2. Split on semicolons, pipes, or bullet characters (•)
  if (trimmed.includes(';') || trimmed.includes('|') || trimmed.includes('•')) {
    const parts = trimmed
      .split(/[;|•]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts;
  }

  // 3. Split inline numbered list on a single line: "1. Paso uno 2. Paso dos" or "1) Paso uno 2) Paso dos"
  if (/(?:^|\s)1[.)]\s+.+\s+2[.)]\s+/.test(trimmed)) {
    const parts = trimmed
      .split(/(?:^|\s+)(?=\d{1,2}[.)]\s+)/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 1) return parts;
  }

  return [trimmed];
};

/**
 * Ensures any PasoInteraccion[] has properly separated individual actions (auto-splitting legacy joined lines)
 */
export const normalizePasosArray = (
  pasos?: PasoInteraccion[],
  defaultDate?: string
): PasoInteraccion[] => {
  if (!Array.isArray(pasos) || pasos.length === 0) return [];

  const result: PasoInteraccion[] = [];
  for (let i = 0; i < pasos.length; i++) {
    const rawPaso = pasos[i];
    if (!rawPaso) continue;
    const rawTexto = normalizeMultilineText(rawPaso.texto);
    if (!rawTexto) continue;

    const cleanPasoDate = parseOptionalExcelDate(rawPaso.fecha) || '';
    const hasEmbeddedMultiSteps =
      rawTexto.includes('\n') ||
      rawTexto.includes(';') ||
      rawTexto.includes('•') ||
      /\[\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\]|\[\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\]/.test(rawTexto) ||
      /\[(?:HECHO|PENDIENTE|COMPLETAD[OA]|FINALIZAD[OA]|DONE|PENDING)\]/i.test(rawTexto) ||
      /(?:^|\s)1[.)]\s+.+\s+2[.)]\s+/.test(rawTexto);

    if (hasEmbeddedMultiSteps) {
      const parsedSub = parsePasosFromExcel(rawTexto, cleanPasoDate || defaultDate);
      if (parsedSub.length > 1) {
        result.push(...parsedSub);
        continue;
      } else if (parsedSub.length === 1) {
        const sub = parsedSub[0];
        const hadExplicitStatus =
          /\[(?:HECHO|PENDIENTE|COMPLETAD[OA]|FINALIZAD[OA]|DONE|PENDING)\]/i.test(rawTexto) ||
          /\((?:hecho|completad[oa]|finalizad[oa]|done|pendiente|pending)\)\s*$/i.test(rawTexto);
        result.push({
          ...(rawPaso.id ? { id: rawPaso.id } : sub.id ? { id: sub.id } : {}),
          texto: sub.texto,
          fecha: sub.fecha || cleanPasoDate || (defaultDate ? parseOptionalExcelDate(defaultDate) || '' : ''),
          completado: hadExplicitStatus ? Boolean(sub.completado) : Boolean(rawPaso.completado),
        });
        continue;
      }
    }

    result.push({
      ...(rawPaso.id ? { id: rawPaso.id } : {}),
      texto: rawTexto,
      fecha: cleanPasoDate || (defaultDate ? parseOptionalExcelDate(defaultDate) || '' : ''),
      completado: Boolean(rawPaso.completado),
    });
  }

  // Deduplicate exact identical (texto + fecha) items
  const seen = new Set<string>();
  const deduped: PasoInteraccion[] = [];
  for (const item of result) {
    const key = `${item.texto.trim().toLowerCase()}:::${item.fecha || ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }
  return deduped;
};

/**
 * Formats interaction steps into an elegant multi-line Excel string (1 action per line, never joined)
 * format: [YYYY-MM-DD] [HECHO] Texto
 */
export const formatPasosForExcel = (pasos?: PasoInteraccion[], defaultDate?: string): string => {
  const normalized = normalizePasosArray(pasos, defaultDate);
  if (normalized.length === 0) return '';
  return normalized
    .map((p) => {
      const fecha = (p.fecha || '').trim();
      const status = p.completado ? '[HECHO]' : '[PENDIENTE]';
      const texto = (p.texto || '').trim();
      return fecha ? `[${fecha}] ${status} ${texto}` : `${status} ${texto}`;
    })
    .join('\n');
};

/**
 * Robustly parses interaction steps from Excel cells (supports multi-line, [HECHO], (Hecho), semicolons, bullets, JSON, etc.)
 */
export const parsePasosFromExcel = (raw: string, defaultDate?: string): PasoInteraccion[] => {
  if (!raw || typeof raw !== 'string') return [];
  const text = normalizeMultilineText(raw);
  if (!text) return [];

  const fallbackDate = defaultDate ? parseOptionalExcelDate(defaultDate) || '' : '';

  // 1. JSON Array format check
  if (text.startsWith('[') && text.endsWith(']')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
        return parsed
          .map((item: any) => ({
            ...(item.id ? { id: String(item.id) } : {}),
            texto: String(item.texto || item.accion || item.text || item.title || '').trim(),
            fecha:
              parseOptionalExcelDate(item.fecha || item.fechaLimite || item.date) ||
              fallbackDate ||
              new Date().toISOString().slice(0, 10),
            completado: Boolean(item.completado || item.completed || item.done || item.estado === 'completada'),
          }))
          .filter((p) => p.texto.length > 0);
      }
    } catch {
      // not JSON, continue with structured line/marker parsing
    }
  }

  // 2. Decompose lines and any multi-step single line into individual candidate chunks
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const flattened = lines.flatMap(splitStepLineIntoChunks);

  const steps: PasoInteraccion[] = [];

  for (const candidate of flattened) {
    let piece = candidate.trim();
    if (!piece) continue;

    let fecha = '';
    let completado = false;

    // Strip leading bullets or numbering: '1. ', '1) ', '• ', '- ', '* ', '☑ ', '☐ '
    if (/^[☑✓✔]\s*/.test(piece)) {
      completado = true;
      piece = piece.replace(/^[☑✓✔]\s*/, '').trim();
    } else if (/^☐\s*/.test(piece)) {
      completado = false;
      piece = piece.replace(/^☐\s*/, '').trim();
    }
    piece = piece.replace(/^(?:\d{1,2}[.)]|\u2022|-|\*)\s+/, '').trim();
    if (!piece) continue;

    // Extract leading date and/or status brackets in ANY order (e.g. "[2026-12-05] [PENDIENTE]" or "[PENDIENTE] [2026-12-05]")
    let extractedLeading = true;
    while (extractedLeading) {
      extractedLeading = false;
      const datePrefix = piece.match(
        /^\[(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\]\s*/
      );
      if (datePrefix) {
        const parsedD = parseOptionalExcelDate(datePrefix[1]);
        if (parsedD) fecha = parsedD;
        piece = piece.substring(datePrefix[0].length).trim();
        extractedLeading = true;
      }

      const statusBracket = piece.match(
        /^\[(HECHO|PENDIENTE|COMPLETAD[OA]|FINALIZAD[OA]|DONE|PENDING|SI|NO)\]\s*/i
      );
      if (statusBracket) {
        const tag = statusBracket[1].toUpperCase();
        completado =
          tag === 'HECHO' ||
          tag === 'COMPLETADO' ||
          tag === 'COMPLETADA' ||
          tag === 'FINALIZADO' ||
          tag === 'FINALIZADA' ||
          tag === 'DONE' ||
          tag === 'SI';
        piece = piece.substring(statusBracket[0].length).trim();
        extractedLeading = true;
      }
    }

    // Re-strip numbering if it was placed after brackets: "[2026-12-05] [PENDIENTE] 1. Texto"
    piece = piece.replace(/^(?:\d{1,2}[.)]|\u2022)\s+/, '').trim();

    // Check trailing (Hecho) / (Completado) / (Pendiente)
    const trailingStatus = piece.match(
      /\s*\((hecho|completad[oa]|finalizad[oa]|done|pendiente|pending)\)\s*$/i
    );
    if (trailingStatus) {
      const s = trailingStatus[1].toLowerCase();
      completado = s !== 'pendiente' && s !== 'pending';
      piece = piece.substring(0, trailingStatus.index).trim();
    }

    // Extract date in brackets or explicit "(Fecha límite: ...)" anywhere if not at start
    if (!fecha) {
      const anyDateBracket = piece.match(
        /\[(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\]/
      );
      if (anyDateBracket) {
        const parsedD = parseOptionalExcelDate(anyDateBracket[1]);
        if (parsedD) {
          fecha = parsedD;
          piece = piece.replace(anyDateBracket[0], '').trim();
        }
      }
    }

    if (!fecha) {
      const trailingNamedDate = piece.match(
        /\s*\((?:fecha(?:\s*l[ií]mite)?|l[ií]mite|plazo|vence)\s*:\s*([^)]+)\)\s*$/i
      );
      if (trailingNamedDate) {
        const parsedD = parseOptionalExcelDate(trailingNamedDate[1]);
        if (parsedD) {
          fecha = parsedD;
          piece = piece.substring(0, trailingNamedDate.index).trim();
        }
      }
    }

    if (!fecha) {
      fecha = fallbackDate || new Date().toISOString().slice(0, 10);
    }

    if (piece) {
      steps.push({
        texto: piece,
        fecha,
        completado,
      });
    }
  }

  return steps;
};

/**
 * Formats secondary addresses into a serialized Excel string
 */
export const formatOtrasDirecciones = (dirs?: DireccionSecundaria[]): string => {
  if (!Array.isArray(dirs) || dirs.length === 0) return '';
  return dirs.map(d => {
    return [
      d.nombre || 'Sede',
      d.direccion,
      d.cp || '',
      d.ciudad || '',
      d.provincia || '',
      d.pais || '',
      d.telefono ? `Tel: ${d.telefono}` : '',
      d.notas ? `Notas: ${d.notas}` : ''
    ].filter(Boolean).join(' | ');
  }).join('\n');
};

/**
 * Parses secondary addresses from Excel cell
 */
export const parseOtrasDirecciones = (raw: string): DireccionSecundaria[] => {
  if (!raw || typeof raw !== 'string' || raw.trim() === '') return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item: any) => ({
          id: item.id || `dir_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          nombre: item.nombre || 'Sede',
          direccion: item.direccion || '',
          cp: item.cp || '',
          ciudad: item.ciudad || '',
          provincia: item.provincia || '',
          pais: item.pais || '',
          telefono: item.telefono || '',
          notas: item.notas || ''
        }));
      }
    } catch {
      // ignore
    }
  }

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const dirs: DireccionSecundaria[] = [];

  for (const line of lines) {
    const parts = line.split('|').map(p => p.trim());
    if (parts.length >= 2) {
      dirs.push({
        id: `dir_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        nombre: parts[0] || 'Sede',
        direccion: parts[1] || '',
        cp: parts[2] || '',
        ciudad: parts[3] || '',
        provincia: parts[4] || '',
        pais: parts[5] || 'España',
      });
    } else if (parts[0]) {
      dirs.push({
        id: `dir_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        nombre: 'Sede Secundaria',
        direccion: parts[0],
        ciudad: '',
      });
    }
  }

  return dirs;
};

/**
 * Formats notes history into an Excel string
 */
export const formatNotasHistorial = (notas?: NotaItem[]): string => {
  if (!Array.isArray(notas) || notas.length === 0) return '';
  return notas.map(n => `[${n.fecha}] ${n.texto}`).join('\n');
};

/**
 * Parses notes history from Excel cell
 */
export const parseNotasHistorial = (raw: string): NotaItem[] => {
  if (!raw || typeof raw !== 'string' || raw.trim() === '') return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item: any) => ({
          id: item.id || `nota_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          texto: item.texto || item.text || '',
          fecha: item.fecha || item.date || new Date().toISOString(),
          anulada: Boolean(item.anulada),
          fechaAnulacion: item.fechaAnulacion || undefined
        })).filter(n => n.texto.length > 0);
      }
    } catch {
      // continue
    }
  }

  const lines = trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items: NotaItem[] = [];

  for (const line of lines) {
    const match = line.match(/^\[([^\]]+)\]\s*(.*)$/);
    if (match) {
      items.push({
        id: `nota_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        fecha: match[1].trim(),
        texto: match[2].trim()
      });
    } else {
      items.push({
        id: `nota_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        fecha: new Date().toISOString(),
        texto: line
      });
    }
  }

  return items;
};

const RELACION_TIPO_LABELS: Record<RelacionPersonalTipo, string> = {
  pareja: 'Pareja',
  hijo_a: 'Hijo/a',
  padre_madre: 'Padre/Madre',
  hermano_a: 'Hermano/a',
  familiar: 'Familiar',
  amigo: 'Amigo/a',
  otro: 'Otro',
};

const normalizeRelacionTipo = (rawLabel: string): { tipo: RelacionPersonalTipo; custom?: string } => {
  const clean = rawLabel
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (!clean) return { tipo: 'otro' };
  if (clean.includes('pareja') || clean.includes('conyuge') || clean.includes('espos') || clean.includes('marido') || clean.includes('mujer') || clean.includes('novi') || clean.includes('partner') || clean.includes('spouse')) {
    return { tipo: 'pareja' };
  }
  if (clean.includes('hij') || clean.includes('child') || clean.includes('son') || clean.includes('daughter')) {
    return { tipo: 'hijo_a' };
  }
  if (clean.includes('padre') || clean.includes('madre') || clean.includes('parent') || clean.includes('father') || clean.includes('mother')) {
    return { tipo: 'padre_madre' };
  }
  if (clean.includes('herman') || clean.includes('sibling') || clean.includes('brother') || clean.includes('sister')) {
    return { tipo: 'hermano_a' };
  }
  if (clean.includes('familiar') || clean.includes('family') || clean.includes('relative')) {
    return { tipo: 'familiar' };
  }
  if (clean.includes('amig') || clean.includes('friend')) {
    return { tipo: 'amigo' };
  }
  if (clean === 'otro' || clean === 'otra' || clean === 'other') {
    return { tipo: 'otro' };
  }
  return { tipo: 'otro', custom: rawLabel.trim() };
};

/**
 * Formats personal/family relationships into an Excel string
 */
export const formatRelacionesPersonales = (rels?: RelacionContacto[]): string => {
  if (!Array.isArray(rels) || rels.length === 0) return '';
  return rels
    .map((r) => {
      const label = r.tipo === 'otro' && r.etiquetaPersonalizada
        ? r.etiquetaPersonalizada
        : RELACION_TIPO_LABELS[r.tipo] || 'Otro';
      const parts = [`${label}: ${r.nombre}`];
      if (r.fechaNacimiento) parts.push(`Nac: ${r.fechaNacimiento}`);
      if (r.notas) parts.push(r.notas);
      return parts.join(' | ');
    })
    .join('\n');
};

/**
 * Parses personal/family relationships from an Excel cell
 */
export const parseRelacionesPersonales = (raw: string): RelacionContacto[] => {
  if (!raw || typeof raw !== 'string' || raw.trim() === '') return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item: any) => item && String(item.nombre || '').trim())
          .map((item: any) => {
            const tipoNorm = normalizeRelacionTipo(String(item.tipo || 'otro'));
            const custom = item.etiquetaPersonalizada ? String(item.etiquetaPersonalizada).trim() : tipoNorm.custom;
            const fecha = item.fechaNacimiento ? parseExcelDate(item.fechaNacimiento) : '';
            const notas = item.notas ? String(item.notas).trim() : '';
            return {
              id: item.id || `rel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              tipo: (RELACION_TIPO_LABELS[item.tipo as RelacionPersonalTipo] ? item.tipo : tipoNorm.tipo) as RelacionPersonalTipo,
              nombre: String(item.nombre).trim(),
              ...(tipoNorm.tipo === 'otro' && custom ? { etiquetaPersonalizada: custom } : {}),
              ...(fecha ? { fechaNacimiento: fecha } : {}),
              ...(notas ? { notas } : {}),
            };
          });
      }
    } catch {
      // Fall back to line-based parsing
    }
  }

  const lines = trimmed.replace(/_x000D_\n?/g, '\n').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const items: RelacionContacto[] = [];

  for (const line of lines) {
    const segments = line.split('|').map(s => s.trim()).filter(Boolean);
    if (segments.length === 0) continue;

    const first = segments[0];
    const colonIdx = first.indexOf(':');
    let tipo: RelacionPersonalTipo = 'otro';
    let customLabel: string | undefined;
    let nombre = first;

    if (colonIdx > 0) {
      const rawLabel = first.slice(0, colonIdx).trim();
      nombre = first.slice(colonIdx + 1).trim();
      const mapped = normalizeRelacionTipo(rawLabel);
      tipo = mapped.tipo;
      customLabel = mapped.custom;
    }

    if (!nombre) continue;

    let fechaNacimiento = '';
    const extraNotes: string[] = [];

    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      const nacMatch = seg.match(/^(?:nac|nacimiento|fecha|bday|dob)\s*:\s*(.+)$/i);
      if (nacMatch) {
        fechaNacimiento = parseExcelDate(nacMatch[1].trim());
      } else {
        extraNotes.push(seg);
      }
    }

    const notas = extraNotes.join(' | ').trim();
    items.push({
      id: `rel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tipo,
      nombre,
      ...(tipo === 'otro' && customLabel ? { etiquetaPersonalizada: customLabel } : {}),
      ...(fechaNacimiento ? { fechaNacimiento } : {}),
      ...(notas ? { notas } : {}),
    });
  }

  return items;
};

/**
 * Formats additional phones or emails into an Excel string
 */
export const formatDatosAdicionales = (items?: ContactoDatoAdicional[]): string => {
  if (!Array.isArray(items) || items.length === 0) return '';
  return items
    .filter((i) => i && String(i.valor || '').trim().length > 0)
    .map((i) => (i.etiqueta ? `${i.etiqueta}: ${i.valor.trim()}` : i.valor.trim()))
    .join('\n');
};

/**
 * Parses additional phones or emails from an Excel cell
 */
export const parseDatosAdicionales = (raw: string, defaultLabel: string): ContactoDatoAdicional[] => {
  if (!raw || typeof raw !== 'string' || raw.trim() === '') return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item: any) => item && String(item.valor || '').trim())
          .map((item: any) => ({
            id: item.id || `dato_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            etiqueta: String(item.etiqueta || defaultLabel).trim() || defaultLabel,
            valor: String(item.valor).trim(),
          }));
      }
    } catch {
      // Fall back to line/semicolon parsing
    }
  }

  const lines = trimmed
    .replace(/_x000D_\n?/g, '\n')
    .split(/[\r\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines
    .map((line) => {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0 && colonIdx < 24) {
        const label = line.slice(0, colonIdx).trim();
        const val = line.slice(colonIdx + 1).trim();
        if (val) {
          return {
            id: `dato_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            etiqueta: label || defaultLabel,
            valor: val,
          };
        }
      }
      return {
        id: `dato_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        etiqueta: defaultLabel,
        valor: line,
      };
    })
    .filter((item) => item.valor.length > 0);
};

/**
 * Safely converts string, array, or object to a comma-separated string
 */
export const safeArrayToString = (val: any): string => {
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) {
    return val
      .map(item => {
        if (item === null || item === undefined) return '';
        if (typeof item === 'object') {
          if (item.name && item.code) return `${item.code} - ${item.name}`;
          return JSON.stringify(item);
        }
        return String(item).trim();
      })
      .filter(Boolean)
      .join(', ');
  }
  if (typeof val === 'string') return val.trim();
  return String(val).trim();
};

export const safeString = (val: any, fallback = ''): string => {
  if (val === null || val === undefined) return fallback;
  const s = String(val).trim();
  return s.length > 0 ? s : fallback;
};

/**
 * Programmatic file download helper using Blob (safe across modern browsers)
 */
export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
};

/**
 * Normalizes text to lowercase without accents or special characters
 */
const normalizeKey = (key: string): string => {
  return String(key || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
};

const getRowField = (normRow: Record<string, any>, possibleKeys: string[]): any => {
  let exactHeaderExists = false;
  for (const k of possibleKeys) {
    if (Object.prototype.hasOwnProperty.call(normRow, k)) {
      exactHeaderExists = true;
      const val = normRow[k];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return val;
      }
    }
  }
  // If an exact column header exists in the sheet and its cell is blank for this row,
  // respect that blank value instead of stealing values from unrelated columns!
  if (exactHeaderExists) {
    return undefined;
  }

  // Substring fallback ONLY when none of the exact headers exist in the sheet,
  // guarding against ambiguous short tokens ('id', 'fecha', 'notas', 'email', 'telefono', 'descripcion', 'resolucion')
  const strictOnlyTokens = new Set([
    'id',
    'fecha',
    'notas',
    'nota',
    'email',
    'mail',
    'telefono',
    'tel',
    'empresa',
    'descripcion',
    'resolucion',
  ]);
  for (const [normKey, val] of Object.entries(normRow)) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      for (const k of possibleKeys) {
        if (!strictOnlyTokens.has(k) && k.length >= 5 && normKey.includes(k)) {
          return val;
        }
      }
    }
  }
  return undefined;
};

const SPANISH_MONTHS: Record<string, string> = {
  ene: '01', enero: '01', jan: '01',
  feb: '02', febrero: '02',
  mar: '03', marzo: '03',
  abr: '04', abril: '04', apr: '04',
  may: '05', mayo: '05',
  jun: '06', junio: '06',
  jul: '07', julio: '07',
  ago: '08', agosto: '08', aug: '08',
  sep: '09', sept: '09', septiembre: '09',
  oct: '10', octubre: '10',
  nov: '11', noviembre: '11',
  dic: '12', diciembre: '12', dec: '12',
};

const buildValidatedIsoDate = (y: number, m: number, d: number): string | undefined => {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return undefined;
  if (y < 1900 || y > 2150 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/**
 * Parses an Excel date value into a strict YYYY-MM-DD string, or undefined if empty/invalid.
 * Anchors Date instances at +12h so local-midnight dates from SheetJS never shift -1 day in UTC+1/UTC+2.
 */
export const parseOptionalExcelDate = (val: any): string | undefined => {
  if (val === null || val === undefined || val === '') return undefined;

  if (val instanceof Date) {
    if (isNaN(val.getTime())) return undefined;
    const noonAnchored = new Date(val.getTime() + 12 * 3600 * 1000);
    return noonAnchored.toISOString().slice(0, 10);
  }

  if (typeof val === 'number') {
    if (!isFinite(val) || val < 1000 || val > 100000) return undefined;
    const date = new Date(Math.round((val - 25569) * 86400 * 1000) + 12 * 3600 * 1000);
    return !isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : undefined;
  }

  const str = String(val).trim();
  if (!str) return undefined;

  // 1. YYYY-MM-DD / YYYY/M/D / YYYY.M.D (with optional trailing timestamp)
  const ymd = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})(?:$|[\sT])/);
  if (ymd) {
    return buildValidatedIsoDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  }

  // 2. DD/MM/YYYY / D-M-YYYY / D.M.YYYY
  const dmy4 = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})(?:$|\s)/);
  if (dmy4) {
    return buildValidatedIsoDate(Number(dmy4[3]), Number(dmy4[2]), Number(dmy4[1]));
  }

  // 3. DD/MM/YY / D-M-YY
  const dmy2 = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2})$/);
  if (dmy2) {
    const yr = Number(dmy2[3]);
    const fullYear = yr >= 70 ? 1900 + yr : 2000 + yr;
    return buildValidatedIsoDate(fullYear, Number(dmy2[2]), Number(dmy2[1]));
  }

  // 4. Spanish / English text dates: "5 dic 2026" / "05 de diciembre de 2026"
  const textDate = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/^(\d{1,2})(?:\s+de)?\s+([a-z]{3,10})\.?(?:\s+de)?[\s,\-]+(\d{4})$/);
  if (textDate) {
    const mm = SPANISH_MONTHS[textDate[2]];
    if (mm) {
      return buildValidatedIsoDate(Number(textDate[3]), Number(mm), Number(textDate[1]));
    }
  }

  // 5. Numeric string serial number (e.g. "46361")
  if (/^\d{5}$/.test(str)) {
    const serial = Number(str);
    const date = new Date(Math.round((serial - 25569) * 86400 * 1000) + 12 * 3600 * 1000);
    return !isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : undefined;
  }

  return undefined;
};

/**
 * Normalizes Date inputs (Excel serial numbers, date strings, Date objects) with fallback to today
 */
const parseExcelDate = (val: any, fallback?: string): string => {
  return parseOptionalExcelDate(val) || fallback || new Date().toISOString().slice(0, 10);
};

/**
 * Extract 8-digit UNSPSC codes from string and resolve official names and segments
 */
const extractUnspscCodes = (raw: string): UnspscCode[] => {
  if (!raw) return [];
  const codeMatches = raw.match(/\b\d{8}\b/g);
  if (codeMatches) {
    const unique = [...new Set(codeMatches)];
    return unique.map(code => {
      const found = findUnspscCode(code);
      return found 
        ? { code: found.code, name: found.name, segment: found.segment } 
        : { code, name: `Código UNSPSC ${code}` };
    });
  }
  return [];
};

/**
 * Normalizes Empresa Tipo
 */
const normalizeTipo = (raw: any): EmpresaTipo => {
  const norm = normalizeKey(String(raw || ''));
  if (norm.includes('distrib')) return 'distribuidor';
  if (norm.includes('servici')) return 'servicios';
  if (norm.includes('otro')) return 'otros';
  return 'fabricante';
};

/**
 * Normalizes Empresa Estado
 */
const normalizeEstado = (raw: any): EmpresaEstado => {
  const norm = normalizeKey(String(raw || ''));
  if (norm.includes('homolog') || norm.includes('aprobad')) return 'homologado';
  if (norm.includes('cuarent') || norm.includes('bloquead')) return 'en_cuarentena';
  if (norm.includes('noapto') || norm.includes('rechazad')) return 'no_apto';
  if (norm.includes('inactiv') || norm.includes('baja')) return 'inactivo';
  if (norm.includes('validad')) return 'validado';
  if (norm.includes('proceso') || norm.includes('tramite') || norm.includes('evaluac')) return 'en_proceso';
  return 'prospecto';
};

/**
 * Builds the multi-sheet Excel workbook for all SRM data (shared between browser export and Node scripts)
 */
export const buildExcelWorkbook = (
  empresas: Empresa[],
  contactos: Contacto[],
  interacciones: Interaccion[],
  relaciones: Relacion[],
  documentos: Documento[] = []
): XLSX.WorkBook => {
  const wb = XLSX.utils.book_new();

    // 1. Empresas Sheet
    const empresasHeaders = [
      'ID', 'Nombre', 'Tipo', 'Estado', 'NIT_CIF', 'DUNS', 'Direccion', 'CP', 'Ciudad', 'Provincia', 'Pais', 
      'Latitud', 'Longitud', 'Telefono', 'Email', 'Web', 'Grupo', 'Facturacion', 'Empleados', 'AnoFundacion', 
      'FormaJuridica', 'CNAE', 'CapitalSocial', 'PlazoPago', 'MetodoPago', 'IBAN', 'Tags', 'RolesAdicionales', 
      'Notas', 'NotasHistorial', 'UNSPSC', 'Evaluacion_Plazos', 'Evaluacion_Calidad', 'Evaluacion_Flexibilidad', 
      'Evaluacion_Comentarios', 'SedesAdicionales', 'VIES_Valido', 'VIES_FechaConsulta', 'VIES_NombreOficial', 'VIES_DireccionOficial', 'FechaCreacion'
    ];

    const empresasData = empresas.map(e => ({
      ID: e.id || '',
      Nombre: safeString(e.nombre),
      Tipo: safeString(e.tipo, 'fabricante'),
      Estado: safeString(e.estado, 'prospecto'),
      NIT_CIF: safeString(e.nit),
      DUNS: safeString(e.duns),
      Direccion: safeString(e.direccion),
      CP: safeString(e.cp),
      Ciudad: safeString(e.ciudad),
      Provincia: safeString(e.provincia),
      Pais: safeString(e.pais, 'España'),
      Latitud: e._lat !== undefined && !isNaN(e._lat) ? e._lat : '',
      Longitud: e._lon !== undefined && !isNaN(e._lon) ? e._lon : '',
      Telefono: safeString(e.telefono),
      Email: safeString(e.email),
      Web: safeString(e.web),
      Grupo: safeString(e.grupo),
      Facturacion: safeString(e.facturacion),
      Empleados: safeString(e.empleados),
      AnoFundacion: safeString(e.anoFundacion),
      FormaJuridica: safeString(e.formaJuridica),
      CNAE: safeString(e.cnae),
      CapitalSocial: safeString(e.capitalSocial),
      PlazoPago: safeString(e.plazoPago),
      MetodoPago: safeString(e.metodoPago),
      IBAN: safeString(e.iban),
      Tags: safeArrayToString(e.tags),
      RolesAdicionales: safeArrayToString(e.esTambien),
      Notas: safeString(e.notas),
      NotasHistorial: formatNotasHistorial(e.notasHistorial),
      UNSPSC: (e.unspscCodes || []).map(u => `${u.code} - ${u.name}`).join('; '),
      Evaluacion_Plazos: e.evaluacion?.plazos ?? '',
      Evaluacion_Calidad: e.evaluacion?.calidad ?? '',
      Evaluacion_Flexibilidad: e.evaluacion?.flexibilidad ?? '',
      Evaluacion_Comentarios: safeString(e.evaluacion?.comentarios),
      SedesAdicionales: formatOtrasDirecciones(e.otrasDirecciones),
      VIES_Valido: e.viesValido === true ? 'si' : (e.viesValido === false ? 'no' : ''),
      VIES_FechaConsulta: safeString(e.viesFechaConsulta),
      VIES_NombreOficial: safeString(e.viesNombreOficial),
      VIES_DireccionOficial: safeString(e.viesDireccionOficial),
      FechaCreacion: safeString(e.fecha_creacion, new Date().toISOString().slice(0, 10)),
    }));

    const wsEmpresas = empresasData.length > 0
      ? XLSX.utils.json_to_sheet(empresasData)
      : XLSX.utils.aoa_to_sheet([empresasHeaders]);
    
    wsEmpresas['!cols'] = [
      { wch: 24 }, { wch: 28 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 14 }, { wch: 30 },
      { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 14 }, { wch: 14 },
      { wch: 16 }, { wch: 25 }, { wch: 22 }, { wch: 18 }, { wch: 16 }, { wch: 14 },
      { wch: 14 }, { wch: 16 }, { wch: 24 }, { wch: 16 }, { wch: 20 }, { wch: 20 },
      { wch: 26 }, { wch: 22 }, { wch: 20 }, { wch: 30 }, { wch: 30 }, { wch: 35 },
      { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 25 }, { wch: 35 }, { wch: 12 },
      { wch: 16 }, { wch: 25 }, { wch: 25 }, { wch: 16 }
    ];
    XLSX.utils.book_append_sheet(wb, wsEmpresas, 'Empresas');

    // 2. Contactos Sheet
    const contactosHeaders = [
      'ID', 'Nombre', 'EmpresaPrincipal', 'ID_Empresa', 'EmpresasAsociadas', 'ID_EmpresasAsociadas',
      'Cargo', 'ReportaA', 'ID_ReportaA', 'Telefono', 'OtrosTelefonos', 'Email', 'OtrosEmails', 'LinkedIn', 'Cumpleanos', 'Estado', 'MotivoInactivo', 
      'Intereses', 'RelacionesPersonales', 'EmpresasAnteriores', 'DondeSeConocio', 'Tags', 'Notas', 'NotasHistorial', 'FechaCreacion'
    ];

    const contactosData = contactos.map(c => {
      const emp = empresas.find(e => e.id === c.empresaId);
      const sup = contactos.find(s => s.id === c.reportaA);
      const extraEmps = (c.empresaIds || [])
        .map(id => empresas.find(e => e.id === id)?.nombre || id)
        .filter(Boolean);

      return {
        ID: c.id || '',
        Nombre: safeString(c.nombre),
        EmpresaPrincipal: emp?.nombre || '',
        ID_Empresa: c.empresaId || '',
        EmpresasAsociadas: extraEmps.join(', '),
        ID_EmpresasAsociadas: (c.empresaIds || []).join(', '),
        Cargo: safeString(c.cargo),
        ReportaA: sup?.nombre || '',
        ID_ReportaA: c.reportaA || '',
        Telefono: safeString(c.telefono),
        OtrosTelefonos: formatDatosAdicionales(c.telefonosAdicionales),
        Email: safeString(c.email),
        OtrosEmails: formatDatosAdicionales(c.emailsAdicionales),
        LinkedIn: safeString(c.linkedin),
        Cumpleanos: safeString(c.cumpleanos),
        Estado: safeString(c.estado, 'activo'),
        MotivoInactivo: safeString(c.motivoInactivo),
        Intereses: safeArrayToString(c.intereses),
        RelacionesPersonales: formatRelacionesPersonales(c.relacionesPersonales),
        EmpresasAnteriores: safeArrayToString(c.empresasAnteriores),
        DondeSeConocio: safeArrayToString(c.empresaConocido),
        Tags: safeArrayToString(c.tags),
        Notas: safeString(c.notas),
        NotasHistorial: formatNotasHistorial(c.notasHistorial),
        FechaCreacion: safeString(c.fecha_creacion, new Date().toISOString().slice(0, 10)),
      };
    });

    const wsContactos = contactosData.length > 0
      ? XLSX.utils.json_to_sheet(contactosData)
      : XLSX.utils.aoa_to_sheet([contactosHeaders]);

    wsContactos['!cols'] = [
      { wch: 24 }, { wch: 24 }, { wch: 25 }, { wch: 24 }, { wch: 25 }, { wch: 24 },
      { wch: 22 }, { wch: 20 }, { wch: 24 }, { wch: 16 }, { wch: 24 }, { wch: 25 }, { wch: 24 }, { wch: 25 }, { wch: 14 },
      { wch: 12 }, { wch: 20 }, { wch: 22 }, { wch: 30 }, { wch: 25 }, { wch: 22 }, { wch: 22 },
      { wch: 28 }, { wch: 28 }, { wch: 15 }
    ];
    XLSX.utils.book_append_sheet(wb, wsContactos, 'Contactos');

    // 3. Interacciones Sheet + 3b. Proximas_Acciones Sheet (cada acción en su propia fila)
    const interaccionesHeaders = [
      'ID', 'Asunto', 'Tipo', 'Fecha', 'FechaLimite', 'Lugar', 'Estado', 'Contactos', 
      'ID_Contactos', 'Empresas', 'ID_Empresas', 'Tags', 'Descripcion', 'Resolucion', 'Pasos', 'Archivo'
    ];

    const proximasAccionesHeaders = [
      'ID_Paso', 'ID_Interaccion', 'Asunto_Interaccion', 'Fecha_Interaccion', 'Orden', 'Estado', 'FechaLimite', 'Accion'
    ];
    const proximasAccionesData: Record<string, any>[] = [];

    const interaccionesData = interacciones.map((i, interIdx) => {
      const allContIds = i.contactoIds?.length ? i.contactoIds : (i.contactoId ? [i.contactoId] : []);
      const conts = allContIds.map(cid => contactos.find(c => c.id === cid)).filter(Boolean) as Contacto[];
      
      const empNamesFromConts = conts.map(c => empresas.find(e => e.id === c.empresaId)?.nombre).filter(Boolean) as string[];
      const empNamesFromInters = (i.empresaIds || []).map(eid => empresas.find(e => e.id === eid)?.nombre).filter(Boolean) as string[];
      const allEmpNames = [...new Set([...empNamesFromConts, ...empNamesFromInters])];

      const normalizedPasos = normalizePasosArray(i.pasos, i.fecha);
      const pasosFormatted = formatPasosForExcel(normalizedPasos, i.fecha);
      const effectiveFechaLimite =
        parseOptionalExcelDate(i.fechaLimite) ||
        (i.estado === 'pendiente' ? getMaxPasoDate(normalizedPasos) : '') ||
        '';

      normalizedPasos.forEach((paso, pIdx) => {
        proximasAccionesData.push({
          ID_Paso: paso.id || `${i.id || `inter_${interIdx + 1}`}_p${pIdx + 1}`,
          ID_Interaccion: i.id || '',
          Asunto_Interaccion: safeString(i.asunto),
          Fecha_Interaccion: safeString(i.fecha),
          Orden: pIdx + 1,
          Estado: paso.completado ? 'completada' : 'pendiente',
          FechaLimite: safeString(paso.fecha),
          Accion: safeString(paso.texto),
        });
      });

      return {
        ID: i.id || '',
        Asunto: safeString(i.asunto),
        Tipo: safeString(i.tipo, 'reunion'),
        Fecha: safeString(i.fecha),
        FechaLimite: effectiveFechaLimite,
        Lugar: safeString(i.lugar),
        Estado: safeString(i.estado, 'pendiente'),
        Contactos: conts.map(c => c.nombre).join(', '),
        ID_Contactos: allContIds.join(', '),
        Empresas: allEmpNames.join(', '),
        ID_Empresas: (i.empresaIds || []).join(', '),
        Tags: safeArrayToString(i.tags),
        Descripcion: deduplicateRepeatedTextBlock(i.descripcion),
        Resolucion: deduplicateRepeatedTextBlock(i.resolucion),
        Pasos: pasosFormatted,
        Archivo: safeString(i.archivo),
      };
    });

    const wsInteracciones = interaccionesData.length > 0
      ? XLSX.utils.json_to_sheet(interaccionesData)
      : XLSX.utils.aoa_to_sheet([interaccionesHeaders]);

    wsInteracciones['!cols'] = [
      { wch: 24 }, { wch: 30 }, { wch: 12 }, { wch: 12 }, { wch: 13 }, { wch: 25 },
      { wch: 14 }, { wch: 25 }, { wch: 24 }, { wch: 25 }, { wch: 24 }, { wch: 22 },
      { wch: 38 }, { wch: 34 }, { wch: 48 }, { wch: 25 }
    ];
    XLSX.utils.book_append_sheet(wb, wsInteracciones, 'Interacciones');

    const wsProximasAcciones = proximasAccionesData.length > 0
      ? XLSX.utils.json_to_sheet(proximasAccionesData)
      : XLSX.utils.aoa_to_sheet([proximasAccionesHeaders]);

    wsProximasAcciones['!cols'] = [
      { wch: 24 }, { wch: 24 }, { wch: 34 }, { wch: 16 }, { wch: 8 }, { wch: 14 }, { wch: 14 }, { wch: 52 }
    ];
    XLSX.utils.book_append_sheet(wb, wsProximasAcciones, 'Proximas_Acciones');

    // 4. Relaciones Sheet
    const relacionesHeaders = ['ID', 'Fabricante', 'ID_Fabricante', 'Distribuidor', 'ID_Distribuidor', 'Preferente', 'Notas'];
    const relacionesData = relaciones.map(r => {
      const f = empresas.find(e => e.id === r.fabricanteId);
      const d = empresas.find(e => e.id === r.distribuidorId);
      return {
        ID: r.id || '',
        Fabricante: f?.nombre || '',
        ID_Fabricante: r.fabricanteId || '',
        Distribuidor: d?.nombre || '',
        ID_Distribuidor: r.distribuidorId || '',
        Preferente: r.preferente === 'si' ? 'si' : 'no',
        Notas: safeString(r.notas),
      };
    });

    const wsRelaciones = relacionesData.length > 0
      ? XLSX.utils.json_to_sheet(relacionesData)
      : XLSX.utils.aoa_to_sheet([relacionesHeaders]);

    wsRelaciones['!cols'] = [
      { wch: 24 }, { wch: 25 }, { wch: 24 }, { wch: 25 }, { wch: 24 }, { wch: 12 }, { wch: 30 }
    ];
    XLSX.utils.book_append_sheet(wb, wsRelaciones, 'Relaciones');

    // 5. Documentos Sheet (si existen)
    if (documentos && documentos.length > 0) {
      const docsHeaders = ['ID', 'Empresa', 'ID_Empresa', 'Nombre', 'Fecha', 'FechaCaducidad', 'URL'];
      const docsData = documentos.map(d => {
        const emp = empresas.find(e => e.id === d.empresaId);
        return {
          ID: d.id || '',
          Empresa: emp?.nombre || '',
          ID_Empresa: d.empresaId || '',
          Nombre: safeString(d.nombre),
          Fecha: safeString(d.fecha),
          FechaCaducidad: safeString(d.fechaCaducidad),
          URL: safeString(d.url),
        };
      });

      const wsDocs = XLSX.utils.json_to_sheet(docsData);
      wsDocs['!cols'] = [
        { wch: 24 }, { wch: 28 }, { wch: 24 }, { wch: 28 }, { wch: 14 }, { wch: 14 }, { wch: 35 }
      ];
      XLSX.utils.book_append_sheet(wb, wsDocs, 'Documentos');
    }

    // 6. Resumen de Tags (para auditoría y gestión rápida de etiquetas)
    const tagCountMap: Record<string, { empresas: number; contactos: number; interacciones: number }> = {};
    empresas.forEach(e => (e.tags || []).forEach(t => {
      const tag = t.trim();
      if (!tag) return;
      if (!tagCountMap[tag]) tagCountMap[tag] = { empresas: 0, contactos: 0, interacciones: 0 };
      tagCountMap[tag].empresas++;
    }));
    contactos.forEach(c => (c.tags || []).forEach(t => {
      const tag = t.trim();
      if (!tag) return;
      if (!tagCountMap[tag]) tagCountMap[tag] = { empresas: 0, contactos: 0, interacciones: 0 };
      tagCountMap[tag].contactos++;
    }));
    interacciones.forEach(i => (i.tags || []).forEach(t => {
      const tag = t.trim();
      if (!tag) return;
      if (!tagCountMap[tag]) tagCountMap[tag] = { empresas: 0, contactos: 0, interacciones: 0 };
      tagCountMap[tag].interacciones++;
    }));

    const tagsSummaryData = Object.entries(tagCountMap).map(([tag, counts]) => ({
      Etiqueta: tag,
      EnEmpresas: counts.empresas,
      EnContactos: counts.contactos,
      EnInteracciones: counts.interacciones,
      TotalUso: counts.empresas + counts.contactos + counts.interacciones
    })).sort((a, b) => b.TotalUso - a.TotalUso);

    if (tagsSummaryData.length > 0) {
      const wsTags = XLSX.utils.json_to_sheet(tagsSummaryData);
      wsTags['!cols'] = [{ wch: 24 }, { wch: 15 }, { wch: 15 }, { wch: 16 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, wsTags, 'Etiquetas');
    }

  return wb;
};

/**
 * Exports all SRM data (Empresas, Contactos, Interacciones, Relaciones, Documentos) into an exact, formatted Excel backup
 */
export const exportToExcel = (
  empresas: Empresa[],
  contactos: Contacto[],
  interacciones: Interaccion[],
  relaciones: Relacion[],
  documentos: Documento[] = []
): { success: boolean; filename: string; counts: { empresas: number; contactos: number; interacciones: number; relaciones: number; documentos: number } } => {
  try {
    const wb = buildExcelWorkbook(empresas, contactos, interacciones, relaciones, documentos);

    // Generate buffer & trigger download via Blob
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8'
    });
    const filename = `srm_backup_${new Date().toISOString().slice(0, 10)}.xlsx`;
    downloadBlob(blob, filename);

    return {
      success: true,
      filename,
      counts: {
        empresas: empresas.length,
        contactos: contactos.length,
        interacciones: interacciones.length,
        relaciones: relaciones.length,
        documentos: documentos.length,
      }
    };
  } catch (err: any) {
    console.error('Error al exportar a Excel:', err);
    throw new Error(err.message || 'Error al generar el archivo Excel');
  }
};

/**
 * Generates and downloads a clean, ready-to-fill Excel template for importing suppliers, contacts and interactions
 */
export const downloadExcelTemplate = () => {
  const wb = XLSX.utils.book_new();

  // 1. Template Empresas
  const templateEmpresas = [
    {
      ID: '', // Dejar vacío para nuevo proveedor, o incluir ID para actualizar
      Nombre: 'Acme Componentes S.L.',
      Tipo: 'fabricante',
      Estado: 'homologado',
      NIT_CIF: 'B12345678',
      DUNS: '46-123-4567',
      Direccion: 'Polígono Industrial Las Mercedes, Calle A 14',
      CP: '28022',
      Ciudad: 'Madrid',
      Provincia: 'Madrid',
      Pais: 'España',
      Latitud: 40.4468,
      Longitud: -3.5855,
      Telefono: '+34 912 345 678',
      Email: 'contacto@acmecomponentes.es',
      Web: 'https://www.acmecomponentes.es',
      Grupo: 'Grupo Acme',
      Tags: 'tornillería, sujeción, industrial, fijaciones',
      RolesAdicionales: 'distribuidor',
      Notas: 'Proveedor estratégico de fijaciones mecánicas.',
      UNSPSC: '31161500 - Tornillos, pernos y tuercas',
      SedesAdicionales: 'Almacén Barcelona | Carrer Major 12 | 08001 | Barcelona',
      VIES_Valido: 'si'
    },
    {
      ID: '',
      Nombre: 'Distribuciones Logísticas Ibérica S.A.',
      Tipo: 'distribuidor',
      Estado: 'en_proceso',
      NIT_CIF: 'A87654321',
      DUNS: '',
      Direccion: 'Avenida del Transporte 5',
      CP: '08040',
      Ciudad: 'Barcelona',
      Provincia: 'Barcelona',
      Pais: 'España',
      Latitud: 41.3521,
      Longitud: 2.1487,
      Telefono: '+34 934 567 890',
      Email: 'info@distribucionesiberica.com',
      Web: 'https://distribucionesiberica.com',
      Grupo: '',
      Tags: 'logística, embalaje, transporte, palés',
      RolesAdicionales: 'servicios',
      Notas: 'En proceso de validación de solvencia técnica.',
      UNSPSC: '78101800 - Servicios de transporte de carga por carretera',
      SedesAdicionales: '',
      VIES_Valido: 'si'
    }
  ];
  const wsEmpresas = XLSX.utils.json_to_sheet(templateEmpresas);
  wsEmpresas['!cols'] = [
    { wch: 24 }, { wch: 32 }, { wch: 14 }, { wch: 14 }, { wch: 15 }, { wch: 35 },
    { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 14 },
    { wch: 18 }, { wch: 28 }, { wch: 25 }, { wch: 18 }, { wch: 30 }, { wch: 18 },
    { wch: 35 }, { wch: 35 }, { wch: 35 }, { wch: 12 }
  ];
  XLSX.utils.book_append_sheet(wb, wsEmpresas, 'Proveedores');

  // 2. Template Contactos
  const templateContactos = [
    {
      ID: '', // Dejar vacío para nuevo contacto, o incluir ID para actualizar
      Nombre: 'Carlos Martínez González',
      EmpresaPrincipal: 'Acme Componentes S.L.',
      ID_Empresa: '',
      Cargo: 'Director Comercial',
      ReportaA: '',
      ID_ReportaA: '',
      Telefono: '+34 611 223 344',
      OtrosTelefonos: 'Oficina: +34 911 223 344',
      Email: 'carlos.martinez@acmecomponentes.es',
      OtrosEmails: 'Personal: carlos.personal@gmail.com',
      LinkedIn: 'https://linkedin.com/in/carlosmartinez',
      Cumpleanos: '1984-05-14',
      Estado: 'activo',
      Tags: 'decisor, comercial, tornillería',
      Intereses: 'fidelización, contratos marco',
      RelacionesPersonales: 'Pareja: Ana\nHijo/a: Mateo | Nac: 2018-06-12 | Juega al tenis',
      EmpresasAnteriores: 'Fijaciones del Norte',
      DondeSeConocio: 'Feria MetalMadrid 2024',
      Notas: 'Persona de contacto clave para cotizaciones.'
    },
    {
      ID: '',
      Nombre: 'Laura Gómez Sánchez',
      EmpresaPrincipal: 'Distribuciones Logísticas Ibérica S.A.',
      ID_Empresa: '',
      Cargo: 'Jefa de Cuentas Clave',
      ReportaA: '',
      ID_ReportaA: '',
      Telefono: '+34 622 334 455',
      OtrosTelefonos: '',
      Email: 'laura.gomez@distribucionesiberica.com',
      OtrosEmails: '',
      LinkedIn: '',
      Cumpleanos: '',
      Estado: 'activo',
      Tags: 'logística, atención al cliente',
      Intereses: 'rutas internacionales',
      RelacionesPersonales: '',
      EmpresasAnteriores: '',
      DondeSeConocio: 'Presentación comercial directa',
      Notas: 'Horario preferente de atención por las mañanas.'
    }
  ];
  const wsContactos = XLSX.utils.json_to_sheet(templateContactos);
  wsContactos['!cols'] = [
    { wch: 24 }, { wch: 26 }, { wch: 30 }, { wch: 24 }, { wch: 22 }, { wch: 18 }, { wch: 24 }, { wch: 18 },
    { wch: 24 }, { wch: 30 }, { wch: 24 }, { wch: 25 }, { wch: 12 }, { wch: 25 }, { wch: 22 }, { wch: 30 }, { wch: 25 }, { wch: 25 }, { wch: 35 }
  ];
  XLSX.utils.book_append_sheet(wb, wsContactos, 'Contactos');

  // 3. Template Interacciones
  const templateInteracciones = [
    {
      ID: '',
      Asunto: 'Negociación de tarifas y plazos 2026',
      Tipo: 'reunion',
      Fecha: '2026-11-20',
      FechaLimite: '2026-12-05',
      Lugar: 'Oficina Central Madrid',
      Estado: 'pendiente',
      Contactos: 'Carlos Martínez González',
      Empresas: 'Acme Componentes S.L.',
      Tags: 'negociación, tarifas, anual',
      Descripcion: 'Revisión semestral del acuerdo marco y volumen de compras.',
      Resolucion: '',
      Pasos: '[2026-11-20] [HECHO] Presentar volumen consumido en 2025\n[2026-11-27] [PENDIENTE] Recibir oferta revisada de descuentos\n[2026-12-05] [PENDIENTE] Firma del anexo contractual'
    }
  ];
  const wsInteracciones = XLSX.utils.json_to_sheet(templateInteracciones);
  wsInteracciones['!cols'] = [
    { wch: 24 }, { wch: 32 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 25 },
    { wch: 14 }, { wch: 28 }, { wch: 28 }, { wch: 24 }, { wch: 35 }, { wch: 25 }, { wch: 55 }
  ];
  XLSX.utils.book_append_sheet(wb, wsInteracciones, 'Interacciones');

  // 3b. Template Proximas_Acciones (1 fila por acción individual)
  const templateProximasAcciones = [
    {
      ID_Paso: '',
      ID_Interaccion: '',
      Asunto_Interaccion: 'Negociación de tarifas y plazos 2026',
      Fecha_Interaccion: '2026-11-20',
      Orden: 1,
      Estado: 'completada',
      FechaLimite: '2026-11-20',
      Accion: 'Presentar volumen consumido en 2025'
    },
    {
      ID_Paso: '',
      ID_Interaccion: '',
      Asunto_Interaccion: 'Negociación de tarifas y plazos 2026',
      Fecha_Interaccion: '2026-11-20',
      Orden: 2,
      Estado: 'pendiente',
      FechaLimite: '2026-11-27',
      Accion: 'Recibir oferta revisada de descuentos'
    },
    {
      ID_Paso: '',
      ID_Interaccion: '',
      Asunto_Interaccion: 'Negociación de tarifas y plazos 2026',
      Fecha_Interaccion: '2026-11-20',
      Orden: 3,
      Estado: 'pendiente',
      FechaLimite: '2026-12-05',
      Accion: 'Firma del anexo contractual'
    }
  ];
  const wsTemplateAcciones = XLSX.utils.json_to_sheet(templateProximasAcciones);
  wsTemplateAcciones['!cols'] = [
    { wch: 20 }, { wch: 20 }, { wch: 34 }, { wch: 16 }, { wch: 8 }, { wch: 14 }, { wch: 14 }, { wch: 50 }
  ];
  XLSX.utils.book_append_sheet(wb, wsTemplateAcciones, 'Proximas_Acciones');

  // 4. Sheet de Guía / Instrucciones
  const instrucciones = [
    { Campo: 'ID', Obligatorio: 'NO', Descripcion: 'Identificador único del sistema. Dejar en blanco para altas nuevas; si se incluye un ID existente, el sistema actualizará ese registro exacto evitando duplicados.' },
    { Campo: 'Nombre / Asunto', Obligatorio: 'SÍ', Descripcion: 'Nombre o Razón Social del proveedor/contacto, o asunto de la interacción.' },
    { Campo: 'FechaLimite (Interacciones)', Obligatorio: 'NO', Descripcion: 'Fecha límite de resolución de la interacción en formato YYYY-MM-DD o DD/MM/YYYY.' },
    { Campo: 'Descripcion / Resolucion', Obligatorio: 'NO', Descripcion: 'Descripcion corresponde al Detalle/Minuta de la interacción; Resolucion recoge la conclusión o acuerdo final sin duplicarse.' },
    { Campo: 'Hoja Proximas_Acciones', Obligatorio: 'NO', Descripcion: 'Tabla dedicada donde cada próxima acción va en su propia fila con Orden, Estado (pendiente/completada), FechaLimite y Accion, vinculada por ID_Interaccion o Asunto_Interaccion + Fecha_Interaccion.' },
    { Campo: 'Latitud / Longitud', Obligatorio: 'NO', Descripcion: 'Coordenadas numéricas GPS en el mapa (ej: 40.4468 y -3.5855). Se aceptan decimales con punto o coma.' },
    { Campo: 'Tags', Obligatorio: 'NO', Descripcion: 'Etiquetas o palabras clave separadas por comas (ej: mecánica, plástico, prioritario).' },
    { Campo: 'UNSPSC', Obligatorio: 'NO', Descripcion: 'Código numérico oficial de 8 dígitos de clasificación de suministros o servicios.' },
    { Campo: 'SedesAdicionales', Obligatorio: 'NO', Descripcion: 'Almacenes o sucursales secundarias separadas por plecas (|): Nombre | Dirección | CP | Ciudad' },
    { Campo: 'EmpresaPrincipal / ID_Empresa', Obligatorio: 'SÍ (para contacto)', Descripcion: 'Nombre de la empresa o su ID al que pertenece el contacto.' },
    { Campo: 'ReportaA / ID_ReportaA', Obligatorio: 'NO', Descripcion: 'Nombre o ID del contacto superior al que reporta jerárquicamente en el organigrama.' },
  ];
  const wsInstrucciones = XLSX.utils.json_to_sheet(instrucciones);
  wsInstrucciones['!cols'] = [{ wch: 22 }, { wch: 18 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones');

  const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8'
  });
  downloadBlob(blob, 'srm_plantilla_importacion.xlsx');
};

/**
 * Parses any uploaded Excel file (.xlsx, .xls, .csv), auto-detecting sheets and normalizing headers
 */
export const parseExcelFile = (file: File): Promise<ParsedExcelData> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array', cellDates: true });

        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          throw new Error('El archivo Excel no contiene ninguna hoja de cálculo.');
        }

        const sheetNames = wb.SheetNames;
        const normalizedSheetMap = new Map<string, string>();
        sheetNames.forEach(sn => normalizedSheetMap.set(normalizeKey(sn), sn));

        // Locate sheets
        let empresasSheetName = '';
        let contactosSheetName = '';
        let interaccionesSheetName = '';
        let proximasAccionesSheetName = '';
        let relacionesSheetName = '';
        let documentosSheetName = '';

        // 0. Identify Proximas_Acciones / Pasos_Interacciones sheet FIRST so it isn't confused with Interacciones
        for (const [norm, orig] of normalizedSheetMap.entries()) {
          if (
            norm === 'proximasacciones' ||
            norm === 'pasosinteracciones' ||
            norm === 'accionesinteracciones' ||
            norm.includes('proximaaccion') ||
            norm.includes('proximasaccion') ||
            norm.includes('pasosinteracc')
          ) {
            proximasAccionesSheetName = orig;
            break;
          }
        }

        // 1. Identify Empresas sheet
        for (const [norm, orig] of normalizedSheetMap.entries()) {
          if (
            orig !== proximasAccionesSheetName &&
            (norm.includes('empresa') || norm.includes('proveedor') || norm.includes('supplier') || norm.includes('fabricant') || norm.includes('distribuidor'))
          ) {
            empresasSheetName = orig;
            break;
          }
        }
        if (!empresasSheetName) {
          if (sheetNames.length === 1) {
            empresasSheetName = sheetNames[0];
          } else {
            for (const [norm, orig] of normalizedSheetMap.entries()) {
              if (orig !== proximasAccionesSheetName && (norm.includes('sheet') || norm.includes('hoja') || norm.includes('datos') || norm.includes('principal'))) {
                empresasSheetName = orig;
                break;
              }
            }
            if (!empresasSheetName) empresasSheetName = sheetNames[0];
          }
        }

        // 2. Identify Contactos sheet
        for (const [norm, orig] of normalizedSheetMap.entries()) {
          if (orig !== empresasSheetName && orig !== proximasAccionesSheetName && (norm.includes('contacto') || norm.includes('persona') || norm.includes('people') || norm.includes('contact'))) {
            contactosSheetName = orig;
            break;
          }
        }

        // 3. Identify Interacciones sheet
        for (const [norm, orig] of normalizedSheetMap.entries()) {
          if (
            orig !== empresasSheetName &&
            orig !== contactosSheetName &&
            orig !== proximasAccionesSheetName &&
            (norm.includes('interacc') || norm.includes('reunion') || norm.includes('seguimiento') || norm.includes('activity'))
          ) {
            interaccionesSheetName = orig;
            break;
          }
        }

        // 3b. Fallback check for generic "Pasos" / "Acciones" sheet name
        if (!proximasAccionesSheetName) {
          for (const [norm, orig] of normalizedSheetMap.entries()) {
            if (
              orig !== empresasSheetName &&
              orig !== contactosSheetName &&
              orig !== interaccionesSheetName &&
              (norm === 'pasos' || norm === 'acciones' || norm === 'compromisos' || norm === 'subtareas')
            ) {
              proximasAccionesSheetName = orig;
              break;
            }
          }
        }

        // 4. Identify Relaciones sheet
        for (const [norm, orig] of normalizedSheetMap.entries()) {
          if (orig !== empresasSheetName && orig !== contactosSheetName && orig !== interaccionesSheetName && (norm.includes('relacion') || norm.includes('partner') || norm.includes('distrib'))) {
            relacionesSheetName = orig;
            break;
          }
        }

        // 5. Identify Documentos sheet
        for (const [norm, orig] of normalizedSheetMap.entries()) {
          if (norm.includes('document') || norm.includes('archivo') || norm.includes('adjunto')) {
            documentosSheetName = orig;
            break;
          }
        }

        // Parse Empresas
        const rawEmpresas: any[] = empresasSheetName
          ? XLSX.utils.sheet_to_json(wb.Sheets[empresasSheetName], { defval: '' })
          : [];

        const parsedEmpresas: ParsedEmpresaRow[] = [];
        for (const row of rawEmpresas) {
          if (typeof row !== 'object' || !row) continue;
          const normRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(row)) {
            normRow[normalizeKey(k)] = v;
          }

          const rawNombre = getRowField(normRow, ['nombre', 'empresa', 'proveedor', 'razonsocial', 'company', 'name', 'titular', 'nombreempresa', 'denominacion']);
          if (!rawNombre || String(rawNombre).trim() === '') continue;

          const id = safeString(getRowField(normRow, ['id', 'codigosrm', 'codigo', 'idsrm', 'idempresa', 'idproveedor']));
          const nombre = String(rawNombre).trim();
          const tipo = normalizeTipo(getRowField(normRow, ['tipo', 'tipoproveedor', 'categoria', 'category', 'type', 'tipodeempresa']));
          const estado = normalizeEstado(getRowField(normRow, ['estado', 'status', 'homologacion', 'situacion', 'estadoproveedor']));
          const nit = safeString(getRowField(normRow, ['nit', 'cif', 'nif', 'vat', 'taxid', 'cifnif', 'nifcif', 'identificacion', 'dni', 'ciff']));
          const direccion = safeString(getRowField(normRow, ['direccion', 'domicilio', 'address', 'calle', 'ubicacion', 'dir']));
          const cp = safeString(getRowField(normRow, ['cp', 'codigopostal', 'postalcode', 'zip', 'zipcode']));
          const ciudad = safeString(getRowField(normRow, ['ciudad', 'poblacion', 'municipio', 'city', 'localidad']));
          const provincia = safeString(getRowField(normRow, ['provincia', 'state', 'region', 'comunidad', 'departamento']));
          const pais = safeString(getRowField(normRow, ['pais', 'country', 'nacion']), 'España');
          const telefono = safeString(getRowField(normRow, ['telefono', 'tel', 'phone', 'movil', 'celular', 'tlf', 'telefono1']));
          const email = safeString(getRowField(normRow, ['email', 'correo', 'correoelectronico', 'mail', 'email1']));
          const web = safeString(getRowField(normRow, ['web', 'paginaweb', 'sitio', 'website', 'url', 'sitioweb']));
          const grupo = safeString(getRowField(normRow, ['grupo', 'group', 'corporacion', 'holding', 'grupoempresarial']));
          const notas = safeString(getRowField(normRow, ['notas', 'observaciones', 'comentarios', 'notes', 'descripcion', 'nota']));

          // Tags
          const rawTags = getRowField(normRow, ['tags', 'etiquetas', 'sectores', 'palabrasclave', 'tagsetiquetas', 'tag']);
          const tags: string[] = rawTags
            ? String(rawTags).split(/[,;\n\r]/).map(t => t.trim()).filter(Boolean)
            : [];

          // Roles adicionales
          const rawRoles = getRowField(normRow, ['rolesadicionales', 'estambien', 'otrosroles', 'esotrotipo', 'roles']);
          const esTambien: EmpresaTipo[] = rawRoles
            ? String(rawRoles).split(/[,;]/).map(r => normalizeTipo(r.trim())).filter(r => r !== tipo)
            : [];

          // UNSPSC
          const rawUnspsc = safeString(getRowField(normRow, ['unspsc', 'codigosunspsc', 'rubros', 'actividades', 'catalogo', 'codigounspsc']));
          const unspscCodes = extractUnspscCodes(rawUnspsc);

          // Evaluation scores
          const plazos = Number(getRowField(normRow, ['evaluacionplazos', 'plazos', 'otif'])) || 0;
          const calidad = Number(getRowField(normRow, ['evaluacioncalidad', 'calidad', 'defectos'])) || 0;
          const flexibilidad = Number(getRowField(normRow, ['evaluacionflexibilidad', 'flexibilidad'])) || 0;
          const comentariosEval = safeString(getRowField(normRow, ['evaluacioncomentarios', 'comentariosevaluacion', 'evaluacioncomentario']));

          const evaluacion = (plazos > 0 || calidad > 0 || flexibilidad > 0 || comentariosEval)
            ? {
                plazos: plazos > 0 ? Math.min(5, Math.max(1, plazos)) : 3,
                calidad: calidad > 0 ? Math.min(5, Math.max(1, calidad)) : 3,
                flexibilidad: flexibilidad > 0 ? Math.min(5, Math.max(1, flexibilidad)) : 3,
                comentarios: comentariosEval,
              }
            : undefined;

          const rawFecha = getRowField(normRow, ['fechacreacion', 'fechaalta', 'fecha', 'creadoel']);
          const fecha_creacion = rawFecha ? parseExcelDate(rawFecha) : new Date().toISOString().slice(0, 10);

          // Precise Geographic Coordinates (supports Spanish comma decimals and English dots)
          const rawLat = getRowField(normRow, ['latitud', 'lat', 'latitude', '_lat']);
          const rawLon = getRowField(normRow, ['longitud', 'lon', 'lng', 'longitude', '_lon']);
          const _lat = parseCoordinate(rawLat);
          const _lon = parseCoordinate(rawLon);

          const facturacion = safeString(getRowField(normRow, ['facturacion', 'facturacionanual', 'cifranegocio']));
          const empleados = safeString(getRowField(normRow, ['empleados', 'numeroempleados', 'plantilla']));
          const anoFundacion = safeString(getRowField(normRow, ['anofundacion', 'fundacion', 'constitucion']));
          const formaJuridica = safeString(getRowField(normRow, ['formajuridica', 'tipojuridico', 'sociedad']));
          const cnae = safeString(getRowField(normRow, ['cnae', 'actividadcnae', 'codigocnae']));
          const capitalSocial = safeString(getRowField(normRow, ['capitalsocial', 'capital']));
          const plazoPago = safeString(getRowField(normRow, ['plazopago', 'terminos', 'condicionespago']));
          const metodoPago = safeString(getRowField(normRow, ['metodopago', 'formapago']));
          const iban = safeString(getRowField(normRow, ['iban', 'cuentabancaria', 'banco']));

          // Additional Addresses / Sedes
          const rawSedes = safeString(getRowField(normRow, ['sedesadicionales', 'otrasdirecciones', 'almacenes', 'sedes', 'sucursales']));
          const otrasDirecciones = parseOtrasDirecciones(rawSedes);

          // Notes History
          const rawNotasHist = safeString(getRowField(normRow, ['notashistorial', 'historialnotas', 'bitacoranotas']));
          const notasHistorial = parseNotasHistorial(rawNotasHist);

          // D-U-N-S
          const duns = safeString(getRowField(normRow, ['duns', 'numeroduns', 'dunsnumber', 'codigoduns']));

          // VIES status
          const rawVies = safeString(getRowField(normRow, ['viesvalido', 'vies', 'validadovies', 'viesvalida']));
          const viesValido = rawVies 
            ? (rawVies.toLowerCase() === 'si' || rawVies.toLowerCase() === 'true' || rawVies.toLowerCase() === '1' || rawVies.toLowerCase() === 'valido') 
            : undefined;
          const viesFechaConsulta = safeString(getRowField(normRow, ['viesfechaconsulta', 'viesfecha']));
          const viesNombreOficial = safeString(getRowField(normRow, ['viesnombreoficial', 'viesnombre']));
          const viesDireccionOficial = safeString(getRowField(normRow, ['viesdireccionoficial', 'viesdireccion']));

          parsedEmpresas.push({
            ...(id ? { id } : {}),
            nombre,
            tipo,
            estado,
            nit,
            ...(duns ? { duns } : {}),
            direccion,
            cp,
            ciudad,
            provincia,
            pais,
            ...(_lat !== undefined && _lon !== undefined ? { _lat, _lon, _manual: true, _geoAddr: direccion || ciudad } : {}),
            telefono,
            email,
            web,
            grupo,
            ...(facturacion ? { facturacion } : {}),
            ...(empleados ? { empleados } : {}),
            ...(anoFundacion ? { anoFundacion } : {}),
            ...(formaJuridica ? { formaJuridica } : {}),
            ...(cnae ? { cnae } : {}),
            ...(capitalSocial ? { capitalSocial } : {}),
            ...(plazoPago ? { plazoPago } : {}),
            ...(metodoPago ? { metodoPago } : {}),
            ...(iban ? { iban } : {}),
            tags,
            esTambien,
            notas,
            ...(notasHistorial.length > 0 ? { notasHistorial } : {}),
            unspscCodes: unspscCodes.length > 0 ? unspscCodes : [],
            ...(evaluacion ? { evaluacion } : {}),
            ...(otrasDirecciones.length > 0 ? { otrasDirecciones } : {}),
            ...(viesValido !== undefined ? { viesValido } : {}),
            ...(viesFechaConsulta ? { viesFechaConsulta } : {}),
            ...(viesNombreOficial ? { viesNombreOficial } : {}),
            ...(viesDireccionOficial ? { viesDireccionOficial } : {}),
            fecha_creacion,
          });
        }

        // Parse Contactos
        const rawContactos: any[] = contactosSheetName
          ? XLSX.utils.sheet_to_json(wb.Sheets[contactosSheetName], { defval: '' })
          : [];

        const parsedContactos: ParsedContactoRow[] = [];
        for (const row of rawContactos) {
          if (typeof row !== 'object' || !row) continue;
          const normRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(row)) {
            normRow[normalizeKey(k)] = v;
          }

          const rawNombre = getRowField(normRow, ['nombre', 'contacto', 'nombrecontacto', 'name', 'persona', 'responsable', 'atencion', 'personadecontacto']);
          if (!rawNombre || String(rawNombre).trim() === '') continue;

          const id = safeString(getRowField(normRow, ['id', 'codigosrm', 'codigo', 'idsrm', 'idcontacto']));
          const empresaId = safeString(getRowField(normRow, ['idempresa', 'empresa_id', 'id_empresa', 'empresaid']));
          const rawExtraEmpIds = getRowField(normRow, ['idempresasasociadas', 'id_empresasasociadas', 'empresasasociadasids', 'empresasids']);
          const empresaIds = rawExtraEmpIds ? String(rawExtraEmpIds).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const reportaAId = safeString(getRowField(normRow, ['idreportaa', 'reportaa_id', 'id_reportaa', 'reportaaid', 'idjefe', 'idsupervisor']));
          const nombre = String(rawNombre).trim();
          const empresaNombre = safeString(getRowField(normRow, ['empresa', 'empresaprincipal', 'company', 'proveedor', 'empresas', 'nombreempresa']));
          const cargo = safeString(getRowField(normRow, ['cargo', 'puesto', 'posicion', 'role', 'title', 'funcion', 'ocupacion']));
          const reportaA = safeString(getRowField(normRow, ['reportaa', 'jefe', 'superior', 'manager', 'responsable', 'supervisadopor']));
          const telefono = safeString(getRowField(normRow, ['telefono', 'tel', 'phone', 'movil', 'celular', 'tlf', 'telefono1']));
          const rawOtrosTelefonos = safeString(getRowField(normRow, ['otrostelefonos', 'telefonosadicionales', 'telefono2', 'movil2', 'tel2', 'phone2']));
          const telefonosAdicionales = parseDatosAdicionales(rawOtrosTelefonos, 'Oficina');
          const email = safeString(getRowField(normRow, ['email', 'correo', 'correoelectronico', 'mail', 'email1']));
          const rawOtrosEmails = safeString(getRowField(normRow, ['otrosemails', 'emailsadicionales', 'email2', 'correo2', 'otroscorreo']));
          const emailsAdicionales = parseDatosAdicionales(rawOtrosEmails, 'Personal');
          const linkedin = safeString(getRowField(normRow, ['linkedin', 'redsocial', 'perfillinkedin']));
          const rawCumpleanos = getRowField(normRow, ['cumpleanos', 'cumple', 'fechanacimiento', 'nacimiento', 'birthday', 'bday']);
          const cumpleanos = rawCumpleanos ? parseExcelDate(rawCumpleanos) : '';
          
          const rawEstado = normalizeKey(String(getRowField(normRow, ['estado', 'status']) || ''));
          const estado: 'activo' | 'inactivo' = rawEstado.includes('inactiv') || rawEstado.includes('baja') ? 'inactivo' : 'activo';
          const motivoInactivo = safeString(getRowField(normRow, ['motivoinactivo', 'motivodebaja', 'razonbaja']));

          const rawIntereses = getRowField(normRow, ['intereses', 'hobbies', 'gustos', 'temasdeinteres']);
          const intereses = rawIntereses ? String(rawIntereses).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const rawRelacionesPersonales = safeString(getRowField(normRow, ['relacionespersonales', 'relacionesfamiliares', 'familia', 'entornopersonal', 'parejahijos']));
          const relacionesPersonales = parseRelacionesPersonales(rawRelacionesPersonales);

          const rawEmpAnteriores = getRowField(normRow, ['empresasanteriores', 'experiencia', 'anteriores', 'trayectoria']);
          const empresasAnteriores = rawEmpAnteriores ? String(rawEmpAnteriores).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const rawDondeSeConocio = getRowField(normRow, ['dondeseconocio', 'conocioen', 'origen', 'evento', 'feria']);
          const dondeSeConocio = rawDondeSeConocio ? String(rawDondeSeConocio).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const rawContTags = getRowField(normRow, ['tags', 'etiquetas', 'categorias', 'tag']);
          const tags = rawContTags ? String(rawContTags).split(/[,;\n\r]/).map(s => s.trim()).filter(Boolean) : [];

          const notas = safeString(getRowField(normRow, ['notas', 'observaciones', 'comentarios', 'notes']));
          const rawNotasHist = safeString(getRowField(normRow, ['notashistorial', 'historialnotas']));
          const notasHistorial = parseNotasHistorial(rawNotasHist);

          const rawFecha = getRowField(normRow, ['fechacreacion', 'fechaalta', 'creadoel']);
          const fecha_creacion = rawFecha ? parseExcelDate(rawFecha) : new Date().toISOString().slice(0, 10);

          parsedContactos.push({
            ...(id ? { id } : {}),
            ...(empresaId ? { empresaId } : {}),
            ...(empresaIds.length > 0 ? { empresaIds } : {}),
            ...(reportaAId ? { reportaAId } : {}),
            nombre,
            empresaNombre,
            cargo,
            reportaA,
            telefono,
            ...(telefonosAdicionales.length > 0 ? { telefonosAdicionales } : {}),
            email,
            ...(emailsAdicionales.length > 0 ? { emailsAdicionales } : {}),
            linkedin,
            ...(cumpleanos ? { cumpleanos } : {}),
            estado,
            motivoInactivo,
            intereses,
            ...(relacionesPersonales.length > 0 ? { relacionesPersonales } : {}),
            empresasAnteriores,
            dondeSeConocio,
            tags,
            notas,
            ...(notasHistorial.length > 0 ? { notasHistorial } : {}),
            fecha_creacion,
          });
        }

        // Parse dedicated Proximas_Acciones sheet (if present) so each step is read 1-to-1 from its own row
        const stepsByInterId = new Map<string, { orden: number; paso: PasoInteraccion }[]>();
        const stepsByAsuntoAndFecha = new Map<string, { orden: number; paso: PasoInteraccion }[]>();

        if (proximasAccionesSheetName) {
          const rawAcciones: any[] = XLSX.utils.sheet_to_json(wb.Sheets[proximasAccionesSheetName], { defval: '' });
          let autoOrder = 0;
          for (const row of rawAcciones) {
            if (typeof row !== 'object' || !row) continue;
            autoOrder++;
            const normRow: Record<string, any> = {};
            for (const [k, v] of Object.entries(row)) {
              normRow[normalizeKey(k)] = v;
            }

            const rawAccionText = getRowField(normRow, [
              'accion',
              'proximaaccion',
              'paso',
              'texto',
              'tarea',
              'compromiso',
              'descripcionaccion',
              'detalleaccion',
            ]);
            const cleanTexto = normalizeMultilineText(safeString(rawAccionText));
            if (!cleanTexto) continue;

            const pasoId = safeString(getRowField(normRow, ['idpaso', 'idaccion', 'id']));
            const interIdRef = safeString(
              getRowField(normRow, ['idinteraccion', 'interaccionid', 'codigoointeraccion', 'idreunion'])
            );
            const interAsuntoRef = safeString(
              getRowField(normRow, ['asuntointeraccion', 'asunto', 'interaccion', 'titulointeraccion'])
            );
            const rawInterFechaRef = getRowField(normRow, ['fechainteraccion', 'fechareunion']);
            const interFechaRef = parseOptionalExcelDate(rawInterFechaRef) || '';

            const ordenVal = Number(getRowField(normRow, ['orden', 'num', 'numero', 'posicion'])) || autoOrder;
            const rawEstadoPaso = normalizeKey(
              String(getRowField(normRow, ['estado', 'estadoaccion', 'completado', 'hecho', 'status']) || '')
            );
            const completado =
              rawEstadoPaso.includes('complet') ||
              rawEstadoPaso.includes('hecho') ||
              rawEstadoPaso.includes('finaliz') ||
              rawEstadoPaso === 'si' ||
              rawEstadoPaso === 'true' ||
              rawEstadoPaso === '1' ||
              rawEstadoPaso === 'done';

            const rawFechaPaso = getRowField(normRow, [
              'fechalimite',
              'fechalimiteaccion',
              'fechaaccion',
              'fechapaso',
              'fecha',
              'plazo',
              'vencimiento',
            ]);
            const fechaPaso =
              parseOptionalExcelDate(rawFechaPaso) ||
              interFechaRef ||
              new Date().toISOString().slice(0, 10);

            const pasoObj: PasoInteraccion = {
              ...(pasoId ? { id: pasoId } : {}),
              texto: cleanTexto,
              fecha: fechaPaso,
              completado,
            };

            if (interIdRef) {
              const key = interIdRef.toLowerCase();
              const arr = stepsByInterId.get(key) || [];
              arr.push({ orden: ordenVal, paso: pasoObj });
              stepsByInterId.set(key, arr);
            }
            if (interAsuntoRef) {
              const compKey = `${interAsuntoRef.toLowerCase()}:::${interFechaRef}`;
              const arr = stepsByAsuntoAndFecha.get(compKey) || [];
              arr.push({ orden: ordenVal, paso: pasoObj });
              stepsByAsuntoAndFecha.set(compKey, arr);

              const asuntoOnlyKey = `${interAsuntoRef.toLowerCase()}:::`;
              if (interFechaRef) {
                const arrFallback = stepsByAsuntoAndFecha.get(asuntoOnlyKey) || [];
                arrFallback.push({ orden: ordenVal, paso: pasoObj });
                stepsByAsuntoAndFecha.set(asuntoOnlyKey, arrFallback);
              }
            }
          }
        }

        // Parse Interacciones
        const rawInteracciones: any[] = interaccionesSheetName
          ? XLSX.utils.sheet_to_json(wb.Sheets[interaccionesSheetName], { defval: '' })
          : [];

        const parsedInteracciones: ParsedInteraccionRow[] = [];
        for (const row of rawInteracciones) {
          if (typeof row !== 'object' || !row) continue;
          const normRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(row)) {
            normRow[normalizeKey(k)] = v;
          }

          const rawAsunto = getRowField(normRow, ['asunto', 'titulo', 'subject', 'tema', 'motivo']);
          if (!rawAsunto || String(rawAsunto).trim() === '') continue;

          const id = safeString(getRowField(normRow, ['id', 'codigosrm', 'codigo', 'idsrm', 'idinteraccion']));
          const rawContIds = getRowField(normRow, ['idcontactos', 'id_contactos', 'contactosids', 'idcontacto', 'id_contacto']);
          const contactoIds = rawContIds ? String(rawContIds).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];
          const rawEmpIds = getRowField(normRow, ['idempresas', 'id_empresas', 'empresasids', 'idempresa', 'id_empresa']);
          const empresaIds = rawEmpIds ? String(rawEmpIds).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const asunto = String(rawAsunto).trim();
          const rawTipo = normalizeKey(String(getRowField(normRow, ['tipo', 'type', 'canal', 'mediodecontacto']) || ''));
          let tipo: InteraccionTipo = 'reunion';
          if (rawTipo.includes('video') || rawTipo.includes('videollamada') || rawTipo.includes('zoom') || rawTipo.includes('teams') || rawTipo.includes('meet')) tipo = 'videollamada';
          else if (rawTipo.includes('llamad') || rawTipo.includes('phone') || rawTipo.includes('tel')) tipo = 'llamada';
          else if (rawTipo.includes('email') || rawTipo.includes('correo')) tipo = 'email';
          else if (rawTipo.includes('visita')) tipo = 'visita';
          else if (rawTipo.includes('feria') || rawTipo.includes('evento')) tipo = 'feria';
          else if (rawTipo.includes('otro') || rawTipo.includes('other')) tipo = 'otro';

          const fecha = parseExcelDate(getRowField(normRow, ['fecha', 'fechainteraccion', 'fechareunion', 'date']));
          const rawFechaLim = getRowField(normRow, [
            'fechalimite',
            'fechalimiteresolucion',
            'fechalimitederesolucion',
            'limiteresolucion',
            'fechavencimiento',
            'plazolimite',
            'plazo',
            'deadline',
            'vencimiento',
            'limite',
          ]);
          const parsedExplicitFechaLimite = parseOptionalExcelDate(rawFechaLim);

          const rawEstado = normalizeKey(String(getRowField(normRow, ['estado', 'status']) || ''));
          const estado: InteraccionEstado = rawEstado.includes('complet') || rawEstado.includes('hecho') || rawEstado.includes('cerrad') ? 'completada' : 'pendiente';

          const rawConts = getRowField(normRow, ['contactos', 'contacto', 'participantes', 'asistentes', 'personas']);
          const contactosNombres = rawConts ? String(rawConts).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const rawEmps = getRowField(normRow, ['empresas', 'empresa', 'proveedores']);
          const empresasNombres = rawEmps ? String(rawEmps).split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];

          const descripcion = deduplicateRepeatedTextBlock(
            safeString(
              getRowField(normRow, [
                'descripcion',
                'minuta',
                'detalle',
                'detalles',
                'detalleminuta',
                'detalleominuta',
                'detalleominutadelainteraccion',
                'minutadelainteraccion',
                'resumen',
                'contenido',
                'notasinteraccion',
                'notas',
              ])
            )
          );
          const resolucion = deduplicateRepeatedTextBlock(
            safeString(
              getRowField(normRow, [
                'resolucion',
                'descripcionresolucion',
                'descripciondelaresolucion',
                'resolucionconclusionfinal',
                'resolucionyconclusion',
                'conclusionfinal',
                'conclusion',
                'resultado',
                'acuerdo',
                'acuerdos',
              ])
            )
          );
          const lugar = safeString(getRowField(normRow, ['lugar', 'ubicacion', 'sitio', 'direccion', 'location']));
          const archivo = safeString(getRowField(normRow, ['archivo', 'adjunto', 'file', 'documento']));

          // Prefer 1-to-1 rows from Proximas_Acciones sheet if available, else parse Pasos cell
          const pasosRaw = safeString(
            getRowField(normRow, [
              'pasos',
              'proximasacciones',
              'proximaaccion',
              'listadodeproximasacciones',
              'pasosintermedios',
              'plandepasos',
              'plandepasosycompromisos',
              'compromisos',
              'acciones',
              'tareas',
              'siguientespasos',
              'checklist',
              'subtareas',
            ])
          );

          const sheetStepMatches =
            (id ? stepsByInterId.get(id.toLowerCase()) : undefined) ||
            stepsByAsuntoAndFecha.get(`${asunto.toLowerCase()}:::${fecha}`) ||
            (!id ? stepsByAsuntoAndFecha.get(`${asunto.toLowerCase()}:::`) : undefined);

          const pasos: PasoInteraccion[] =
            sheetStepMatches && sheetStepMatches.length > 0
              ? normalizePasosArray(
                  [...sheetStepMatches]
                    .sort((a, b) => a.orden - b.orden)
                    .map((item) => item.paso),
                  fecha
                )
              : normalizePasosArray(parsePasosFromExcel(pasosRaw, fecha), fecha);

          // Ensure fechaLimite is preserved (or derived from steps on pending interactions if left empty)
          const fechaLimite =
            parsedExplicitFechaLimite ||
            (estado === 'pendiente' ? getMaxPasoDate(pasos) || undefined : undefined);

          const rawInterTags = getRowField(normRow, ['tags', 'etiquetas', 'categorias', 'tag']);
          const tags = rawInterTags ? String(rawInterTags).split(/[,;\n\r]/).map(s => s.trim()).filter(Boolean) : [];

          parsedInteracciones.push({
            ...(id ? { id } : {}),
            ...(contactoIds.length > 0 ? { contactoIds } : {}),
            ...(empresaIds.length > 0 ? { empresaIds } : {}),
            asunto,
            tipo,
            fecha,
            ...(fechaLimite ? { fechaLimite } : {}),
            ...(lugar ? { lugar } : {}),
            estado,
            contactosNombres,
            empresasNombres,
            descripcion,
            resolucion,
            ...(archivo ? { archivo } : {}),
            pasosRaw,
            pasos,
            tags,
          });
        }

        // Parse Relaciones
        const rawRelaciones: any[] = relacionesSheetName
          ? XLSX.utils.sheet_to_json(wb.Sheets[relacionesSheetName], { defval: '' })
          : [];

        const parsedRelaciones: ParsedRelacionRow[] = [];
        for (const row of rawRelaciones) {
          if (typeof row !== 'object' || !row) continue;
          const normRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(row)) {
            normRow[normalizeKey(k)] = v;
          }

          const id = safeString(getRowField(normRow, ['id', 'codigosrm', 'codigo', 'idsrm', 'idrelacion']));
          const fabricanteId = safeString(getRowField(normRow, ['idfabricante', 'id_fabricante', 'fabricanteid']));
          const distribuidorId = safeString(getRowField(normRow, ['iddistribuidor', 'id_distribuidor', 'distribuidorid']));
          const fabricanteNombre = safeString(getRowField(normRow, ['fabricante', 'manufacturer', 'empresa1', 'fabricanteprincipal']));
          const distribuidorNombre = safeString(getRowField(normRow, ['distribuidor', 'distributor', 'empresa2', 'distribuidorautorizado']));
          if (!fabricanteNombre && !fabricanteId) continue;
          if (!distribuidorNombre && !distribuidorId) continue;

          const rawPref = normalizeKey(String(getRowField(normRow, ['preferente', 'preferred', 'prioritario', 'espreferente']) || ''));
          const preferente = rawPref.includes('si') || rawPref.includes('yes') || rawPref.includes('true') || rawPref === '1' ? 'si' : 'no';
          const notas = safeString(getRowField(normRow, ['notas', 'observaciones', 'notes']));

          parsedRelaciones.push({
            ...(id ? { id } : {}),
            ...(fabricanteId ? { fabricanteId } : {}),
            ...(distribuidorId ? { distribuidorId } : {}),
            fabricanteNombre,
            distribuidorNombre,
            preferente,
            notas,
          });
        }

        // Parse Documentos (si existe hoja)
        const parsedDocumentos: ParsedDocumentoRow[] = [];
        if (documentosSheetName) {
          const rawDocs: any[] = XLSX.utils.sheet_to_json(wb.Sheets[documentosSheetName], { defval: '' });
          for (const row of rawDocs) {
            if (typeof row !== 'object' || !row) continue;
            const normRow: Record<string, any> = {};
            for (const [k, v] of Object.entries(row)) {
              normRow[normalizeKey(k)] = v;
            }

            const rawDocNombre = getRowField(normRow, ['nombre', 'nombredocumento', 'documento', 'titulo']);
            if (!rawDocNombre || String(rawDocNombre).trim() === '') continue;

            const id = safeString(getRowField(normRow, ['id', 'codigosrm', 'codigo', 'iddocumento']));
            const empresaId = safeString(getRowField(normRow, ['idempresa', 'id_empresa', 'empresaid']));
            const empresaNombre = safeString(getRowField(normRow, ['empresa', 'proveedor', 'nombreempresa']));
            const nombre = String(rawDocNombre).trim();
            const fecha = parseExcelDate(getRowField(normRow, ['fecha', 'date', 'fechasubida']));
            const rawFechaCad = getRowField(normRow, ['fechacaducidad', 'caducidad', 'vencimiento']);
            const fechaCaducidad = rawFechaCad ? parseExcelDate(rawFechaCad) : undefined;
            const url = safeString(getRowField(normRow, ['url', 'enlace', 'link', 'archivo']));

            parsedDocumentos.push({
              ...(id ? { id } : {}),
              ...(empresaId ? { empresaId } : {}),
              empresaNombre,
              nombre,
              fecha,
              fechaCaducidad,
              url,
            });
          }
        }

        resolve({
          empresas: parsedEmpresas,
          contactos: parsedContactos,
          interacciones: parsedInteracciones,
          relaciones: parsedRelaciones,
          ...(parsedDocumentos.length > 0 ? { documentos: parsedDocumentos } : {}),
          sheetNamesFound: sheetNames,
        });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
};
