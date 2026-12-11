/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type EmpresaTipo = 'fabricante' | 'distribuidor' | 'servicios' | 'otros';
export type EmpresaEstado = 'prospecto' | 'en_proceso' | 'homologado' | 'en_cuarentena' | 'no_apto' | 'inactivo' | 'validado';

export type UserRole = 'superadmin' | 'user';
export type UserStatus = 'pending' | 'approved' | 'rejected';

export interface AppUser {
  uid: string;
  email: string;
  displayName?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
  emailVerified?: boolean;
  verificationSentAt?: string;
  verificationCode?: string;
  verificationCodeExpiresAt?: string;
  demoSeeded?: boolean;
}

export interface EvaluacionDesempeno {
  plazos: number; // 1-5 OTIF (Cumplimiento de plazos)
  calidad: number; // 1-5 (Calidad del producto/servicio / Tasa de defectos)
  flexibilidad: number; // 1-5 (Flexibilidad y facturación)
  comentarios?: string;
  ultimaActualizacion?: string; // ISO String
}

export interface NotaItem {
  id: string;
  texto: string;
  fecha: string; // ISO String (ej. 2026-11-20T17:05:00.000Z)
  anulada?: boolean;
  fechaAnulacion?: string;
}

export interface DireccionSecundaria {
  id: string;
  nombre: string; // ej. "Almacén Central", "Fábrica Norte", "Oficina Comercial"
  direccion: string;
  cp?: string;
  ciudad: string;
  provincia?: string;
  pais?: string;
  telefono?: string;
  notas?: string;
}

export interface Empresa {
  id?: string;
  nombre: string;
  tipo: EmpresaTipo;
  estado: EmpresaEstado;
  nit: string;
  direccion: string;
  cp: string;
  ciudad: string;
  provincia: string;
  pais: string;
  telefono: string;
  email: string;
  web: string;
  notas: string;
  notasHistorial?: NotaItem[];
  tags: string[];
  esTambien?: EmpresaTipo[];
  fecha_creacion: string;
  _lat?: number;
  _lon?: number;
  _geoAddr?: string;
  _manual?: boolean;
  grupo?: string;
  evaluacion?: EvaluacionDesempeno;
  unspscCodes?: UnspscCode[];

  // --- Información corporativa y financiera ampliada ---
  facturacion?: string; // ej. "< 1 M€", "1 - 5 M€", "5 - 20 M€", "> 20 M€" o cifra exacta
  empleados?: string; // ej. "1-10", "11-50", "51-250", "> 250"
  anoFundacion?: string; // ej. "1998"
  formaJuridica?: string; // ej. "Sociedad Limitada (S.L.)", "S.A.", "Autónomo"
  cnae?: string; // ej. "2562 - Ingeniería mecánica por cuenta de terceros"
  capitalSocial?: string; // ej. "60.000 €"

  // --- Condiciones comerciales y pagos ---
  plazoPago?: string; // ej. "30 días", "60 días fecha factura", "Confirming 60d"
  metodoPago?: string; // ej. "Transferencia", "Confirming", "Pagaré"
  iban?: string; // Cuenta bancaria / IBAN

  // --- Sedes adicionales y almacenes ---
  otrasDirecciones?: DireccionSecundaria[];

  // --- Validación oficial VIES (Comisión Europea) ---
  viesValido?: boolean;
  viesFechaConsulta?: string;
  viesNombreOficial?: string;
  viesDireccionOficial?: string;

  // --- Número D-U-N-S ---
  duns?: string;
}

export interface UnspscCode {
  code: string;
  name: string;
  segment?: string;
}

export { 
  UNSPSC_CATALOG as UNSPSC_OPTIONS,
  UNSPSC_SEGMENTS,
  searchUnspscCatalog,
  getUnspscSegments,
  findUnspscCode
} from './data/unspscData';
export type { UnspscSegment } from './data/unspscData';

export type RelacionPersonalTipo =
  | 'pareja'
  | 'hijo_a'
  | 'padre_madre'
  | 'hermano_a'
  | 'familiar'
  | 'amigo'
  | 'otro';

export interface RelacionContacto {
  id: string;
  tipo: RelacionPersonalTipo;
  etiquetaPersonalizada?: string;
  nombre: string;
  contactoId?: string;
  fechaNacimiento?: string; // YYYY-MM-DD
  notas?: string;
}

export interface ContactoDatoAdicional {
  id: string;
  etiqueta: string;
  valor: string;
}

export interface Contacto {
  id?: string;
  nombre: string;
  empresaId: string;
  empresaIds?: string[]; // Multiple companies associated
  cargo: string;
  reportaA: string | null;
  telefono: string;
  telefonosAdicionales?: ContactoDatoAdicional[];
  email: string;
  emailsAdicionales?: ContactoDatoAdicional[];
  linkedin: string;
  cumpleanos?: string; // Formato YYYY-MM-DD
  foto?: string;
  empresasAnteriores?: string[];
  empresasAnterioresIds?: string[];
  empresaConocido?: string[];
  intereses?: string[];
  relacionesPersonales?: RelacionContacto[];
  notas: string;
  notasHistorial?: NotaItem[];
  tags?: string[];
  fecha_creacion: string;
  estado: 'activo' | 'inactivo';
  motivoInactivo?: string;
  empresaDestinoId?: string;
  empresaDestinoNombre?: string;
}

export type InteraccionTipo = 'reunion' | 'llamada' | 'email' | 'videollamada' | 'feria' | 'visita' | 'otro';
export type InteraccionEstado = 'pendiente' | 'completada';

export interface PasoInteraccion {
  id?: string;
  texto: string;
  fecha: string;
  completado?: boolean;
}

export interface Interaccion {
  id?: string;
  contactoId: string; // Primary contact ID (for legacy compatibility)
  contactoIds?: string[]; // Multiple participants
  empresaIds?: string[]; // Multiple companies involved
  tipo: InteraccionTipo;
  fecha: string; // YYYY-MM-DD
  fechaLimite?: string | null; // YYYY-MM-DD
  lugar?: string; // Ubicación/Lugar donde se produjo (para presenciales)
  asunto: string;
  descripcion: string;
  estado: InteraccionEstado;
  resolucion: string;
  archivo?: string | null;
  pasos?: PasoInteraccion[];
  tags?: string[];
}

export interface Relacion {
  id?: string;
  fabricanteId: string;
  distribuidorId: string;
  preferente: 'si' | 'no';
  notas: string;
}

export interface GrupoRelacion {
  id?: string;
  empresa1Id: string;
  empresa2Id: string;
}

export interface Documento {
  id?: string;
  empresaId: string;
  nombre: string;
  url: string; // base64 or file reference
  fecha: string;
  fechaCaducidad?: string | null; // YYYY-MM-DD
}
