/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { 
  X, Trash2, Phone, Mail, ExternalLink, AlertCircle, Plus, Tag,
  Briefcase, UserCheck, UserX, User, Building2, Camera, ArrowLeft,
  Share2, Cake, Heart, FileText
} from 'lucide-react';
import md5 from 'blueimp-md5';
import { Contacto, Empresa, Interaccion, NotaItem, RelacionContacto, RelacionPersonalTipo, ContactoDatoAdicional } from '../../types';

const TELEFONO_ETIQUETAS = ['Móvil', 'Oficina', 'Directo', 'Personal', 'Otro'];
const EMAIL_ETIQUETAS = ['Trabajo', 'Personal', 'Facturación', 'Otro'];

const sanitizeDatosAdicionales = (list: ContactoDatoAdicional[]): ContactoDatoAdicional[] =>
  list
    .filter((item) => item && String(item.valor || '').trim().length > 0)
    .map((item) => ({
      id: item.id || `dato_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      etiqueta: String(item.etiqueta || 'Otro').trim() || 'Otro',
      valor: String(item.valor).trim(),
    }));

const buildWhatsAppUrl = (phone: string, contactName: string): string => {
  const clean = phone.replace(/[^\d]/g, '');
  const finalPhone =
    clean.length === 9 && (clean.startsWith('6') || clean.startsWith('7') || clean.startsWith('9'))
      ? '34' + clean
      : clean;
  const hour = new Date().getHours();
  const saludo = hour < 12 ? 'Buenos\u00A0d\u00EDas' : 'Buenas\u00A0tardes';
  const firstName = (contactName || '').trim().split(/\s+/)[0];
  const text = `${saludo} ${firstName}, `;
  return `https://wa.me/${finalPhone}?text=${encodeURIComponent(text)}`;
};

const RELACION_TIPO_OPTIONS: { value: RelacionPersonalTipo; label: string; emoji: string }[] = [
  { value: 'pareja', label: 'Pareja', emoji: '💑' },
  { value: 'hijo_a', label: 'Hijo/a', emoji: '👶' },
  { value: 'padre_madre', label: 'Padre / Madre', emoji: '👨‍👩‍👧' },
  { value: 'hermano_a', label: 'Hermano/a', emoji: '🧑‍🤝‍🧑' },
  { value: 'familiar', label: 'Familiar', emoji: '🏠' },
  { value: 'amigo', label: 'Amigo/a', emoji: '🤝' },
  { value: 'otro', label: 'Otro', emoji: '✨' },
];

const computeAge = (isoDate?: string): number | null => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  if (isNaN(birth.getTime())) return null;
  const today = new Date();
  if (birth > today) return null;
  let age = today.getFullYear() - y;
  const mDiff = today.getMonth() - (m - 1);
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 ? age : null;
};
import { SearchSelect } from '../SearchSelect';
import { NotasManager, NotasDraftHandle } from '../NotasManager';
import { TagInput } from '../TagInput';
import { ShareContactModal } from './ShareContactModal';
import { AiAutofillBox, ExtractedContactoData } from '../AiAutofillBox';
import type { ActiveFichaGuard } from '../FichasModales';
import {
  getContactoPreviousCompanies,
  findEmpresaByName,
  normalizeCompanyName,
} from '../../utils/companyLinks';

export interface ContactoDetailModalProps {
  guardRef?: React.MutableRefObject<ActiveFichaGuard | null>;
  selectedContacto: Contacto | null;
  isCreating?: boolean;
  onClose: () => void;
  empresas: Empresa[];
  contactos: Contacto[];
  interacciones: Interaccion[];
  onUpdateContacto: (cont: Contacto) => Promise<void>;
  onCreateContacto?: (cont: Omit<Contacto, 'id'>) => Promise<string | undefined>;
  onDeleteContacto: (id: string) => Promise<void>;
  onUpdateInteraccion: (inter: Interaccion) => Promise<void>;
  onOpenEmpresa?: (id: string) => void;
  onOpenInteraccion?: (id: string) => void;
  onOpenContacto?: (id: string) => void;
  onGenerateContactoPDF?: (cont: Contacto) => void | Promise<void>;
  hasHistory?: boolean;
  askConfirmation: (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
}

export const ContactoDetailModal: React.FC<ContactoDetailModalProps> = ({
  guardRef,
  selectedContacto,
  isCreating = false,
  onClose,
  empresas,
  contactos,
  interacciones,
  onUpdateContacto,
  onCreateContacto,
  onDeleteContacto,
  onUpdateInteraccion,
  onOpenEmpresa,
  onOpenInteraccion,
  onOpenContacto,
  onGenerateContactoPDF,
  hasHistory = false,
  askConfirmation,
}) => {
  const [gravatarFailed, setGravatarFailed] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Local state for all fields (supports immediate creation & smooth editing)
  const [localNombre, setLocalNombre] = useState(selectedContacto?.nombre || '');
  const [localEmpresaId, setLocalEmpresaId] = useState(selectedContacto?.empresaId || '');
  const [localCargo, setLocalCargo] = useState(selectedContacto?.cargo || '');
  const [localReportaA, setLocalReportaA] = useState<string | null>(selectedContacto?.reportaA || null);
  const [localTelefono, setLocalTelefono] = useState(selectedContacto?.telefono || '');
  const [localTelefonosAdicionales, setLocalTelefonosAdicionales] = useState<ContactoDatoAdicional[]>(
    selectedContacto?.telefonosAdicionales || []
  );
  const [localEmail, setLocalEmail] = useState(selectedContacto?.email || '');
  const [localEmailsAdicionales, setLocalEmailsAdicionales] = useState<ContactoDatoAdicional[]>(
    selectedContacto?.emailsAdicionales || []
  );
  const [localLinkedin, setLocalLinkedin] = useState(selectedContacto?.linkedin || '');
  const [localCumpleanos, setLocalCumpleanos] = useState(selectedContacto?.cumpleanos || '');
  const [localFoto, setLocalFoto] = useState(selectedContacto?.foto || '');
  const [localNotas, setLocalNotas] = useState(selectedContacto?.notas || '');
  const [localNotasHistorial, setLocalNotasHistorial] = useState<NotaItem[]>(
    selectedContacto?.notasHistorial || []
  );
  const [localEstado, setLocalEstado] = useState<'activo' | 'inactivo'>(selectedContacto?.estado || 'activo');
  const [localMotivoInactivo, setLocalMotivoInactivo] = useState(selectedContacto?.motivoInactivo || '');
  const [localEmpresaDestinoId, setLocalEmpresaDestinoId] = useState(selectedContacto?.empresaDestinoId || '');
  const [localEmpresaDestinoNombre, setLocalEmpresaDestinoNombre] = useState(
    selectedContacto?.empresaDestinoNombre ||
      (selectedContacto?.empresaDestinoId
        ? empresas.find((e) => e.id === selectedContacto.empresaDestinoId)?.nombre || ''
        : '')
  );
  const [showDestinoSuggestions, setShowDestinoSuggestions] = useState(false);
  const [localEmpresaConocido, setLocalEmpresaConocido] = useState<string[]>(
    Array.isArray(selectedContacto?.empresaConocido)
      ? selectedContacto.empresaConocido
      : selectedContacto?.empresaConocido
      ? [selectedContacto.empresaConocido]
      : []
  );
  const [localEmpresasAnteriores, setLocalEmpresasAnteriores] = useState<string[]>(
    selectedContacto?.empresasAnteriores || []
  );
  const [localEmpresasAnterioresIds, setLocalEmpresasAnterioresIds] = useState<string[]>(
    selectedContacto?.empresasAnterioresIds || []
  );
  const [localIntereses, setLocalIntereses] = useState<string[]>(selectedContacto?.intereses || []);
  const [localRelacionesPersonales, setLocalRelacionesPersonales] = useState<RelacionContacto[]>(
    selectedContacto?.relacionesPersonales || []
  );
  const [newRelTipo, setNewRelTipo] = useState<RelacionPersonalTipo>('pareja');
  const [newRelEtiqueta, setNewRelEtiqueta] = useState('');
  const [newRelNombre, setNewRelNombre] = useState('');
  const [newRelContactoId, setNewRelContactoId] = useState('');
  const [showRelContactoSuggestions, setShowRelContactoSuggestions] = useState(false);
  const [newRelFecha, setNewRelFecha] = useState('');
  const [newRelNotas, setNewRelNotas] = useState('');
  const [localTags, setLocalTags] = useState<string[]>(selectedContacto?.tags || []);
  const [localEmpresaIds, setLocalEmpresaIds] = useState<string[]>(selectedContacto?.empresaIds || []);

  const [createError, setCreateError] = useState<string | null>(null);
  const [isSavingNew, setIsSavingNew] = useState(false);

  // Inline interaction creation
  const [showAddInterFormCont, setShowAddInterFormCont] = useState(false);
  const [newInterFormCont, setNewInterFormCont] = useState({
    asunto: '',
    tipo: 'reunion' as 'reunion' | 'llamada' | 'email' | 'feria',
    fecha: new Date().toISOString().slice(0, 10),
    descripcion: '',
    estado: 'pendiente' as 'pendiente' | 'completada',
  });

  // Contact tags suggestion inputs
  const [newEmpresaConocidoInput, setNewEmpresaConocidoInput] = useState('');
  const [showEmpresaConocidoSuggestions, setShowEmpresaConocidoSuggestions] = useState(false);

  const [newEmpresasAnterioresInput, setNewEmpresasAnterioresInput] = useState('');
  const [showEmpresasAnterioresSuggestions, setShowEmpresasAnterioresSuggestions] = useState(false);

  const [newInteresesInput, setNewInteresesInput] = useState('');
  const [showInteresesSuggestions, setShowInteresesSuggestions] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const notasDraftRef = useRef<NotasDraftHandle | null>(null);

  const empresaNombre = useMemo(() => {
    const empId = localEmpresaId || selectedContacto?.empresaId;
    return empresas.find(e => e.id === empId)?.nombre;
  }, [empresas, localEmpresaId, selectedContacto?.empresaId]);

  const allExistingContactoTags = useMemo(() => {
    const set = new Set<string>();
    contactos.forEach((c) => (c.tags || []).forEach((t) => t && set.add(t)));
    return Array.from(set);
  }, [contactos]);

  const handleAiExtractedContacto = (data: ExtractedContactoData): number => {
    let filledCount = 0;
    const updates: Partial<Contacto> = {};

    const applyIfEmpty = (
      current: string,
      incoming: string | undefined,
      setter: (v: string) => void,
      key: keyof Contacto
    ) => {
      const val = (incoming || '').trim();
      if (!current.trim() && val) {
        setter(val);
        (updates as any)[key] = val;
        filledCount++;
      }
    };

    applyIfEmpty(localNombre, data.nombre, setLocalNombre, 'nombre');
    applyIfEmpty(localCargo, data.cargo, setLocalCargo, 'cargo');
    applyIfEmpty(localTelefono, data.telefono, setLocalTelefono, 'telefono');
    applyIfEmpty(localEmail, data.email, setLocalEmail, 'email');
    applyIfEmpty(localLinkedin, data.linkedin, setLocalLinkedin, 'linkedin');
    applyIfEmpty(localNotas, data.notas, setLocalNotas, 'notas');

    if (!localEmpresaId && data.empresaNombre && data.empresaNombre.trim()) {
      const needle = data.empresaNombre.trim().toLowerCase();
      const matched = empresas.find(
        (e) =>
          e.nombre.toLowerCase() === needle ||
          e.nombre.toLowerCase().includes(needle) ||
          needle.includes(e.nombre.toLowerCase())
      );
      if (matched?.id) {
        setLocalEmpresaId(matched.id);
        updates.empresaId = matched.id;
        filledCount++;
      }
    }

    if (Array.isArray(data.suggestedTags) && data.suggestedTags.length > 0) {
      const existingLower = new Set(localTags.map((t) => t.toLowerCase()));
      const newTags = data.suggestedTags
        .map((t) => String(t).trim())
        .filter((t) => t && !existingLower.has(t.toLowerCase()));
      if (newTags.length > 0) {
        const merged = [...localTags, ...newTags];
        setLocalTags(merged);
        updates.tags = merged;
        filledCount++;
      }
    }

    if (!isCreating && selectedContacto && Object.keys(updates).length > 0) {
      onUpdateContacto({ ...selectedContacto, ...updates });
    }

    return filledCount;
  };

  // Sync local state when contact changes or when entering creation mode
  useEffect(() => {
    setGravatarFailed(false);
    setCreateError(null);
    setShowAddInterFormCont(false);
    setLocalNombre(selectedContacto?.nombre || '');
    setLocalEmpresaId(selectedContacto?.empresaId || '');
    setLocalCargo(selectedContacto?.cargo || '');
    setLocalReportaA(selectedContacto?.reportaA || null);
    setLocalTelefono(selectedContacto?.telefono || '');
    setLocalTelefonosAdicionales(selectedContacto?.telefonosAdicionales || []);
    setLocalEmail(selectedContacto?.email || '');
    setLocalEmailsAdicionales(selectedContacto?.emailsAdicionales || []);
    setLocalLinkedin(selectedContacto?.linkedin || '');
    setLocalCumpleanos(selectedContacto?.cumpleanos || '');
    setLocalFoto(selectedContacto?.foto || '');
    setLocalNotas(selectedContacto?.notas || '');
    setLocalNotasHistorial(selectedContacto?.notasHistorial || []);
    setLocalEstado(selectedContacto?.estado || 'activo');
    setLocalMotivoInactivo(selectedContacto?.motivoInactivo || '');
    setLocalEmpresaDestinoId(selectedContacto?.empresaDestinoId || '');
    setLocalEmpresaDestinoNombre(
      selectedContacto?.empresaDestinoNombre ||
        (selectedContacto?.empresaDestinoId
          ? empresas.find((e) => e.id === selectedContacto.empresaDestinoId)?.nombre || ''
          : '')
    );
    setShowDestinoSuggestions(false);
    setLocalEmpresaConocido(
      Array.isArray(selectedContacto?.empresaConocido)
        ? selectedContacto.empresaConocido
        : selectedContacto?.empresaConocido
        ? [selectedContacto.empresaConocido]
        : []
    );
    setLocalEmpresasAnteriores(selectedContacto?.empresasAnteriores || []);
    setLocalEmpresasAnterioresIds(selectedContacto?.empresasAnterioresIds || []);
    setLocalIntereses(selectedContacto?.intereses || []);
    setLocalRelacionesPersonales(selectedContacto?.relacionesPersonales || []);
    setNewRelTipo('pareja');
    setNewRelEtiqueta('');
    setNewRelNombre('');
    setNewRelContactoId('');
    setShowRelContactoSuggestions(false);
    setNewRelFecha('');
    setNewRelNotas('');
    setLocalTags(selectedContacto?.tags || []);
    setLocalEmpresaIds(selectedContacto?.empresaIds || []);
  }, [selectedContacto, isCreating]);

  // Duplicate contact detection in creation mode
  const duplicateContacto = useMemo(() => {
    if (!isCreating) return null;
    const rawName = (localNombre || '').trim().toLowerCase();
    const rawEmail = (localEmail || '').trim().toLowerCase();
    const rawTel = (localTelefono || '').replace(/\D/g, '');

    if (!rawName && !rawEmail && !rawTel) return null;

    const normalizePersonName = (str: string) => {
      return str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    };

    const normName = normalizePersonName(rawName);

    return contactos.find((c) => {
      if (selectedContacto?.id && c.id === selectedContacto.id) return false;
      // 1. Email exact match (primary & additional)
      if (rawEmail) {
        const allEmails = [c.email, ...(c.emailsAdicionales || []).map((e) => e.valor)].filter(Boolean);
        if (allEmails.some((e) => e.trim().toLowerCase() === rawEmail)) return true;
      }
      // 2. Phone match (at least 8 digits, primary & additional)
      if (rawTel && rawTel.length >= 8) {
        const allPhones = [c.telefono, ...(c.telefonosAdicionales || []).map((t) => t.valor)].filter(Boolean);
        const phoneMatched = allPhones.some((p) => {
          const existTel = p.replace(/\D/g, '');
          return existTel && (existTel === rawTel || existTel.endsWith(rawTel) || rawTel.endsWith(existTel));
        });
        if (phoneMatched) return true;
      }
      // 3. Name match in same company
      if (normName.length >= 3 && localEmpresaId) {
        const existNorm = normalizePersonName(c.nombre || '');
        if (existNorm === normName) {
          const inSameEmpresa = c.empresaId === localEmpresaId || (c.empresaIds && c.empresaIds.includes(localEmpresaId));
          if (inSameEmpresa) return true;
        }
      }
      return false;
    }) || null;
  }, [isCreating, localNombre, localEmail, localTelefono, localEmpresaId, contactos, selectedContacto?.id]);

  const gravatarUrl = useMemo(() => {
    const emailToUse = localEmail.trim() || selectedContacto?.email?.trim();
    if (!emailToUse) return null;
    const hash = md5(emailToUse.toLowerCase());
    return `https://www.gravatar.com/avatar/${hash}?s=150&d=404`;
  }, [localEmail, selectedContacto?.email]);

  const handleInlineSave = async (field: string, value: any) => {
    if (field === 'nombre') setLocalNombre(value);
    if (field === 'empresaId') setLocalEmpresaId(value);
    if (field === 'cargo') setLocalCargo(value);
    if (field === 'reportaA') setLocalReportaA(value);
    if (field === 'telefono') setLocalTelefono(value);
    if (field === 'telefonosAdicionales') setLocalTelefonosAdicionales(value);
    if (field === 'email') setLocalEmail(value);
    if (field === 'emailsAdicionales') setLocalEmailsAdicionales(value);
    if (field === 'linkedin') setLocalLinkedin(value);
    if (field === 'cumpleanos') setLocalCumpleanos(value);
    if (field === 'foto') setLocalFoto(value);
    if (field === 'notas') setLocalNotas(value);
    if (field === 'estado') setLocalEstado(value);
    if (field === 'motivoInactivo') setLocalMotivoInactivo(value);
    if (field === 'empresaDestinoId') setLocalEmpresaDestinoId(value);
    if (field === 'empresaDestinoNombre') setLocalEmpresaDestinoNombre(value);
    if (field === 'empresaConocido') setLocalEmpresaConocido(value);
    if (field === 'empresasAnteriores') setLocalEmpresasAnteriores(value);
    if (field === 'empresasAnterioresIds') setLocalEmpresasAnterioresIds(value);
    if (field === 'intereses') setLocalIntereses(value);
    if (field === 'relacionesPersonales') setLocalRelacionesPersonales(value);
    if (field === 'tags') setLocalTags(value);
    if (field === 'empresaIds') setLocalEmpresaIds(value);

    // If creating a new contact, we only update local state until Save button is clicked
    if (isCreating || !selectedContacto?.id) return;

    const updated = { ...selectedContacto, [field]: value };
    await onUpdateContacto(updated);
  };

  const handleAddRelacionPersonal = () => {
    const nombreTrim = newRelNombre.trim();
    if (!nombreTrim) return;
    const item: RelacionContacto = {
      id: `rel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tipo: newRelTipo,
      nombre: nombreTrim,
      ...(newRelContactoId ? { contactoId: newRelContactoId } : {}),
      ...(newRelTipo === 'otro' && newRelEtiqueta.trim()
        ? { etiquetaPersonalizada: newRelEtiqueta.trim() }
        : {}),
      ...(newRelFecha.trim() ? { fechaNacimiento: newRelFecha.trim() } : {}),
      ...(newRelNotas.trim() ? { notas: newRelNotas.trim() } : {}),
    };
    handleInlineSave('relacionesPersonales', [...localRelacionesPersonales, item]);
    setNewRelEtiqueta('');
    setNewRelNombre('');
    setNewRelContactoId('');
    setShowRelContactoSuggestions(false);
    setNewRelFecha('');
    setNewRelNotas('');
  };

  const handleAddTelefonoAdicional = () => {
    setLocalTelefonosAdicionales((prev) => [
      ...prev,
      {
        id: `tel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        etiqueta: 'Oficina',
        valor: '',
      },
    ]);
  };

  const handleChangeTelefonoAdicional = (id: string, patch: Partial<ContactoDatoAdicional>) => {
    const next = localTelefonosAdicionales.map((item) => (item.id === id ? { ...item, ...patch } : item));
    setLocalTelefonosAdicionales(next);
    setCreateError(null);
    if (patch.etiqueta !== undefined && !isCreating && selectedContacto?.id) {
      const sanitized = sanitizeDatosAdicionales(next);
      onUpdateContacto({ ...selectedContacto, telefonosAdicionales: sanitized });
    }
  };

  const handleBlurTelefonosAdicionales = () => {
    if (isCreating || !selectedContacto?.id) return;
    const sanitized = sanitizeDatosAdicionales(localTelefonosAdicionales);
    if (JSON.stringify(sanitized) !== JSON.stringify(selectedContacto.telefonosAdicionales || [])) {
      onUpdateContacto({ ...selectedContacto, telefonosAdicionales: sanitized });
    }
  };

  const handleRemoveTelefonoAdicional = (id: string) => {
    const filtered = localTelefonosAdicionales.filter((item) => item.id !== id);
    setLocalTelefonosAdicionales(filtered);
    if (!isCreating && selectedContacto?.id) {
      onUpdateContacto({ ...selectedContacto, telefonosAdicionales: sanitizeDatosAdicionales(filtered) });
    }
  };

  const handleAddEmailAdicional = () => {
    setLocalEmailsAdicionales((prev) => [
      ...prev,
      {
        id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        etiqueta: 'Personal',
        valor: '',
      },
    ]);
  };

  const handleChangeEmailAdicional = (id: string, patch: Partial<ContactoDatoAdicional>) => {
    const next = localEmailsAdicionales.map((item) => (item.id === id ? { ...item, ...patch } : item));
    setLocalEmailsAdicionales(next);
    setCreateError(null);
    if (patch.etiqueta !== undefined && !isCreating && selectedContacto?.id) {
      const sanitized = sanitizeDatosAdicionales(next);
      onUpdateContacto({ ...selectedContacto, emailsAdicionales: sanitized });
    }
  };

  const handleBlurEmailsAdicionales = () => {
    if (isCreating || !selectedContacto?.id) return;
    const sanitized = sanitizeDatosAdicionales(localEmailsAdicionales);
    if (JSON.stringify(sanitized) !== JSON.stringify(selectedContacto.emailsAdicionales || [])) {
      onUpdateContacto({ ...selectedContacto, emailsAdicionales: sanitized });
    }
  };

  const handleRemoveEmailAdicional = (id: string) => {
    const filtered = localEmailsAdicionales.filter((item) => item.id !== id);
    setLocalEmailsAdicionales(filtered);
    if (!isCreating && selectedContacto?.id) {
      onUpdateContacto({ ...selectedContacto, emailsAdicionales: sanitizeDatosAdicionales(filtered) });
    }
  };

  const handleNotasChange = async (historial: NotaItem[], serialized: string) => {
    setLocalNotas(serialized);
    setLocalNotasHistorial(historial);
    if (!isCreating && selectedContacto?.id) {
      await onUpdateContacto({
        ...selectedContacto,
        notas: serialized,
        notasHistorial: historial,
      });
    }
  };

  // Save a text field on blur (called when user leaves the input in edit mode)
  const handleBlurSave = useCallback((field: string, value: string) => {
    if (isCreating || !selectedContacto?.id) return;
    if ((selectedContacto as any)[field] !== value) {
      handleInlineSave(field, value);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContacto, isCreating]);

  const existingEmpresaConocidoTags = useMemo(() => {
    const tagsSet = new Set<string>();
    contactos.forEach((c) => {
      if (c.empresaConocido) {
        if (Array.isArray(c.empresaConocido)) {
          c.empresaConocido.forEach((tag) => {
            if (tag && tag.trim()) tagsSet.add(tag.trim());
          });
        } else if (typeof c.empresaConocido === 'string') {
          const trimmed = (c.empresaConocido as string).trim();
          if (trimmed) tagsSet.add(trimmed);
        }
      }
    });
    return Array.from(tagsSet).sort();
  }, [contactos]);

  const existingEmpresasAnterioresTags = useMemo(() => {
    const tagsSet = new Set<string>();
    contactos.forEach((c) => {
      if (c.empresasAnteriores && Array.isArray(c.empresasAnteriores)) {
        c.empresasAnteriores.forEach((tag) => {
          if (tag && tag.trim()) tagsSet.add(tag.trim());
        });
      }
    });
    return Array.from(tagsSet).sort();
  }, [contactos]);

  const existingInteresesTags = useMemo(() => {
    const tagsSet = new Set<string>();
    contactos.forEach((c) => {
      if (c.intereses && Array.isArray(c.intereses)) {
        c.intereses.forEach((tag) => {
          if (tag && tag.trim()) tagsSet.add(tag.trim());
        });
      }
    });
    return Array.from(tagsSet).sort();
  }, [contactos]);

  const previousCompanyEntries = useMemo(
    () =>
      getContactoPreviousCompanies(
        localEmpresasAnteriores,
        localEmpresasAnterioresIds,
        empresas
      ),
    [localEmpresasAnteriores, localEmpresasAnterioresIds, empresas]
  );

  const handleAddPreviousCompany = async (label: string, linkedEmpresa?: Empresa) => {
    const trimmed = label.trim();
    if (!trimmed && !linkedEmpresa) return;

    const matched = linkedEmpresa || findEmpresaByName(trimmed, empresas);
    const displayLabel = matched?.nombre || trimmed;
    const normDisplay = normalizeCompanyName(displayLabel);

    const nextNames = localEmpresasAnteriores.some(
      (n) => normalizeCompanyName(n) === normDisplay
    )
      ? [...localEmpresasAnteriores]
      : [...localEmpresasAnteriores, displayLabel];

    const nextIds =
      matched?.id && !localEmpresasAnterioresIds.includes(matched.id)
        ? [...localEmpresasAnterioresIds, matched.id]
        : [...localEmpresasAnterioresIds];

    setLocalEmpresasAnteriores(nextNames);
    setLocalEmpresasAnterioresIds(nextIds);

    if (isCreating || !selectedContacto?.id) return;
    await onUpdateContacto({
      ...selectedContacto,
      empresasAnteriores: nextNames,
      empresasAnterioresIds: nextIds,
    });
  };

  const handleRemovePreviousCompany = async (label: string, empresaId?: string) => {
    const normLabel = normalizeCompanyName(label);
    const matched = empresaId ? empresas.find((e) => e.id === empresaId) : findEmpresaByName(label, empresas);
    const normMatched = matched ? normalizeCompanyName(matched.nombre) : '';

    const nextNames = localEmpresasAnteriores.filter((n) => {
      const normN = normalizeCompanyName(n);
      return normN !== normLabel && (!normMatched || normN !== normMatched);
    });
    const targetId = empresaId || matched?.id;
    const nextIds = targetId
      ? localEmpresasAnterioresIds.filter((id) => id !== targetId)
      : [...localEmpresasAnterioresIds];

    setLocalEmpresasAnteriores(nextNames);
    setLocalEmpresasAnterioresIds(nextIds);

    if (isCreating || !selectedContacto?.id) return;
    await onUpdateContacto({
      ...selectedContacto,
      empresasAnteriores: nextNames,
      empresasAnterioresIds: nextIds,
    });
  };

  const handleAddTag = async (
    field: 'empresaConocido' | 'empresasAnteriores' | 'intereses' | 'tags',
    tag: string
  ) => {
    const trimmed = tag.trim();
    if (!trimmed) return;

    let currentTags: string[] = [];
    if (field === 'empresaConocido') currentTags = [...localEmpresaConocido];
    else if (field === 'empresasAnteriores') currentTags = [...localEmpresasAnteriores];
    else if (field === 'intereses') currentTags = [...localIntereses];
    else if (field === 'tags') currentTags = [...localTags];

    if (currentTags.map((t) => t.toLowerCase()).includes(trimmed.toLowerCase())) return;

    const updatedTags = [...currentTags, trimmed];
    await handleInlineSave(field, updatedTags);
  };

  const handleRemoveTag = async (
    field: 'empresaConocido' | 'empresasAnteriores' | 'intereses' | 'tags',
    tag: string
  ) => {
    let currentTags: string[] = [];
    if (field === 'empresaConocido') currentTags = [...localEmpresaConocido];
    else if (field === 'empresasAnteriores') currentTags = [...localEmpresasAnteriores];
    else if (field === 'intereses') currentTags = [...localIntereses];
    else if (field === 'tags') currentTags = [...localTags];

    const updatedTags = currentTags.filter((t) => t !== tag);
    await handleInlineSave(field, updatedTags);
  };

  const handleSaveNewContacto = async (notasOverride?: { historial: NotaItem[]; serialized: string } | null): Promise<boolean> => {
    if (!localNombre.trim()) {
      setCreateError('El nombre completo del contacto es obligatorio.');
      return false;
    }
    if (duplicateContacto) {
      setCreateError(`Ya existe un contacto con estos datos: "${duplicateContacto.nombre}".`);
      return false;
    }

    setCreateError(null);
    setIsSavingNew(true);
    try {
      const committedNotas = notasOverride || notasDraftRef.current?.commitDraft() || null;
      const finalNotas = committedNotas ? committedNotas.serialized : localNotas.trim();
      const finalNotasHistorial = committedNotas ? committedNotas.historial : localNotasHistorial;

      const newContactData: Omit<Contacto, 'id'> = {
        nombre: localNombre.trim(),
        empresaId: localEmpresaId,
        cargo: localCargo.trim(),
        reportaA: localReportaA || null,
        telefono: localTelefono.trim(),
        telefonosAdicionales: sanitizeDatosAdicionales(localTelefonosAdicionales),
        email: localEmail.trim(),
        emailsAdicionales: sanitizeDatosAdicionales(localEmailsAdicionales),
        linkedin: localLinkedin.trim(),
        cumpleanos: localCumpleanos.trim() || undefined,
        foto: localFoto.trim(),
        notas: finalNotas,
        notasHistorial: finalNotasHistorial,
        estado: localEstado,
        motivoInactivo: localEstado === 'inactivo' ? localMotivoInactivo.trim() : '',
        empresaDestinoId: localEstado === 'inactivo' ? localEmpresaDestinoId : '',
        empresaDestinoNombre: localEstado === 'inactivo' ? localEmpresaDestinoNombre.trim() : '',
        empresaConocido: localEmpresaConocido,
        empresasAnteriores: localEmpresasAnteriores,
        empresasAnterioresIds: localEmpresasAnterioresIds,
        intereses: localIntereses,
        relacionesPersonales: localRelacionesPersonales,
        tags: localTags,
        empresaIds: localEmpresaIds,
        fecha_creacion: new Date().toISOString(),
      };

      if (guardRef) guardRef.current = null;
      if (onCreateContacto) {
        await onCreateContacto(newContactData);
      }
      return true;
    } catch (err: any) {
      setCreateError(err.message || 'Error al guardar el contacto.');
      return false;
    } finally {
      setIsSavingNew(false);
    }
  };

  // Registrar protección contra pérdida de datos sin guardar
  useEffect(() => {
    if (!guardRef) return;
    if (!selectedContacto && !isCreating) {
      guardRef.current = null;
      return;
    }

    const hasUnsavedChanges = (): boolean => {
      if (notasDraftRef.current?.hasDraft()) return true;

      if (isCreating) {
        const initEmpId = selectedContacto?.empresaId || '';
        return Boolean(
          localNombre.trim() ||
          localCargo.trim() ||
          localTelefono.trim() ||
          localTelefonosAdicionales.some((t) => t.valor.trim()) ||
          localEmail.trim() ||
          localEmailsAdicionales.some((e) => e.valor.trim()) ||
          localLinkedin.trim() ||
          localCumpleanos.trim() ||
          localFoto.trim() ||
          localNotas.trim() ||
          localNotasHistorial.length > 0 ||
          localMotivoInactivo.trim() ||
          localEmpresaConocido.length > 0 ||
          localEmpresasAnteriores.length > 0 ||
          localIntereses.length > 0 ||
          localRelacionesPersonales.length > 0 ||
          Boolean(newRelNombre.trim()) ||
          localTags.length > 0 ||
          localEmpresaIds.length > 0 ||
          localReportaA ||
          localEstado !== 'activo' ||
          localEmpresaId !== initEmpId
        );
      }

      if (!selectedContacto) return false;

      const textFieldsChanged =
        localNombre !== (selectedContacto.nombre || '') ||
        localCargo !== (selectedContacto.cargo || '') ||
        localTelefono !== (selectedContacto.telefono || '') ||
        JSON.stringify(sanitizeDatosAdicionales(localTelefonosAdicionales)) !==
          JSON.stringify(selectedContacto.telefonosAdicionales || []) ||
        localEmail !== (selectedContacto.email || '') ||
        JSON.stringify(sanitizeDatosAdicionales(localEmailsAdicionales)) !==
          JSON.stringify(selectedContacto.emailsAdicionales || []) ||
        localLinkedin !== (selectedContacto.linkedin || '') ||
        localCumpleanos !== (selectedContacto.cumpleanos || '') ||
        localMotivoInactivo !== (selectedContacto.motivoInactivo || '');

      const inlineFormChanged = Boolean(
        (showAddInterFormCont && (newInterFormCont.asunto.trim() || newInterFormCont.descripcion.trim())) ||
        newRelNombre.trim()
      );

      return textFieldsChanged || inlineFormChanged;
    };

    const saveChanges = async (): Promise<boolean> => {
      if (isCreating) {
        return handleSaveNewContacto();
      }
      if (!selectedContacto?.id) return true;

      const committedNotas = notasDraftRef.current?.commitDraft();
      const updated: Contacto = {
        ...selectedContacto,
        nombre: localNombre,
        cargo: localCargo,
        telefono: localTelefono,
        telefonosAdicionales: sanitizeDatosAdicionales(localTelefonosAdicionales),
        email: localEmail,
        emailsAdicionales: sanitizeDatosAdicionales(localEmailsAdicionales),
        linkedin: localLinkedin,
        cumpleanos: localCumpleanos.trim() || undefined,
        motivoInactivo: localMotivoInactivo,
        ...(committedNotas
          ? { notas: committedNotas.serialized, notasHistorial: committedNotas.historial }
          : {}),
      };

      await onUpdateContacto(updated);
      return true;
    };

    guardRef.current = {
      hasUnsavedChanges,
      saveChanges,
      entityLabel: isCreating ? 'el nuevo contacto' : `el contacto "${localNombre || selectedContacto?.nombre || ''}"`,
    };

    return () => {
      if (guardRef) guardRef.current = null;
    };
  });

  const reverseRelacionesPersonales = useMemo(() => {
    if (isCreating || !selectedContacto?.id) return [];
    const directLinkedIds = new Set(
      localRelacionesPersonales.map((r) => r.contactoId).filter(Boolean) as string[]
    );
    const results: { contacto: Contacto; label: string; emoji: string }[] = [];
    for (const c of contactos) {
      if (!c.id || c.id === selectedContacto.id || directLinkedIds.has(c.id)) continue;
      const match = (c.relacionesPersonales || []).find((r) => r.contactoId === selectedContacto.id);
      if (match) {
        const meta = RELACION_TIPO_OPTIONS.find((o) => o.value === match.tipo) || RELACION_TIPO_OPTIONS[6];
        const label =
          match.tipo === 'otro' && match.etiquetaPersonalizada
            ? match.etiquetaPersonalizada
            : meta.label;
        results.push({ contacto: c, label, emoji: meta.emoji });
      }
    }
    return results;
  }, [isCreating, selectedContacto?.id, contactos, localRelacionesPersonales]);

  if (!selectedContacto && !isCreating) return null;

  const contactInteractions = !isCreating && selectedContacto?.id ? interacciones.filter((i) => {
    const ids = i.contactoIds?.length ? i.contactoIds : (i.contactoId ? [i.contactoId] : []);
    return ids.includes(selectedContacto.id!);
  }) : [];

  return (
    <div
      className="fixed inset-0 md:left-16 bg-slate-900/35 backdrop-blur-[2px] z-[60] flex overflow-hidden transition-opacity duration-300"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full bg-white shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-transform duration-300"
      >
        {/* Header */}
        <div className="px-5 py-3 bg-indigo-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            {/* Clickable Avatar thumbnail with photo upload */}
            <div className="relative group/avatar shrink-0">
              <label
                className="block cursor-pointer relative"
                title="Pulsar para subir o cambiar foto de perfil"
              >
                {localFoto ? (
                  <img
                    src={localFoto}
                    alt={localNombre || 'Contacto'}
                    className="w-12 h-12 rounded-full object-cover shadow-md border-2 border-white/30 group-hover/avatar:brightness-75 transition-all"
                    referrerPolicy="no-referrer"
                  />
                ) : !gravatarFailed && gravatarUrl ? (
                  <img
                    src={gravatarUrl}
                    alt={localNombre || 'Contacto'}
                    className="w-12 h-12 rounded-full object-cover shadow-md border-2 border-white/30 group-hover/avatar:brightness-75 transition-all"
                    referrerPolicy="no-referrer"
                    onError={() => setGravatarFailed(true)}
                  />
                ) : (
                  <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center text-lg font-bold shadow-inner border border-white/20 uppercase group-hover/avatar:bg-white/20 transition-all">
                    {localNombre ? localNombre.slice(0, 2) : <Camera className="w-5 h-5 text-indigo-300" />}
                  </div>
                )}
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                  <Camera className="w-4 h-4 text-white" />
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        if (typeof reader.result === 'string') {
                          setLocalFoto(reader.result);
                          if (!isCreating) handleInlineSave('foto', reader.result);
                        }
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                />
              </label>
              {localFoto && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLocalFoto('');
                    if (!isCreating) handleInlineSave('foto', '');
                  }}
                  className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px] hover:bg-rose-700 cursor-pointer shadow-xs"
                  title="Eliminar foto"
                >
                  ✕
                </button>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-50">
                  {isCreating ? (localNombre.trim() || 'Nuevo Contacto') : (localNombre || selectedContacto?.nombre)}
                </h2>
                {isCreating ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                    ✨ Nuevo
                  </span>
                ) : localEstado === 'inactivo' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-400/20 text-amber-200 border border-amber-300/30">
                    <UserX className="w-3.5 h-3.5" />
                    Inactivo {localMotivoInactivo ? `• ${localMotivoInactivo}` : ''}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                    <UserCheck className="w-3 h-3" /> Activo
                  </span>
                )}
              </div>
              <p className="text-xs text-indigo-200 font-medium mt-0.5 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 opacity-80" />
                {localCargo || (isCreating ? 'Rellena los datos del perfil' : 'Sin cargo definido')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasHistory && (
              <button
                type="button"
                onClick={onClose}
                title="Volver a la ficha anterior"
                className="px-2.5 py-1 text-indigo-100 hover:text-white rounded-lg hover:bg-indigo-850 bg-indigo-900/60 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold border border-indigo-700/50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver</span>
              </button>
            )}
            <button
              onClick={onClose}
              title={hasHistory ? "Volver a la ficha anterior" : "Cerrar"}
              className="p-1.5 text-indigo-200 hover:text-white rounded-lg hover:bg-indigo-850 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
          {/* Action Toolbar for existing contacts */}
          {!isCreating && selectedContacto?.id && (
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <span className="text-[11px] text-slate-400">
                Pulsa sobre la miniatura para actualizar foto · Guardado automático
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {onGenerateContactoPDF && (
                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={async () => {
                      setIsExportingPdf(true);
                      try {
                        await onGenerateContactoPDF({
                          ...selectedContacto,
                          nombre: localNombre || selectedContacto.nombre,
                          empresaId: localEmpresaId,
                          cargo: localCargo,
                        });
                      } finally {
                        setIsExportingPdf(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-all cursor-pointer disabled:opacity-60"
                    title="Exportar ficha completa del contacto en PDF"
                  >
                    <FileText className="w-3.5 h-3.5" /> {isExportingPdf ? 'Generando PDF...' : 'Exportar PDF'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowShareModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-800 transition-all cursor-pointer"
                  title="Compartir información básica del contacto"
                >
                  <Share2 className="w-3.5 h-3.5" /> Compartir
                </button>
                <button
                  onClick={() => {
                    askConfirmation(
                      "¿Eliminar Contacto?",
                      `¿Estás seguro de que deseas eliminar permanentemente al contacto "${localNombre || selectedContacto.nombre}"? Esta acción no se puede deshacer.`,
                      () => {
                        if (guardRef) guardRef.current = null;
                        onDeleteContacto(selectedContacto.id!);
                        onClose();
                      }
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-50 text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Eliminar
                </button>
              </div>
            </div>
          )}

          {/* Duplicate Contact Alert */}
          {duplicateContacto && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl text-xs text-amber-900 flex items-start gap-3 shadow-2xs">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold text-amber-950 text-sm">⚠️ Posible contacto duplicado detectado</p>
                <p className="mt-1 text-amber-800 leading-relaxed">
                  Ya existe un contacto registrado como <strong>"{duplicateContacto.nombre}"</strong>
                  {duplicateContacto.cargo ? ` (${duplicateContacto.cargo})` : ''}
                  {duplicateContacto.email ? ` • ${duplicateContacto.email}` : ''}
                  {duplicateContacto.telefono ? ` • Tel: ${duplicateContacto.telefono}` : ''}
                  {duplicateContacto.empresaId ? ` en "${empresas.find(e => e.id === duplicateContacto.empresaId)?.nombre || ''}"` : ''}.
                </p>
                {onOpenContacto && duplicateContacto.id && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenContacto(duplicateContacto.id!);
                    }}
                    className="mt-2.5 inline-flex items-center gap-1.5 font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                  >
                    Abrir ficha del contacto existente →
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Creation Error Banner */}
          {createError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{createError}</span>
            </div>
          )}

          {/* AI Autofill Box */}
          <AiAutofillBox
            entityType="contacto"
            existingTags={allExistingContactoTags}
            onExtracted={handleAiExtractedContacto}
          />

          {/* Nombre y Empresa Principal (Bloque Superior Destacado) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-indigo-50/40 border border-indigo-100 rounded-xl">
            <div>
              <label className="block text-xs font-bold text-indigo-950 uppercase flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-indigo-600" />
                  Nombre Completo *
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {isCreating ? 'Obligatorio' : 'Guardado auto'}
                </span>
              </label>
              <input
                type="text"
                required
                value={localNombre}
                onChange={(e) => {
                  setLocalNombre(e.target.value);
                  setCreateError(null);
                  if (!isCreating) handleInlineSave('nombre', e.target.value);
                }}
                onBlur={() => !isCreating && handleBlurSave('nombre', localNombre)}
                placeholder="Ej. Juan Pérez García"
                className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-sm font-bold text-slate-800 focus:border-indigo-500 outline-none transition-all shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 uppercase flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  Empresa Principal
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {localEmpresaId ? 'Asignada' : 'Opcional'}
                </span>
              </label>
              <SearchSelect
                placeholder="Escribe para buscar empresa..."
                value={localEmpresaId || ''}
                onChange={(val) => {
                  setLocalEmpresaId(val);
                  setCreateError(null);
                  if (!isCreating) handleInlineSave('empresaId', val);
                }}
                options={empresas.map((e) => ({ value: e.id!, label: e.nombre, sublabel: e.tipo }))}
              />
            </div>
          </div>

          {/* Estado del Contacto & Motivo de Inactividad (Compacto en una fila) */}
          <div className={`px-3 py-2 rounded-xl border transition-all duration-200 flex flex-wrap items-center gap-3 ${
            localEstado === 'inactivo' 
              ? 'bg-amber-50/50 border-amber-200' 
              : 'bg-slate-50/70 border-slate-200'
          }`}>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                {localEstado === 'inactivo' ? (
                  <UserX className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>Estado</span>
              </span>
              <div className="flex items-center gap-0.5 bg-white p-0.5 rounded-lg border border-slate-200 shadow-2xs">
                <button
                  type="button"
                  onClick={() => handleInlineSave('estado', 'activo')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    localEstado !== 'inactivo'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${localEstado !== 'inactivo' ? 'bg-white' : 'bg-slate-300'}`}></span>
                  Activo
                </button>
                <button
                  type="button"
                  onClick={() => handleInlineSave('estado', 'inactivo')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    localEstado === 'inactivo'
                      ? 'bg-slate-800 text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${localEstado === 'inactivo' ? 'bg-amber-400' : 'bg-slate-300'}`}></span>
                  Inactivo
                </button>
              </div>
            </div>

            {localEstado === 'inactivo' && (
              <div className="flex-1 min-w-[260px] flex flex-wrap items-center gap-1.5 pl-0 sm:pl-3 sm:border-l border-amber-200/80">
                <span className="text-[10px] font-bold text-amber-800 uppercase shrink-0">Motivo:</span>
                <div className="flex flex-wrap items-center gap-1">
                  {['Jubilación', 'Cambio de empresa', 'Despido', 'Baja voluntaria', 'Fin contrato'].map((motivo) => {
                    const isSelected = (localMotivoInactivo || '').toLowerCase().trim() === motivo.toLowerCase().trim();
                    return (
                      <button
                        key={motivo}
                        type="button"
                        onClick={() => {
                          setLocalMotivoInactivo(motivo);
                          handleInlineSave('motivoInactivo', motivo);
                        }}
                        className={`px-2 py-0.5 text-[10px] rounded-full border transition-all cursor-pointer font-semibold ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                        }`}
                      >
                        {motivo}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 flex-1 min-w-[160px]">
                  <input
                    type="text"
                    value={localMotivoInactivo}
                    onChange={(e) => setLocalMotivoInactivo(e.target.value)}
                    onBlur={() => handleBlurSave('motivoInactivo', localMotivoInactivo)}
                    placeholder="Motivo personalizado..."
                    className="w-full bg-white border border-slate-200 rounded-lg py-1 px-2 text-xs text-slate-800 focus:border-indigo-500 outline-none transition-all placeholder:text-slate-400 font-medium"
                  />
                  {localMotivoInactivo && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocalMotivoInactivo('');
                        handleInlineSave('motivoInactivo', '');
                      }}
                      title="Borrar motivo"
                      className="text-xs text-slate-400 hover:text-rose-600 px-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            )}

            {localEstado === 'inactivo' && (localMotivoInactivo || '').toLowerCase().includes('cambio de empresa') && (
              <div className="w-full pt-2 mt-1 border-t border-amber-200/70 flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold text-amber-900 uppercase shrink-0 flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-amber-700" /> Nueva empresa (destino):
                </span>
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <input
                    type="text"
                    value={localEmpresaDestinoNombre}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLocalEmpresaDestinoNombre(val);
                      if (localEmpresaDestinoId) setLocalEmpresaDestinoId('');
                      setShowDestinoSuggestions(true);
                    }}
                    onFocus={() => setShowDestinoSuggestions(true)}
                    onBlur={() => {
                      setTimeout(() => setShowDestinoSuggestions(false), 150);
                      const trimmed = localEmpresaDestinoNombre.trim();
                      const matched = trimmed ? findEmpresaByName(trimmed, empresas.filter((e) => e.id !== localEmpresaId)) : undefined;
                      const nextId = matched?.id || localEmpresaDestinoId || '';
                      const nextName = matched?.nombre || trimmed;
                      if (nextId !== localEmpresaDestinoId) setLocalEmpresaDestinoId(nextId);
                      if (nextName !== localEmpresaDestinoNombre) setLocalEmpresaDestinoNombre(nextName);
                      if (!isCreating && selectedContacto?.id) {
                        onUpdateContacto({
                          ...selectedContacto,
                          empresaDestinoId: nextId,
                          empresaDestinoNombre: nextName,
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    placeholder="Buscar proveedor del SRM o escribir empresa libre..."
                    className={`w-full bg-white border rounded-lg py-1.5 px-2.5 text-xs focus:border-indigo-500 outline-none ${
                      localEmpresaDestinoId
                        ? 'border-indigo-300 text-indigo-900 font-semibold'
                        : 'border-slate-200 text-slate-800'
                    }`}
                  />
                  {showDestinoSuggestions && (() => {
                    const q = normalizeCompanyName(localEmpresaDestinoNombre);
                    const matches = empresas
                      .filter((e) => {
                        if (!e.id || e.id === localEmpresaId) return false;
                        if (!q) return true;
                        return (
                          normalizeCompanyName(e.nombre).includes(q) ||
                          normalizeCompanyName(e.ciudad || '').includes(q) ||
                          normalizeCompanyName(e.nit || '').includes(q)
                        );
                      })
                      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                      .slice(0, 7);

                    if (matches.length === 0) return null;

                    return (
                      <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 max-h-48 overflow-y-auto">
                        <div className="text-[10px] font-bold text-indigo-600 px-2 py-1 uppercase flex items-center gap-1">
                          <Building2 className="w-3 h-3" /> Proveedores en el SRM:
                        </div>
                        {matches.map((emp) => (
                          <div
                            key={emp.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setLocalEmpresaDestinoId(emp.id!);
                              setLocalEmpresaDestinoNombre(emp.nombre);
                              setShowDestinoSuggestions(false);
                              if (!isCreating && selectedContacto?.id) {
                                onUpdateContacto({
                                  ...selectedContacto,
                                  empresaDestinoId: emp.id!,
                                  empresaDestinoNombre: emp.nombre,
                                });
                              }
                            }}
                            className="px-2 py-1.5 text-xs text-slate-800 hover:bg-indigo-50 rounded-lg cursor-pointer flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{emp.nombre}</div>
                              {emp.ciudad && (
                                <div className="text-[10px] text-slate-400 truncate">{emp.ciudad}</div>
                              )}
                            </div>
                            <span className="text-[10px] text-indigo-600 font-semibold shrink-0">
                              + Vincular
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                {(localEmpresaDestinoId || localEmpresaDestinoNombre.trim()) && (
                  <div className="flex items-center gap-1.5">
                    {localEmpresaDestinoId ? (
                      <button
                        type="button"
                        onClick={() => onOpenEmpresa?.(localEmpresaDestinoId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" /> Abrir ficha
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold text-amber-800 bg-amber-100/80 border border-amber-200 px-2 py-0.5 rounded-md">
                        Empresa externa
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLocalEmpresaDestinoId('');
                        setLocalEmpresaDestinoNombre('');
                        if (!isCreating && selectedContacto?.id) {
                          onUpdateContacto({
                            ...selectedContacto,
                            empresaDestinoId: '',
                            empresaDestinoNombre: '',
                          });
                        }
                      }}
                      title="Quitar empresa destino"
                      className="text-xs text-slate-400 hover:text-rose-600 px-1.5 py-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Profile details grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Cargo / Puesto editable */}
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5 mb-0.5">
                <Briefcase className="w-3.5 h-3.5 text-indigo-500" />
                Cargo / Rol / Puesto de Trabajo
              </label>
              <input
                type="text"
                value={localCargo}
                onChange={(e) => setLocalCargo(e.target.value)}
                onBlur={() => handleBlurSave('cargo', localCargo)}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                placeholder="Ej. Director de Compras, Responsable Comercial..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-semibold text-slate-800"
              />
            </div>

            {/* Superior Jerárquico (Reporta A) */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-0.5">
                Superior Jerárquico (Reporta A)
              </label>
              <SearchSelect
                placeholder={localEmpresaId ? "Buscar superior..." : "Selecciona empresa"}
                value={localReportaA || ''}
                onChange={(val) => handleInlineSave('reportaA', val || null)}
                options={contactos
                  .filter(
                    (c) =>
                      (isCreating || c.id !== selectedContacto?.id) &&
                      (c.empresaId === localEmpresaId || c.empresaIds?.includes(localEmpresaId))
                  )
                  .map((c) => ({ value: c.id!, label: c.nombre, sublabel: c.cargo || 'Sin cargo' }))}
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-500 uppercase">Teléfono móvil</label>
                <button
                  type="button"
                  onClick={handleAddTelefonoAdicional}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
                >
                  + Añadir teléfono
                </button>
              </div>
              <div className="mt-0.5 flex gap-1">
                <input
                  type="text"
                  value={localTelefono}
                  onChange={(e) => {
                    setLocalTelefono(e.target.value);
                    setCreateError(null);
                  }}
                  onBlur={() => handleBlurSave('telefono', localTelefono)}
                  placeholder="Ej. +34 600 000 000"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                />
                {localTelefono && (
                  <div className="flex gap-1">
                    <a
                      href={`tel:${localTelefono}`}
                      className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center border border-indigo-100 transition-colors cursor-pointer"
                      title="Llamar directamente"
                    >
                      <Phone className="w-4 h-4 shrink-0" />
                    </a>
                    <a
                      href={buildWhatsAppUrl(localTelefono, localNombre)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-lg flex items-center justify-center border border-emerald-100 transition-colors cursor-pointer"
                      title="Enviar WhatsApp"
                    >
                      <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.513 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.665.988 3.3.15 5.36.15 5.51 0 9.995-4.485 9.999-10 .002-2.673-1.04-5.186-2.935-7.082C17.13 3.328 14.62 2.283 12 2.28 6.49 2.28 2.005 6.765 2.001 12.28c-.002 2.01.523 3.974 1.52 5.711l-.997 3.642 3.734-.98z" />
                      </svg>
                    </a>
                  </div>
                )}
              </div>

              {localTelefonosAdicionales.length > 0 && (
                <div className="mt-1.5 space-y-1.5">
                  {localTelefonosAdicionales.map((telItem) => (
                    <div key={telItem.id} className="flex items-center gap-1">
                      <select
                        value={TELEFONO_ETIQUETAS.includes(telItem.etiqueta) ? telItem.etiqueta : 'Otro'}
                        onChange={(e) => handleChangeTelefonoAdicional(telItem.id, { etiqueta: e.target.value })}
                        className="w-24 shrink-0 bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-1.5 text-xs font-semibold text-slate-600 focus:bg-white focus:border-indigo-500 outline-none"
                      >
                        {TELEFONO_ETIQUETAS.map((lbl) => (
                          <option key={lbl} value={lbl}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={telItem.valor}
                        onChange={(e) => handleChangeTelefonoAdicional(telItem.id, { valor: e.target.value })}
                        onBlur={handleBlurTelefonosAdicionales}
                        placeholder="Otro teléfono..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs focus:bg-white focus:border-indigo-500 outline-none font-medium"
                      />
                      {telItem.valor.trim() && (
                        <>
                          <a
                            href={`tel:${telItem.valor.trim()}`}
                            className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg border border-indigo-100 transition-colors shrink-0"
                            title={`Llamar (${telItem.etiqueta})`}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={buildWhatsAppUrl(telItem.valor, localNombre)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-lg border border-emerald-100 transition-colors shrink-0"
                            title={`WhatsApp (${telItem.etiqueta})`}
                          >
                            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.513 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.665.988 3.3.15 5.36.15 5.51 0 9.995-4.485 9.999-10 .002-2.673-1.04-5.186-2.935-7.082C17.13 3.328 14.62 2.283 12 2.28 6.49 2.28 2.005 6.765 2.001 12.28c-.002 2.01.523 3.974 1.52 5.711l-.997 3.642 3.734-.98z" />
                            </svg>
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveTelefonoAdicional(telItem.id)}
                        title="Eliminar teléfono"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-500 uppercase">Email personal/profesional</label>
                <button
                  type="button"
                  onClick={handleAddEmailAdicional}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
                >
                  + Añadir email
                </button>
              </div>
              <div className="mt-0.5 flex gap-1">
                <input
                  type="email"
                  value={localEmail}
                  onChange={(e) => {
                    setLocalEmail(e.target.value);
                    setCreateError(null);
                  }}
                  onBlur={() => handleBlurSave('email', localEmail)}
                  placeholder="ejemplo@empresa.com"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                />
                {localEmail && localEmail.trim() && (
                  <a
                    href={`mailto:${localEmail.trim()}`}
                    className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 hover:text-indigo-700 rounded-lg transition-colors flex items-center justify-center cursor-pointer h-[34px] w-[34px] shrink-0"
                    title="Enviar correo electrónico"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                )}
              </div>

              {localEmailsAdicionales.length > 0 && (
                <div className="mt-1.5 space-y-1.5">
                  {localEmailsAdicionales.map((mailItem) => (
                    <div key={mailItem.id} className="flex items-center gap-1">
                      <select
                        value={EMAIL_ETIQUETAS.includes(mailItem.etiqueta) ? mailItem.etiqueta : 'Otro'}
                        onChange={(e) => handleChangeEmailAdicional(mailItem.id, { etiqueta: e.target.value })}
                        className="w-24 shrink-0 bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-1.5 text-xs font-semibold text-slate-600 focus:bg-white focus:border-indigo-500 outline-none"
                      >
                        {EMAIL_ETIQUETAS.map((lbl) => (
                          <option key={lbl} value={lbl}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                      <input
                        type="email"
                        value={mailItem.valor}
                        onChange={(e) => handleChangeEmailAdicional(mailItem.id, { valor: e.target.value })}
                        onBlur={handleBlurEmailsAdicionales}
                        placeholder="Otro email..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs focus:bg-white focus:border-indigo-500 outline-none font-medium"
                      />
                      {mailItem.valor.trim() && (
                        <a
                          href={`mailto:${mailItem.valor.trim()}`}
                          className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg border border-indigo-100 transition-colors shrink-0"
                          title={`Enviar correo (${mailItem.etiqueta})`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveEmailAdicional(mailItem.id)}
                        title="Eliminar email"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase">Enlace LinkedIn (Perfil)</label>
              <div className="mt-0.5 flex gap-1">
                <input
                  type="text"
                  value={localLinkedin}
                  onChange={(e) => setLocalLinkedin(e.target.value)}
                  onBlur={() => handleBlurSave('linkedin', localLinkedin)}
                  placeholder="https://linkedin.com/in/usuario"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all"
                />
                {localLinkedin && (
                  <a
                    href={
                      localLinkedin.trim().startsWith('http://') || localLinkedin.trim().startsWith('https://')
                        ? localLinkedin.trim()
                        : `https://${localLinkedin.trim()}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center border border-indigo-100 transition-colors cursor-pointer"
                    title="Visitar perfil de LinkedIn en el navegador"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                )}
              </div>
            </div>

            {/* Cumpleaños */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5 mb-0.5">
                <Cake className="w-3.5 h-3.5 text-pink-500" />
                <span>Cumpleaños</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={localCumpleanos}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLocalCumpleanos(val);
                    if (!isCreating) handleInlineSave('cumpleanos', val || undefined);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium text-slate-700"
                />
                {localCumpleanos && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalCumpleanos('');
                      if (!isCreating) handleInlineSave('cumpleanos', undefined);
                    }}
                    title="Borrar fecha de cumpleaños"
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {localCumpleanos && /^\d{4}-\d{2}-\d{2}$/.test(localCumpleanos) && (() => {
                const [, mStr, dStr] = localCumpleanos.split('-');
                const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
                const mIdx = Number(mStr) - 1;
                const dayNum = Number(dStr);
                const now = new Date();
                const isToday = now.getMonth() === mIdx && now.getDate() === dayNum;
                if (mIdx < 0 || mIdx > 11 || isNaN(dayNum)) return null;
                return (
                  <p className={`text-[11px] mt-1 font-semibold ${isToday ? 'text-pink-600' : 'text-slate-400'}`}>
                    {isToday ? `🎉 ¡Hoy es su cumpleaños! (${dayNum} de ${monthNames[mIdx]})` : `🎂 ${dayNum} de ${monthNames[mIdx]}`}
                  </p>
                );
              })()}
            </div>

            <div className="md:col-span-2 border-t border-slate-100 pt-2.5 mt-1">
              <NotasManager
                notasRaw={localNotas}
                notasHistorial={localNotasHistorial}
                onChange={handleNotasChange}
                title="Notas y Acuerdos del Contacto"
                placeholder="Escribe comentarios, acuerdos o notas sobre este contacto..."
                isCreating={isCreating}
                draftRef={notasDraftRef}
              />
            </div>

            {/* Empresa donde trabajaba el usuario al conocer al contacto */}
            <div className="md:col-span-2 border-t border-slate-100 pt-2.5 mt-1">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center justify-between">
                <span>Empresa donde trabajabas cuando conociste a este contacto</span>
                <span className="text-[10px] text-slate-400 font-normal lowercase">(opcional)</span>
              </label>
              <p className="text-[11px] text-slate-500 mb-1.5">
                Asigna en qué empresa tuya trabajabas cuando iniciaste la relación profesional con este contacto.
              </p>

              <div className="flex flex-wrap gap-1.5 mb-2">
                {localEmpresaConocido.map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full text-xs font-medium border border-indigo-200"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag('empresaConocido', tag)}
                      className="text-indigo-400 hover:text-indigo-900 font-bold ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <div className="relative">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newEmpresaConocidoInput}
                    onChange={(e) => {
                      setNewEmpresaConocidoInput(e.target.value);
                      setShowEmpresaConocidoSuggestions(true);
                    }}
                    onFocus={() => setShowEmpresaConocidoSuggestions(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newEmpresaConocidoInput.trim()) {
                          handleAddTag('empresaConocido', newEmpresaConocidoInput.trim());
                          setNewEmpresaConocidoInput('');
                          setShowEmpresaConocidoSuggestions(false);
                        }
                      }
                    }}
                    placeholder="Ej. MiEmpresa Anterior, Consultora X, etc..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-xs focus:bg-white focus:border-indigo-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newEmpresaConocidoInput.trim()) {
                        handleAddTag('empresaConocido', newEmpresaConocidoInput.trim());
                        setNewEmpresaConocidoInput('');
                        setShowEmpresaConocidoSuggestions(false);
                      }
                    }}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-xs cursor-pointer border border-indigo-200 transition-colors shrink-0"
                  >
                    + Añadir
                  </button>
                </div>

                {showEmpresaConocidoSuggestions &&
                  newEmpresaConocidoInput.trim().length > 0 &&
                  existingEmpresaConocidoTags.filter(
                    (tag) =>
                      tag.toLowerCase().includes(newEmpresaConocidoInput.toLowerCase()) &&
                      !localEmpresaConocido.includes(tag)
                  ).length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-2 max-h-40 overflow-y-auto">
                      <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">Sugerencias:</div>
                      {existingEmpresaConocidoTags
                        .filter(
                          (tag) =>
                            tag.toLowerCase().includes(newEmpresaConocidoInput.toLowerCase()) &&
                            !localEmpresaConocido.includes(tag)
                        )
                        .map((tag) => (
                          <div
                            key={tag}
                            onClick={() => {
                              handleAddTag('empresaConocido', tag);
                              setNewEmpresaConocidoInput('');
                              setShowEmpresaConocidoSuggestions(false);
                            }}
                            className="px-2 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 rounded-lg cursor-pointer flex items-center justify-between"
                          >
                            <span>{tag}</span>
                            <span className="text-[10px] text-slate-400 font-medium">+ Añadir</span>
                          </div>
                        ))}
                    </div>
                  )}
              </div>
            </div>

            {/* Empresas anteriores */}
            <div className="md:col-span-2 border-t border-slate-100 pt-4 mt-2">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center justify-between">
                <span>Empresas anteriores del contacto</span>
                <span className="text-[10px] text-slate-400 font-normal lowercase">(vinculables con proveedores del SRM)</span>
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                Añade empresas o proveedores donde trabajó anteriormente. Si existen en el SRM, quedarán enlazados para navegar entre fichas.
              </p>

              <div className="flex flex-wrap gap-1.5 mb-2">
                {previousCompanyEntries.map((entry, idx) =>
                  entry.isLinked && entry.empresa?.id ? (
                    <span
                      key={entry.empresa.id}
                      className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full text-xs font-semibold border border-indigo-200 shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenEmpresa?.(entry.empresa!.id!)}
                        title="Abrir ficha del proveedor en el SRM"
                        className="inline-flex items-center gap-1 hover:text-indigo-950 hover:underline cursor-pointer"
                      >
                        <Building2 className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span>{entry.label}</span>
                        <ExternalLink className="w-2.5 h-2.5 opacity-70 shrink-0" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePreviousCompany(entry.label, entry.empresa!.id)}
                        title="Quitar empresa anterior"
                        className="text-indigo-400 hover:text-indigo-900 font-bold ml-0.5 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ) : (
                    <span
                      key={`${entry.label}-${idx}`}
                      className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full text-xs font-medium border border-slate-200"
                    >
                      <span>{entry.label}</span>
                      <button
                        type="button"
                        onClick={() => handleRemovePreviousCompany(entry.label)}
                        title="Quitar empresa anterior"
                        className="text-slate-400 hover:text-slate-900 font-bold ml-1 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  )
                )}
              </div>

              <div className="relative">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newEmpresasAnterioresInput}
                    onChange={(e) => {
                      setNewEmpresasAnterioresInput(e.target.value);
                      setShowEmpresasAnterioresSuggestions(true);
                    }}
                    onFocus={() => setShowEmpresasAnterioresSuggestions(true)}
                    onBlur={() => {
                      setTimeout(() => setShowEmpresasAnterioresSuggestions(false), 150);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newEmpresasAnterioresInput.trim()) {
                          handleAddPreviousCompany(newEmpresasAnterioresInput.trim());
                          setNewEmpresasAnterioresInput('');
                          setShowEmpresasAnterioresSuggestions(false);
                        }
                      }
                    }}
                    placeholder="Buscar proveedor del SRM o escribir empresa..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-xs focus:bg-white focus:border-indigo-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newEmpresasAnterioresInput.trim()) {
                        handleAddPreviousCompany(newEmpresasAnterioresInput.trim());
                        setNewEmpresasAnterioresInput('');
                        setShowEmpresasAnterioresSuggestions(false);
                      }
                    }}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-xs cursor-pointer border border-indigo-200 transition-colors shrink-0"
                  >
                    + Añadir
                  </button>
                </div>

                {showEmpresasAnterioresSuggestions && (() => {
                  const q = normalizeCompanyName(newEmpresasAnterioresInput);
                  const alreadyNorm = new Set(previousCompanyEntries.map((p) => normalizeCompanyName(p.label)));
                  const alreadyIds = new Set(previousCompanyEntries.map((p) => p.empresa?.id).filter(Boolean) as string[]);

                  const matchingEmpresas = empresas
                    .filter((emp) => {
                      if (!emp.id || alreadyIds.has(emp.id) || alreadyNorm.has(normalizeCompanyName(emp.nombre))) return false;
                      if (emp.id === localEmpresaId || localEmpresaIds.includes(emp.id)) return false;
                      if (!q) return true;
                      return (
                        normalizeCompanyName(emp.nombre).includes(q) ||
                        normalizeCompanyName(emp.ciudad || '').includes(q) ||
                        normalizeCompanyName(emp.nit || '').includes(q)
                      );
                    })
                    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                    .slice(0, 8);

                  const matchingTags = q
                    ? existingEmpresasAnterioresTags.filter((tag) => {
                        const normTag = normalizeCompanyName(tag);
                        return (
                          normTag.includes(q) &&
                          !alreadyNorm.has(normTag) &&
                          !matchingEmpresas.some((e) => normalizeCompanyName(e.nombre) === normTag)
                        );
                      })
                    : [];

                  if (matchingEmpresas.length === 0 && matchingTags.length === 0) return null;

                  return (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-2 max-h-52 overflow-y-auto">
                      {matchingEmpresas.length > 0 && (
                        <>
                          <div className="text-[10px] font-bold text-indigo-600 px-2 py-1 uppercase flex items-center gap-1">
                            <Building2 className="w-3 h-3" /> Proveedores en el SRM:
                          </div>
                          {matchingEmpresas.map((emp) => (
                            <div
                              key={emp.id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleAddPreviousCompany(emp.nombre, emp);
                                setNewEmpresasAnterioresInput('');
                                setShowEmpresasAnterioresSuggestions(false);
                              }}
                              className="px-2 py-1.5 text-xs text-slate-800 hover:bg-indigo-50 hover:text-indigo-900 rounded-lg cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span className="font-semibold truncate">{emp.nombre}</span>
                                {emp.ciudad && (
                                  <span className="text-[10px] text-slate-400 truncate">· {emp.ciudad}</span>
                                )}
                              </div>
                              <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded font-semibold shrink-0">
                                + Vincular
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                      {matchingTags.length > 0 && (
                        <>
                          <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase mt-1">
                            Otras empresas previas:
                          </div>
                          {matchingTags.map((tag) => (
                            <div
                              key={tag}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleAddPreviousCompany(tag);
                                setNewEmpresasAnterioresInput('');
                                setShowEmpresasAnterioresSuggestions(false);
                              }}
                              className="px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer flex items-center justify-between"
                            >
                              <span>{tag}</span>
                              <span className="text-[10px] text-slate-400 font-medium">+ Añadir</span>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Intereses del contacto */}
            <div className="md:col-span-2 border-t border-slate-100 pt-4 mt-2">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center justify-between">
                <span>Intereses / Hobbies / Especialidades del contacto</span>
                <span className="text-[10px] text-slate-400 font-normal lowercase">(opcional)</span>
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                Temas de conversación, aficiones, deportes o intereses profesionales para conectar mejor.
              </p>

              <div className="flex flex-wrap gap-1.5 mb-2">
                {localIntereses.map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full text-xs font-medium border border-indigo-200"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag('intereses', tag)}
                      className="text-indigo-400 hover:text-indigo-900 font-bold ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              <div className="relative">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newInteresesInput}
                    onChange={(e) => {
                      setNewInteresesInput(e.target.value);
                      setShowInteresesSuggestions(true);
                    }}
                    onFocus={() => setShowInteresesSuggestions(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newInteresesInput.trim()) {
                          handleAddTag('intereses', newInteresesInput.trim());
                          setNewInteresesInput('');
                          setShowInteresesSuggestions(false);
                        }
                      }
                    }}
                    placeholder="Ej. Golf, Ciclismo, Energías Renovables, IA..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-xs focus:bg-white focus:border-indigo-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newInteresesInput.trim()) {
                        handleAddTag('intereses', newInteresesInput.trim());
                        setNewInteresesInput('');
                        setShowInteresesSuggestions(false);
                      }
                    }}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-xs cursor-pointer border border-indigo-200 transition-colors shrink-0"
                  >
                    + Añadir
                  </button>
                </div>

                {showInteresesSuggestions &&
                  newInteresesInput.trim().length > 0 &&
                  existingInteresesTags.filter(
                    (tag) =>
                      tag.toLowerCase().includes(newInteresesInput.toLowerCase()) &&
                      !localIntereses.includes(tag)
                  ).length > 0 && (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-2 max-h-40 overflow-y-auto">
                      <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">Sugerencias:</div>
                      {existingInteresesTags
                        .filter(
                          (tag) =>
                            tag.toLowerCase().includes(newInteresesInput.toLowerCase()) &&
                            !localIntereses.includes(tag)
                        )
                        .map((tag) => (
                          <div
                            key={tag}
                            onClick={() => {
                              handleAddTag('intereses', tag);
                              setNewInteresesInput('');
                              setShowInteresesSuggestions(false);
                            }}
                            className="px-2 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 rounded-lg cursor-pointer flex items-center justify-between"
                          >
                            <span>{tag}</span>
                            <span className="text-[10px] text-slate-400 font-medium">+ Añadir</span>
                          </div>
                        ))}
                    </div>
                  )}
              </div>
            </div>

            {/* Relaciones y Entorno Personal */}
            <div className="md:col-span-2 border-t border-slate-100 pt-4 mt-2">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  Relaciones y Entorno Personal
                </span>
                <span className="text-[10px] text-slate-400 font-normal lowercase">(opcional)</span>
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                Anota pareja, hijos, familiares o personas cercanas para recordarlas en futuras conversaciones.
              </p>

              {localRelacionesPersonales.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2.5">
                  {localRelacionesPersonales.map((rel) => {
                    const meta = RELACION_TIPO_OPTIONS.find((o) => o.value === rel.tipo) || RELACION_TIPO_OPTIONS[6];
                    const displayLabel = rel.tipo === 'otro' && rel.etiquetaPersonalizada
                      ? rel.etiquetaPersonalizada
                      : meta.label;
                    const age = computeAge(rel.fechaNacimiento);
                    const linkedContacto = rel.contactoId
                      ? contactos.find((c) => c.id === rel.contactoId)
                      : undefined;
                    return (
                      <div
                        key={rel.id}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs border shadow-2xs ${
                          linkedContacto
                            ? 'bg-indigo-50/70 text-slate-800 border-indigo-200'
                            : 'bg-rose-50/70 text-slate-800 border-rose-200/80'
                        }`}
                      >
                        <span aria-hidden="true">{meta.emoji}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wide bg-white px-1.5 py-0.5 rounded border ${
                              linkedContacto
                                ? 'text-indigo-700 border-indigo-100'
                                : 'text-rose-700 border-rose-100'
                            }`}
                          >
                            {displayLabel}
                          </span>
                          {linkedContacto?.id ? (
                            <button
                              type="button"
                              onClick={() => onOpenContacto?.(linkedContacto.id!)}
                              title="Abrir ficha del contacto en el SRM"
                              className="inline-flex items-center gap-1 font-bold text-indigo-800 hover:text-indigo-950 hover:underline cursor-pointer"
                            >
                              <User className="w-3 h-3 shrink-0" />
                              <span>{linkedContacto.nombre || rel.nombre}</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-70 shrink-0" />
                            </button>
                          ) : (
                            <span className="font-bold text-slate-900">{rel.nombre}</span>
                          )}
                          {rel.fechaNacimiento && (
                            <span className="text-[11px] text-slate-500 font-medium">
                              ({age !== null ? `${age} años · ` : ''}{rel.fechaNacimiento})
                            </span>
                          )}
                          {rel.notas && (
                            <span className="text-[11px] text-slate-600 italic">— {rel.notas}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = localRelacionesPersonales.filter((r) => r.id !== rel.id);
                            handleInlineSave('relacionesPersonales', updated);
                          }}
                          title="Eliminar relación"
                          className="text-rose-400 hover:text-rose-700 font-bold ml-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {reverseRelacionesPersonales.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">
                    Vinculado desde:
                  </span>
                  {reverseRelacionesPersonales.map(({ contacto: rc, label, emoji }) => (
                    <button
                      key={rc.id}
                      type="button"
                      onClick={() => rc.id && onOpenContacto?.(rc.id)}
                      title={`Abrir ficha de ${rc.nombre}`}
                      className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-800 px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 hover:border-indigo-200 transition-colors cursor-pointer"
                    >
                      <span aria-hidden="true">{emoji}</span>
                      <span className="font-bold">{rc.nombre}</span>
                      <span className="text-[10px] text-slate-400">({label})</span>
                      <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200/80">
                <div className={newRelTipo === 'otro' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <select
                    value={newRelTipo}
                    onChange={(e) => setNewRelTipo(e.target.value as RelacionPersonalTipo)}
                    className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 outline-none"
                  >
                    {RELACION_TIPO_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.emoji} {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {newRelTipo === 'otro' && (
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={newRelEtiqueta}
                      onChange={(e) => setNewRelEtiqueta(e.target.value)}
                      placeholder="Relación (ej. Cuñado)"
                      className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs focus:border-indigo-500 outline-none"
                    />
                  </div>
                )}

                <div className={`relative ${newRelTipo === 'otro' ? 'sm:col-span-3' : 'sm:col-span-3'}`}>
                  <input
                    type="text"
                    value={newRelNombre}
                    onChange={(e) => {
                      setNewRelNombre(e.target.value);
                      if (newRelContactoId) setNewRelContactoId('');
                      setShowRelContactoSuggestions(true);
                    }}
                    onFocus={() => setShowRelContactoSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowRelContactoSuggestions(false), 150)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRelacionPersonal();
                      }
                    }}
                    placeholder="Nombre o buscar contacto SRM..."
                    className={`w-full bg-white border rounded-lg py-1.5 px-2.5 text-xs focus:border-indigo-500 outline-none ${
                      newRelContactoId ? 'border-indigo-400 bg-indigo-50/30 font-semibold text-indigo-900' : 'border-slate-200'
                    }`}
                  />
                  {showRelContactoSuggestions && (() => {
                    const q = newRelNombre.trim().toLowerCase();
                    const matches = contactos
                      .filter((c) => {
                        if (!c.id || c.id === selectedContacto?.id) return false;
                        if (!q) return true;
                        const empName = empresas.find((e) => e.id === c.empresaId)?.nombre || '';
                        return (
                          c.nombre.toLowerCase().includes(q) ||
                          (c.cargo || '').toLowerCase().includes(q) ||
                          empName.toLowerCase().includes(q)
                        );
                      })
                      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
                      .slice(0, 7);

                    if (matches.length === 0) return null;

                    return (
                      <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 max-h-48 overflow-y-auto min-w-[240px]">
                        <div className="text-[10px] font-bold text-indigo-600 px-2 py-1 uppercase flex items-center gap-1">
                          <User className="w-3 h-3" /> Contactos en el SRM:
                        </div>
                        {matches.map((c) => {
                          const empName = empresas.find((e) => e.id === c.empresaId)?.nombre;
                          return (
                            <div
                              key={c.id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setNewRelNombre(c.nombre);
                                setNewRelContactoId(c.id!);
                                if (c.cumpleanos && !newRelFecha) setNewRelFecha(c.cumpleanos);
                                setShowRelContactoSuggestions(false);
                              }}
                              className="px-2 py-1.5 text-xs text-slate-800 hover:bg-indigo-50 rounded-lg cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{c.nombre}</div>
                                {(c.cargo || empName) && (
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {[c.cargo, empName].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </div>
                              <span className="text-[10px] text-indigo-600 font-semibold shrink-0">
                                + Vincular
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div className="sm:col-span-2">
                  <input
                    type="date"
                    value={newRelFecha}
                    onChange={(e) => setNewRelFecha(e.target.value)}
                    title="Fecha de nacimiento (opcional)"
                    className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-xs text-slate-700 focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className={newRelTipo === 'otro' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <input
                    type="text"
                    value={newRelNotas}
                    onChange={(e) => setNewRelNotas(e.target.value)}
                    placeholder="Nota breve (opcional)"
                    className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={!newRelNombre.trim()}
                    onClick={handleAddRelacionPersonal}
                    className="w-full sm:w-auto px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 font-bold rounded-lg text-xs cursor-pointer border border-rose-200 transition-colors shrink-0"
                  >
                    + Añadir
                  </button>
                </div>
              </div>
            </div>

            {/* Etiquetas (Tags) del contacto */}
            <div className="md:col-span-2 border-t border-slate-100 pt-4 mt-2">
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-indigo-500" />
                Etiquetas del Contacto{' '}
                <span className="text-[10px] text-slate-400 font-normal lowercase">(opcional)</span>
              </label>
              <p className="text-[11px] text-slate-500 mb-2">
                Clasifica este contacto para filtrarlo rápidamente (ej. Decisor, Técnico, Calidad, VIP...).
              </p>
              <TagInput
                tags={localTags}
                suggestions={Array.from(
                  new Set(
                    contactos.flatMap((c) => c.tags || []).map((t) => t.trim()).filter(Boolean)
                  )
                )}
                onAddTag={(tag) => handleAddTag('tags', tag)}
                onRemoveTag={(tag) => handleRemoveTag('tags', tag)}
                placeholder="Ej. Decisor, Compras, Calidad, VIP..."
              />
            </div>

            {/* Empresa(s) para las que trabaja */}
            <div className="md:col-span-2 border-t border-slate-100 pt-4 mt-2">
              <h4 className="font-bold text-slate-800 text-xs uppercase mb-3 flex items-center gap-1.5">
                🏢 Empresa(s) para las que trabaja
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-150">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                    Empresa Principal
                  </label>
                  <SearchSelect
                    placeholder="Escribe para buscar empresa..."
                    value={localEmpresaId || ''}
                    onChange={(val) => handleInlineSave('empresaId', val)}
                    options={empresas.map((e) => ({ value: e.id!, label: e.nombre, sublabel: e.tipo }))}
                  />
                  {localEmpresaId && (() => {
                    const emp = empresas.find((e) => e.id === localEmpresaId);
                    if (!emp) return null;
                    return (
                      <div className="mt-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenEmpresa?.(emp.id!)}
                          className="w-full text-left p-2.5 bg-white hover:bg-indigo-50/40 border border-slate-200 hover:border-indigo-200 rounded-xl transition-all flex items-center justify-between cursor-pointer group shadow-sm"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-sm shrink-0">🏢</span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-700 group-hover:text-indigo-600 transition-colors truncate">
                                {emp.nombre}
                              </p>
                              <p className="text-[10px] text-slate-400 capitalize truncate">
                                {emp.ciudad || 'Sin ciudad'} • {emp.tipo}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-indigo-600 group-hover:bg-indigo-100 group-hover:text-indigo-800 transition-all shrink-0 flex items-center gap-0.5 bg-indigo-50 px-2 py-1 rounded-lg">
                            Ver Ficha →
                          </span>
                        </button>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                    Otras Empresas Vinculadas
                  </label>
                  <div className="mt-1 flex flex-col gap-2">
                    <div className="flex flex-wrap gap-1.5 border border-slate-200 rounded-lg bg-white p-2 min-h-[36px] items-center">
                      {empresas
                        .filter(
                          (e) =>
                            localEmpresaIds.includes(e.id!) && e.id !== localEmpresaId
                        )
                        .map((e) => (
                          <span
                            key={e.id}
                            className="inline-flex items-center gap-1.5 bg-indigo-50/60 hover:bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full text-[10px] font-semibold border border-indigo-150 transition-all"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenEmpresa?.(e.id!)}
                              className="hover:underline text-left cursor-pointer font-bold flex items-center gap-1"
                              title={`Ver ficha de ${e.nombre}`}
                            >
                              <span>🏢 {e.nombre}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const updatedIds = localEmpresaIds.filter((id) => id !== e.id);
                                handleInlineSave('empresaIds', updatedIds);
                              }}
                              className="text-indigo-400 hover:text-rose-600 font-bold ml-0.5 transition-colors cursor-pointer"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      {empresas.filter(
                        (e) =>
                          localEmpresaIds.includes(e.id!) && e.id !== localEmpresaId
                      ).length === 0 && (
                        <span className="text-[10px] text-slate-400 p-0.5 italic">
                          Sin otras empresas vinculadas
                        </span>
                      )}
                    </div>

                    <SearchSelect
                      placeholder="+ Vincular otra empresa..."
                      value=""
                      onChange={(val) => {
                        if (!val) return;
                        if (!localEmpresaIds.includes(val)) {
                          handleInlineSave('empresaIds', [...localEmpresaIds, val]);
                        }
                      }}
                      options={empresas
                        .filter(
                          (e) =>
                            e.id !== localEmpresaId &&
                            !localEmpresaIds.includes(e.id!)
                        )
                        .map((e) => ({ value: e.id!, label: e.nombre, sublabel: e.tipo }))}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Historial de Interacciones (solo para contactos existentes) */}
            {!isCreating && selectedContacto?.id && (
              <div className="md:col-span-2 border-t border-slate-100 pt-5">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-slate-800 text-sm">Historial de Interacciones</h4>
                  <button
                    onClick={() => setShowAddInterFormCont(!showAddInterFormCont)}
                    className="text-xs text-indigo-600 font-bold hover:underline cursor-pointer"
                  >
                    {showAddInterFormCont ? '✕ Cancelar' : '+ Nueva Interacción'}
                  </button>
                </div>

                {showAddInterFormCont && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newInterFormCont.asunto) return;
                      const companyIds = localEmpresaId ? [localEmpresaId] : [];
                      await onUpdateInteraccion({
                        asunto: newInterFormCont.asunto,
                        tipo: newInterFormCont.tipo,
                        fecha: newInterFormCont.fecha,
                        descripcion: newInterFormCont.descripcion,
                        contactoId: selectedContacto.id!,
                        contactoIds: [selectedContacto.id!],
                        empresaIds: companyIds,
                        estado: newInterFormCont.estado,
                        pasos: [],
                      });
                      setShowAddInterFormCont(false);
                      setNewInterFormCont({
                        asunto: '',
                        tipo: 'reunion',
                        fecha: new Date().toISOString().slice(0, 10),
                        descripcion: '',
                        estado: 'pendiente',
                      });
                    }}
                    className="mb-4 bg-indigo-50/50 p-4 rounded-xl space-y-3 border border-indigo-100"
                  >
                    <h5 className="text-xs font-bold text-indigo-900 uppercase">
                      Crear Nueva Interacción para {localNombre || selectedContacto.nombre}
                    </h5>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase">Asunto *</label>
                      <input
                        type="text"
                        required
                        value={newInterFormCont.asunto}
                        onChange={(e) =>
                          setNewInterFormCont({ ...newInterFormCont, asunto: e.target.value })
                        }
                        className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-xs focus:border-indigo-500 outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase">Tipo</label>
                        <select
                          value={newInterFormCont.tipo}
                          onChange={(e) =>
                            setNewInterFormCont({ ...newInterFormCont, tipo: e.target.value as any })
                          }
                          className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-xs"
                        >
                          <option value="reunion">Reunión</option>
                          <option value="llamada">Llamada</option>
                          <option value="email">Email</option>
                          <option value="feria">Feria</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase">Fecha</label>
                        <input
                          type="date"
                          value={newInterFormCont.fecha}
                          onChange={(e) =>
                            setNewInterFormCont({ ...newInterFormCont, fecha: e.target.value })
                          }
                          className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1 px-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase">Estado inicial</label>
                        <select
                          value={newInterFormCont.estado}
                          onChange={(e) =>
                            setNewInterFormCont({ ...newInterFormCont, estado: e.target.value as any })
                          }
                          className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-xs font-bold"
                        >
                          <option value="pendiente">Pendiente</option>
                          <option value="completada">Completada</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase">Notas</label>
                      <textarea
                        value={newInterFormCont.descripcion}
                        onChange={(e) =>
                          setNewInterFormCont({ ...newInterFormCont, descripcion: e.target.value })
                        }
                        rows={2}
                        className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-xs focus:border-indigo-500 outline-none resize-none"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddInterFormCont(false)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Guardar Interacción
                      </button>
                    </div>
                  </form>
                )}

                {contactInteractions.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No hay interacciones registradas con este contacto.</p>
                ) : (
                  <div className="space-y-3">
                    {contactInteractions
                      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
                      .map((i) => {
                        const isCompletada = i.estado === 'completada';
                        return (
                          <div
                            key={i.id}
                            onClick={() => onOpenInteraccion?.(i.id!)}
                            className="p-3 bg-slate-50 hover:bg-indigo-50/50 rounded-xl border border-slate-200/80 transition-all cursor-pointer group"
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-xs text-slate-800 group-hover:text-indigo-600 transition-colors">
                                {i.asunto}
                              </span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                    isCompletada
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {isCompletada ? 'Completada' : 'Pendiente'}
                                </span>
                                <span className="text-[11px] text-slate-400">{i.fecha}</span>
                              </div>
                            </div>
                            <span className="inline-block text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 bg-white border border-slate-200 text-slate-500 rounded mb-1">
                              {i.tipo}
                            </span>
                            {i.descripcion && (
                              <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                                {i.descripcion}
                              </p>
                            )}
                            {i.resolucion && (
                              <div className="mt-2 p-2 bg-emerald-50/60 border border-emerald-100 rounded-lg text-xs text-emerald-950">
                                <span className="font-bold text-[9px] uppercase tracking-wider block text-emerald-800 mb-0.5">
                                  Resolución:
                                </span>
                                {i.resolucion}
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          {isCreating ? (
            <>
              <div className="text-xs text-slate-500 font-medium hidden sm:block">
                Todos los datos se guardarán conjuntamente en el nuevo contacto.
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveNewContacto()}
                  disabled={isSavingNew || !localNombre.trim() || !localEmpresaId || !!duplicateContacto}
                  title={duplicateContacto ? 'Ya existe un contacto con estos datos' : undefined}
                  className={`px-5 py-2 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm ${
                    isSavingNew || !localNombre.trim() || !localEmpresaId || !!duplicateContacto
                      ? 'bg-slate-300 cursor-not-allowed opacity-75'
                      : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer shadow-md'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  {isSavingNew ? 'Guardando...' : duplicateContacto ? 'Contacto Duplicado' : 'Guardar Contacto'}
                </button>
              </div>
            </>
          ) : (
            <div className="flex justify-end w-full">
              <button
                onClick={onClose}
                className="px-5 py-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors shadow-2xs text-xs cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>

      {showShareModal && (
        <ShareContactModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          contacto={{
            ...selectedContacto,
            nombre: localNombre || selectedContacto?.nombre,
            cargo: localCargo || selectedContacto?.cargo,
            telefono: localTelefono || selectedContacto?.telefono,
            telefonosAdicionales: sanitizeDatosAdicionales(localTelefonosAdicionales),
            email: localEmail || selectedContacto?.email,
            emailsAdicionales: sanitizeDatosAdicionales(localEmailsAdicionales),
            linkedin: localLinkedin || selectedContacto?.linkedin,
            notas: localNotas || selectedContacto?.notas,
          }}
          empresaNombre={empresaNombre}
        />
      )}
    </div>
  );
};
