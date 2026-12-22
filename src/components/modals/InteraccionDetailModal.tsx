/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { X, Trash2, Pencil, Plus, ArrowLeft, AlertCircle } from 'lucide-react';
import { Interaccion, Contacto, Empresa, PasoInteraccion } from '../../types';
import { normalizePasosArray, deduplicateRepeatedTextBlock } from '../../utils/excel';
import { SearchSelect } from '../SearchSelect';
import { TagInput } from '../TagInput';
import type { ActiveFichaGuard } from '../FichasModales';
import { VoiceTextControls } from '../VoiceTextControls';
import { AiAutofillBox } from '../AiAutofillBox';
import type { ExtractedInteraccionData } from '../../services/aiExtractService';

export interface InteraccionDetailModalProps {
  guardRef?: React.MutableRefObject<ActiveFichaGuard | null>;
  selectedInteraccion: Interaccion | null;
  onClose: () => void;
  empresas: Empresa[];
  contactos: Contacto[];
  allInteractionTags?: string[];
  onUpdateInteraccion: (inter: Interaccion) => Promise<void>;
  onDeleteInteraccion: (id: string) => Promise<void>;
  onOpenContacto?: (id: string) => void;
  onOpenEmpresa?: (id: string) => void;
  hasHistory?: boolean;
  askConfirmation: (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
  // Creation mode
  isCreating?: boolean;
  onCreateInteraccion?: (inter: Omit<Interaccion, 'id'>) => Promise<string | undefined>;
}

const obtenerFechaLimiteDefecto = (pasos?: PasoInteraccion[]) => {
  if (!pasos || pasos.length === 0) return '';
  const fechas = pasos
    .map((p) => p.fecha)
    .filter((f): f is string => typeof f === 'string' && f.trim() !== '');
  if (fechas.length === 0) return '';
  return fechas.reduce((max, current) => (current > max ? current : max), fechas[0]);
};

export const InteraccionDetailModal: React.FC<InteraccionDetailModalProps> = ({
  guardRef,
  selectedInteraccion,
  onClose,
  empresas,
  contactos,
  allInteractionTags = [],
  onUpdateInteraccion,
  onDeleteInteraccion,
  onOpenContacto,
  onOpenEmpresa,
  hasHistory = false,
  askConfirmation,
  isCreating,
  onCreateInteraccion,
}) => {
  // Local buffering for textareas to prevent typing lag
  const [localDescripcion, setLocalDescripcion] = useState('');
  const [localResolucion, setLocalResolucion] = useState('');

  // States for editing interaction steps
  const [editingPasoIndex, setEditingPasoIndex] = useState<number | null>(null);
  const [editingPasoText, setEditingPasoText] = useState('');
  const [editingPasoDate, setEditingPasoDate] = useState('');

  // Inline new step
  const [newStepText, setNewStepText] = useState('');
  const [newStepDate, setNewStepDate] = useState(new Date().toISOString().slice(0, 10));

  // Creation mode local draft state
  const [draftAsunto, setDraftAsunto] = useState('');
  const [draftTipo, setDraftTipo] = useState<string>('reunion');
  const [draftFecha, setDraftFecha] = useState(new Date().toISOString().slice(0, 10));
  const [draftEstado, setDraftEstado] = useState<string>('pendiente');
  const [draftFechaLimite, setDraftFechaLimite] = useState('');
  const [draftLugar, setDraftLugar] = useState('');
  const [draftContactoIds, setDraftContactoIds] = useState<string[]>([]);
  const [draftPasos, setDraftPasos] = useState<PasoInteraccion[]>([]);
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    setCreateError(null);
    if (isCreating) {
      // Initialize from optional prefill (e.g. voice quick-create) or defaults
      const initPasos = Array.isArray(selectedInteraccion?.pasos) ? selectedInteraccion.pasos : [];
      setDraftAsunto(selectedInteraccion?.asunto || '');
      setDraftTipo(selectedInteraccion?.tipo || 'reunion');
      setDraftFecha(selectedInteraccion?.fecha || new Date().toISOString().slice(0, 10));
      setDraftEstado(selectedInteraccion?.estado || 'pendiente');
      setDraftFechaLimite(selectedInteraccion?.fechaLimite || '');
      setDraftLugar(selectedInteraccion?.lugar || '');
      setDraftContactoIds(Array.isArray(selectedInteraccion?.contactoIds) ? selectedInteraccion.contactoIds : []);
      setDraftPasos(initPasos);
      setDraftTags(Array.isArray(selectedInteraccion?.tags) ? selectedInteraccion.tags : []);
      setNewStepText('');
      setLocalDescripcion(selectedInteraccion?.descripcion || '');
      setLocalResolucion(selectedInteraccion?.resolucion || '');
    } else if (selectedInteraccion) {
      setLocalDescripcion(deduplicateRepeatedTextBlock(selectedInteraccion.descripcion || ''));
      setLocalResolucion(deduplicateRepeatedTextBlock(selectedInteraccion.resolucion || ''));
      setNewStepText('');
      setEditingPasoIndex(null);
      setEditingPasoText('');
    } else {
      setLocalDescripcion('');
      setLocalResolucion('');
      setNewStepText('');
      setEditingPasoIndex(null);
      setEditingPasoText('');
    }
  }, [isCreating, selectedInteraccion?.id]);

  // Cleanly decompose any single-line concatenated steps for display and editing
  const displayedPasos = useMemo(() => {
    if (!selectedInteraccion) return [];
    return normalizePasosArray(selectedInteraccion.pasos, selectedInteraccion.fecha);
  }, [selectedInteraccion?.pasos, selectedInteraccion?.fecha]);

  const handleCreate = async (): Promise<boolean> => {
    if (!draftAsunto.trim()) {
      setCreateError('El asunto de la interacción es obligatorio para guardar.');
      return false;
    }
    if (!onCreateInteraccion) return false;
    setCreateError(null);
    setIsSaving(true);
    try {
      const finalPasos = [...draftPasos];
      if (newStepText.trim()) {
        finalPasos.push({
          texto: newStepText.trim(),
          fecha: newStepDate || draftFecha,
          completado: false,
        });
      }
      const empresaIds = Array.from(
        new Set(
          contactos
            .filter((c) => c.id && draftContactoIds.includes(c.id))
            .map((c) => c.empresaId)
            .filter(Boolean) as string[]
        )
      );
      if (guardRef) guardRef.current = null;
      await onCreateInteraccion({
        asunto: draftAsunto.trim(),
        tipo: draftTipo as any,
        fecha: draftFecha,
        fechaLimite: draftFechaLimite || obtenerFechaLimiteDefecto(finalPasos) || null,
        lugar: draftLugar.trim() || undefined,
        descripcion: localDescripcion,
        estado: draftEstado as any,
        resolucion: localResolucion,
        contactoId: draftContactoIds[0] || '',
        contactoIds: draftContactoIds,
        empresaIds,
        pasos: finalPasos,
        tags: draftTags,
      });
      return true;
    } catch (err: any) {
      setCreateError(err?.message || 'Error al guardar la interacción.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Registrar protección contra pérdida de datos sin guardar
  useEffect(() => {
    if (!guardRef) return;
    if (!isCreating && !selectedInteraccion) {
      guardRef.current = null;
      return;
    }

    const hasUnsavedChanges = (): boolean => {
      if (isCreating) {
        return Boolean(
          draftAsunto.trim() ||
          draftLugar.trim() ||
          draftFechaLimite ||
          draftContactoIds.length > 0 ||
          draftPasos.length > 0 ||
          draftTags.length > 0 ||
          localDescripcion.trim() ||
          localResolucion.trim() ||
          newStepText.trim() ||
          draftTipo !== 'reunion' ||
          draftEstado !== 'pendiente'
        );
      }

      if (!selectedInteraccion) return false;
      const isDescChanged = localDescripcion !== (selectedInteraccion.descripcion || '');
      const isResChanged = localResolucion !== (selectedInteraccion.resolucion || '');
      const hasPendingStep = Boolean(newStepText.trim());
      const isEditingStep = editingPasoIndex !== null;
      return isDescChanged || isResChanged || hasPendingStep || isEditingStep;
    };

    const saveChanges = async (): Promise<boolean> => {
      if (isCreating) {
        return handleCreate();
      }
      if (!selectedInteraccion) return true;

      let updatedPasos = [...displayedPasos];
      let pasosChanged = false;

      if (editingPasoIndex !== null && editingPasoText.trim() && updatedPasos[editingPasoIndex]) {
        updatedPasos[editingPasoIndex] = {
          ...updatedPasos[editingPasoIndex],
          texto: editingPasoText.trim(),
          fecha: editingPasoDate || updatedPasos[editingPasoIndex].fecha,
        };
        setEditingPasoIndex(null);
        setEditingPasoText('');
        pasosChanged = true;
      }

      if (newStepText.trim()) {
        updatedPasos.push({
          texto: newStepText.trim(),
          fecha: newStepDate || selectedInteraccion.fecha,
          completado: false,
        });
        setNewStepText('');
        pasosChanged = true;
      }

      const newFechaLimite = pasosChanged
        ? selectedInteraccion.fechaLimite || obtenerFechaLimiteDefecto(updatedPasos) || null
        : selectedInteraccion.fechaLimite;

      await onUpdateInteraccion({
        ...selectedInteraccion,
        descripcion: localDescripcion,
        resolucion: localResolucion,
        ...(pasosChanged ? { pasos: updatedPasos, fechaLimite: newFechaLimite } : {}),
      });
      return true;
    };

    guardRef.current = {
      hasUnsavedChanges,
      saveChanges,
      entityLabel: isCreating ? 'la nueva interacción' : `la interacción "${selectedInteraccion?.asunto || ''}"`,
    };

    return () => {
      if (guardRef) guardRef.current = null;
    };
  });

  if (!isCreating && !selectedInteraccion) return null;

  // ── CREATION MODE ─────────────────────────────────────────────────────────
  if (isCreating) {
    const draftParticipantesList = contactos.filter(
      (c) => c.id && draftContactoIds.includes(c.id)
    );

    return (
      <div
        className="fixed inset-0 md:left-16 bg-slate-900/35 backdrop-blur-[2px] z-50 flex overflow-hidden transition-opacity duration-300"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full h-full bg-white shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-transform duration-300"
        >
          {/* Header creación */}
          <div className="px-5 py-3.5 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
            <div className="flex-1 min-w-0 mr-2">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="text-[10px] font-bold text-indigo-200 bg-indigo-500/20 px-2 py-0.5 rounded border border-indigo-400/20 uppercase tracking-wider">
                  ✨ Nueva Interacción
                </span>
                <select
                  value={draftTipo}
                  onChange={(e) => setDraftTipo(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg py-1 px-2.5 text-xs font-semibold outline-none focus:border-indigo-400 cursor-pointer"
                >
                  <option value="reunion">🤝 Reunión presencial</option>
                  <option value="videollamada">📹 Videollamada</option>
                  <option value="llamada">📞 Llamada</option>
                  <option value="email">✉️ Email</option>
                  <option value="visita">🚶 Visita presencial</option>
                  <option value="feria">🏢 Feria / Evento</option>
                  <option value="otro">📌 Otro</option>
                </select>
                <select
                  value={draftEstado}
                  onChange={(e) => setDraftEstado(e.target.value)}
                  className={`rounded-lg py-1 px-2.5 text-xs font-bold outline-none cursor-pointer border ${
                    draftEstado === 'completada'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  <option value="pendiente" className="bg-slate-900 text-slate-100">⏳ Pendiente</option>
                  <option value="completada" className="bg-slate-900 text-slate-100">✅ Completada</option>
                </select>
                <input
                  type="date"
                  value={draftFecha}
                  onChange={(e) => setDraftFecha(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg py-0.5 px-2.5 text-xs font-semibold outline-none focus:border-indigo-400"
                />
              </div>
              <input
                type="text"
                value={draftAsunto}
                onChange={(e) => setDraftAsunto(e.target.value)}
                placeholder="Asunto de la interacción..."
                className="w-full bg-slate-800/80 border border-slate-700 text-white placeholder-slate-400 rounded-xl py-1.5 px-3 text-lg font-bold outline-none focus:border-indigo-400"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {hasHistory && (
                <button
                  type="button"
                  onClick={onClose}
                  title="Volver a la ficha anterior"
                  className="px-2.5 py-1 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 bg-slate-800/70 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold border border-slate-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver</span>
                </button>
              )}
              <button
                onClick={onClose}
                title={hasHistory ? "Volver a la ficha anterior" : "Cerrar"}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body creación */}
          <div className="px-5 py-3.5 space-y-3 flex-1 min-h-0 overflow-y-auto">
            <AiAutofillBox
              entityType="interaccion"
              existingTags={allInteractionTags}
              onExtracted={(data: ExtractedInteraccionData) => {
                let count = 0;
                if (data.asunto && !draftAsunto.trim()) {
                  setDraftAsunto(data.asunto);
                  count++;
                }
                if (data.tipo && ['reunion', 'llamada', 'email', 'feria'].includes(data.tipo)) {
                  setDraftTipo(data.tipo);
                  count++;
                }
                if (data.fecha) {
                  setDraftFecha(data.fecha);
                  count++;
                }
                if (data.estado && ['pendiente', 'completada'].includes(data.estado)) {
                  setDraftEstado(data.estado);
                  count++;
                }
                if (data.fechaLimite && !draftFechaLimite) {
                  setDraftFechaLimite(data.fechaLimite);
                  count++;
                }
                if (data.lugar && !draftLugar.trim()) {
                  setDraftLugar(data.lugar);
                  count++;
                }
                if (data.descripcion && !localDescripcion.trim()) {
                  setLocalDescripcion(data.descripcion);
                  count++;
                }
                if (data.resolucion && !localResolucion.trim()) {
                  setLocalResolucion(data.resolucion);
                  count++;
                }
                if (Array.isArray(data.pasos) && data.pasos.length > 0 && draftPasos.length === 0) {
                  setDraftPasos(
                    data.pasos
                      .filter((p) => p?.texto?.trim())
                      .map((p) => ({
                        texto: p.texto.trim(),
                        fecha: p.fecha || data.fecha || draftFecha,
                        completado: Boolean(p.completado),
                      }))
                  );
                  count++;
                }
                if (data.contactoNombre || data.empresaNombre) {
                  const cQuery = (data.contactoNombre || '').trim().toLowerCase();
                  const eQuery = (data.empresaNombre || '').trim().toLowerCase();
                  const matchedEmp = eQuery
                    ? empresas.find((e) => e.nombre.toLowerCase().includes(eQuery) || eQuery.includes(e.nombre.toLowerCase()))
                    : undefined;
                  const matchedContacto = contactos.find((c) => {
                    const nameMatch = cQuery && (c.nombre.toLowerCase().includes(cQuery) || cQuery.includes(c.nombre.toLowerCase()));
                    if (matchedEmp) {
                      return nameMatch && (c.empresaId === matchedEmp.id || (c.empresaIds || []).includes(matchedEmp.id));
                    }
                    return nameMatch;
                  }) || (matchedEmp ? contactos.find((c) => c.empresaId === matchedEmp.id) : undefined);
                  if (matchedContacto && !draftContactoIds.includes(matchedContacto.id)) {
                    setDraftContactoIds((prev) => [...prev, matchedContacto.id]);
                    count++;
                  }
                }
                if (Array.isArray(data.suggestedTags) && data.suggestedTags.length > 0) {
                  const existingLower = new Set(draftTags.map((t) => t.toLowerCase()));
                  const newTags = data.suggestedTags
                    .map((t) => String(t).trim())
                    .filter((t) => t && !existingLower.has(t.toLowerCase()));
                  if (newTags.length > 0) {
                    setDraftTags((prev) => [...prev, ...newTags]);
                    count++;
                  }
                }
                return count;
              }}
            />
            {createError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}
            <div className="space-y-3">
              {/* Lugar y Fecha Límite en rejilla 2 columnas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <span>📍 Lugar / Ubicación</span>
                  </label>
                  <input
                    type="text"
                    value={draftLugar}
                    onChange={(e) => setDraftLugar(e.target.value)}
                    placeholder="Ej: Sede Madrid, Restaurante, Feria IFEMA..."
                    className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase">
                    ⏰ Fecha Límite de Resolución
                  </label>
                  <input
                    type="date"
                    value={draftFechaLimite}
                    onChange={(e) => setDraftFechaLimite(e.target.value)}
                    className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                  />
                </div>
              </div>

              {/* Descripción */}
              <div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5 pt-0.5">
                    <span>📝 Detalle o Minuta de la Interacción</span>
                  </label>
                  <VoiceTextControls
                    value={localDescripcion}
                    onChange={setLocalDescripcion}
                    fieldType="descripcion"
                  />
                </div>
                <textarea
                  value={localDescripcion}
                  onChange={(e) => setLocalDescripcion(e.target.value)}
                  rows={8}
                  placeholder="Describe los temas tratados, puntos clave, acuerdos o minuta completa de la reunión/llamada..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm text-slate-800 leading-relaxed placeholder-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all resize-y min-h-[180px] shadow-2xs font-normal"
                />
              </div>

              {/* Resolución */}
              <div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5 pt-0.5">
                    <span>🎯 Resolución / Conclusión final</span>
                  </label>
                  <VoiceTextControls
                    value={localResolucion}
                    onChange={setLocalResolucion}
                    fieldType="resolucion"
                  />
                </div>
                <textarea
                  value={localResolucion}
                  onChange={(e) => setLocalResolucion(e.target.value)}
                  rows={5}
                  placeholder="Acuerdos alcanzados, conclusiones o resolución de la interacción..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm text-slate-800 leading-relaxed placeholder-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all resize-y min-h-[120px] shadow-2xs font-normal"
                />
              </div>

              {/* Participantes */}
              <div className="border-t border-slate-100 pt-4 mt-2">
                <h4 className="font-bold text-slate-800 text-xs uppercase mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">👥 Personas que Intervinieron</span>
                </h4>
                <div className="space-y-3">
                  <div className="space-y-2">
                    {draftParticipantesList.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">No hay participantes todavía.</p>
                    ) : (
                      draftParticipantesList.map((cont) => {
                        const empresaPrincipal = empresas.find((e) => e.id === cont.empresaId);
                        return (
                          <div
                            key={cont.id}
                            className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/50"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                                {cont.nombre.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <p className="font-semibold text-slate-800 text-xs sm:text-sm">{cont.nombre}</p>
                                <p className="text-[11px] text-slate-500">
                                  {empresaPrincipal?.nombre || 'Sin empresa'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftContactoIds((prev) => prev.filter((id) => id !== cont.id))
                              }
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                              title="Quitar participante"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="flex flex-col gap-2 mt-2 bg-slate-50/50 p-2 rounded-xl border border-slate-150">
                    <label className="text-[10px] font-bold text-slate-500 uppercase ml-1">Añadir participante:</label>
                    <SearchSelect
                      placeholder="Escribe para buscar y añadir participante..."
                      value=""
                      onChange={(val) => {
                        if (!val || draftContactoIds.includes(val)) return;
                        setDraftContactoIds((prev) => [...prev, val]);
                      }}
                      options={contactos
                        .filter((c) => !draftContactoIds.includes(c.id!))
                        .map((c) => {
                          const empName = empresas.find((e) => e.id === c.empresaId)?.nombre || 'Sin empresa';
                          return { value: c.id!, label: c.nombre, sublabel: empName };
                        })}
                    />
                  </div>
                </div>
              </div>

              {/* Pasos */}
              <div>
                <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-2 mb-3">
                  📋 Plan de Pasos & Compromisos
                </h4>
                <div className="space-y-2">
                  {draftPasos.map((paso, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50 gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={paso.completado || false}
                          onChange={(e) => {
                            const updated = [...draftPasos];
                            updated[idx] = { ...paso, completado: e.target.checked };
                            setDraftPasos(updated);
                          }}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                        />
                        <span className="text-sm text-slate-700">{paso.texto}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-slate-400 bg-white border border-slate-200 px-2 py-0.5 rounded">
                          {paso.fecha}
                        </span>
                        <button
                          onClick={() =>
                            setDraftPasos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Eliminar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {/* Add new step inline */}
                  <div className="flex items-center gap-2 mt-3">
                    <input
                      type="text"
                      value={newStepText}
                      onChange={(e) => setNewStepText(e.target.value)}
                      placeholder="Compromiso o paso a realizar..."
                      className="flex-1 bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-xs outline-none focus:border-indigo-500 transition-all"
                    />
                    <input
                      type="date"
                      value={newStepDate}
                      onChange={(e) => setNewStepDate(e.target.value)}
                      className="bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-xs outline-none"
                    />
                    <button
                      onClick={() => {
                        if (newStepText.trim()) {
                          setDraftPasos((prev) => [
                            ...prev,
                            { texto: newStepText.trim(), fecha: newStepDate, completado: false },
                          ]);
                          setNewStepText('');
                        }
                      }}
                      className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Etiquetas en creación */}
              <div className="pt-2 border-t border-slate-100">
                <h4 className="font-bold text-slate-800 text-sm mb-2">🏷️ Etiquetas</h4>
                <TagInput
                  tags={draftTags}
                  suggestions={allInteractionTags}
                  onAddTag={(tag) => setDraftTags((prev) => [...prev, tag])}
                  onRemoveTag={(tag) => setDraftTags((prev) => prev.filter((t) => t !== tag))}
                  placeholder="Ej. Negociación, Incidencia, Auditoría, Urgente..."
                />
              </div>
            </div>
          </div>

          {/* Footer creación */}
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-1.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-50 transition-colors shadow-xs text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              onClick={() => handleCreate()}
              disabled={!draftAsunto.trim() || isSaving}
              className="px-5 py-1.5 bg-amber-600 text-white font-bold rounded-lg hover:bg-amber-700 transition-colors shadow-xs text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? 'Guardando...' : '✓ Crear Interacción'}
            </button>
          </div>
        </div>
      </div>
    );
  }
  // ── END CREATION MODE ──────────────────────────────────────────────────────

  const actualizarInteraccion = (campos: Partial<Interaccion>) => {
    onUpdateInteraccion({
      ...selectedInteraccion,
      ...campos,
      descripcion: localDescripcion,
      resolucion: localResolucion,
    });
  };

  const actualizarPasosYFechaLimite = (nuevosPasos: PasoInteraccion[]) => {
    const oldMaxDate = obtenerFechaLimiteDefecto(selectedInteraccion.pasos || []);
    const newMaxDate = obtenerFechaLimiteDefecto(nuevosPasos);
    const currentFechaLimite = selectedInteraccion.fechaLimite;

    let nuevaFechaLimite = currentFechaLimite;
    if (!currentFechaLimite || currentFechaLimite === oldMaxDate) {
      nuevaFechaLimite = newMaxDate || null;
    }

    actualizarInteraccion({
      pasos: nuevosPasos,
      fechaLimite: nuevaFechaLimite,
    });
  };

  const participantIds = Array.from(
    new Set([
      ...(selectedInteraccion.contactoId ? [selectedInteraccion.contactoId] : []),
      ...(selectedInteraccion.contactoIds || []),
    ])
  ).filter(Boolean);

  const participantesList = contactos.filter((c) => c.id && participantIds.includes(c.id));

  return (
    <div
      className="fixed inset-0 md:left-16 bg-slate-900/35 backdrop-blur-[2px] z-50 flex overflow-hidden transition-opacity duration-300"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full h-full bg-white shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-transform duration-300"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex-1 min-w-0 mr-2">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              <span className="text-[10px] font-bold text-indigo-200 bg-indigo-500/20 px-2 py-0.5 rounded border border-indigo-400/20 uppercase tracking-wider">
                Interacción
              </span>
              <select
                value={selectedInteraccion.tipo}
                onChange={(e) => actualizarInteraccion({ tipo: e.target.value as any })}
                className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg py-0.5 px-2 text-xs font-bold outline-none focus:border-indigo-400 cursor-pointer"
              >
                <option value="reunion">🤝 Reunión presencial</option>
                <option value="videollamada">📹 Videollamada</option>
                <option value="llamada">📞 Llamada</option>
                <option value="email">✉️ Email</option>
                <option value="visita">🚶 Visita presencial</option>
                <option value="feria">🏢 Feria / Evento</option>
                <option value="otro">📌 Otro</option>
              </select>
              <select
                value={selectedInteraccion.estado}
                onChange={(e) => actualizarInteraccion({ estado: e.target.value as any })}
                className={`rounded-lg py-0.5 px-2 text-xs font-bold outline-none cursor-pointer border ${
                  selectedInteraccion.estado === 'completada'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}
              >
                <option value="pendiente" className="bg-slate-900 text-slate-100">⏳ Pendiente</option>
                <option value="completada" className="bg-slate-900 text-slate-100">✅ Completada</option>
              </select>
              <input
                type="date"
                value={selectedInteraccion.fecha}
                onChange={(e) => actualizarInteraccion({ fecha: e.target.value })}
                className="bg-slate-800 border border-slate-700 text-slate-100 rounded-lg py-0.5 px-2 text-xs font-semibold outline-none focus:border-indigo-400"
              />
              {selectedInteraccion.lugar && (
                <span className="text-[11px] text-indigo-200 flex items-center gap-1 bg-indigo-500/20 px-2 py-0.5 rounded-lg border border-indigo-400/20">
                  📍 {selectedInteraccion.lugar}
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-50 truncate">{selectedInteraccion.asunto}</h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasHistory && (
              <button
                type="button"
                onClick={onClose}
                title="Volver a la ficha anterior"
                className="px-2.5 py-1 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 bg-slate-800/70 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold border border-slate-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver</span>
              </button>
            )}
            <button
              onClick={onClose}
              title={hasHistory ? "Volver a la ficha anterior" : "Cerrar"}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-3.5 space-y-3 flex-1 min-h-0 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2 pb-2.5 border-b border-slate-100">
            <span className="text-[11px] text-slate-400">
              Todos los cambios se guardan automáticamente
            </span>
            <button
              onClick={() => {
                askConfirmation(
                  "¿Eliminar Interacción?",
                  `¿Estás seguro de que deseas eliminar permanentemente esta interacción con asunto "${selectedInteraccion.asunto}"? Esta acción no se puede deshacer.`,
                  () => {
                    if (guardRef) guardRef.current = null;
                    onDeleteInteraccion(selectedInteraccion.id!);
                    onClose();
                  }
                );
              }}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-50 text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-all cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Eliminar
            </button>
          </div>

          {/* Status and description */}
          <div className="space-y-3">
            {/* Lugar y Fecha Límite en rejilla 2 columnas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5">
                  <span>📍 Lugar / Ubicación</span>
                </label>
                <input
                  type="text"
                  value={selectedInteraccion.lugar || ''}
                  onChange={(e) => actualizarInteraccion({ lugar: e.target.value })}
                  placeholder="Ej: Sede central, Restaurante, Feria IFEMA..."
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">
                  ⏰ Fecha Límite de Resolución
                </label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="date"
                    value={selectedInteraccion.fechaLimite || ''}
                    onChange={(e) => {
                      const val = e.target.value || null;
                      actualizarInteraccion({ fechaLimite: val });
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs sm:text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                  />
                  {displayedPasos && displayedPasos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const defDate = obtenerFechaLimiteDefecto(displayedPasos);
                        if (defDate) {
                          actualizarInteraccion({ fechaLimite: defDate });
                        }
                      }}
                      className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-lg border border-indigo-150 transition-colors shrink-0 cursor-pointer"
                      title="Sincronizar con el plazo más largo de los pasos o compromisos"
                    >
                      Calcular
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <label className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5 pt-0.5">
                  <span>📝 Detalle o Minuta de la Interacción</span>
                </label>
                <VoiceTextControls
                  value={localDescripcion}
                  onChange={setLocalDescripcion}
                  onCommit={(val) => {
                    if (val !== selectedInteraccion.descripcion) {
                      actualizarInteraccion({ descripcion: val });
                    }
                  }}
                  fieldType="descripcion"
                />
              </div>
              <textarea
                value={localDescripcion}
                onChange={(e) => setLocalDescripcion(e.target.value)}
                onBlur={() => {
                  if (localDescripcion !== selectedInteraccion.descripcion) {
                    actualizarInteraccion({ descripcion: localDescripcion });
                  }
                }}
                rows={8}
                placeholder="Escribe la minuta, notas o detalles de la interacción..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm text-slate-800 leading-relaxed placeholder-slate-400 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none transition-all resize-y min-h-[180px] shadow-2xs font-normal"
              />
            </div>

            <div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <label className="text-xs font-bold text-slate-600 uppercase flex items-center gap-1.5 pt-0.5">
                  <span>🎯 Resolución / Conclusión final</span>
                </label>
                <VoiceTextControls
                  value={localResolucion}
                  onChange={setLocalResolucion}
                  onCommit={(val) => {
                    if (val !== (selectedInteraccion.resolucion || '')) {
                      actualizarInteraccion({ resolucion: val });
                    }
                  }}
                  fieldType="resolucion"
                />
              </div>
              <textarea
                value={localResolucion}
                onChange={(e) => setLocalResolucion(e.target.value)}
                onBlur={() => {
                  if (localResolucion !== (selectedInteraccion.resolucion || '')) {
                    actualizarInteraccion({ resolucion: localResolucion });
                  }
                }}
                rows={5}
                placeholder="Acuerdos alcanzados, conclusiones o resolución de la interacción..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm text-slate-800 leading-relaxed placeholder-slate-400 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none transition-all resize-y min-h-[120px] shadow-2xs font-normal"
              />
            </div>

            {/* Personas que intervinieron (Participantes) */}
            <div className="border-t border-slate-100 pt-4 mt-2">
              <h4 className="font-bold text-slate-800 text-xs uppercase mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5">👥 Personas que Intervinieron</span>
                <span className="text-[10px] text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded font-normal">
                  Interactivo
                </span>
              </h4>

              <div className="space-y-3">
                <div className="space-y-2">
                  {participantesList.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No hay participantes registrados para esta interacción.</p>
                  ) : (
                    participantesList.map((cont) => {
                      const empresaPrincipal = empresas.find((e) => e.id === cont.empresaId);
                      const otrasEmpresas = empresas.filter(
                        (e) => cont.empresaIds?.includes(e.id!) && e.id !== cont.empresaId
                      );

                      return (
                        <div
                          key={cont.id}
                          className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:border-indigo-400 hover:bg-white hover:shadow-sm transition-all"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                              {cont.nombre.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p
                                onClick={() => onOpenContacto?.(cont.id!)}
                                className="font-semibold text-slate-800 text-xs sm:text-sm hover:text-indigo-600 transition-colors cursor-pointer"
                              >
                                {cont.nombre}
                              </p>
                              <p className="text-[11px] text-slate-500">{cont.cargo || 'Sin cargo'}</p>

                              {/* Companies list */}
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {empresaPrincipal && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenEmpresa?.(empresaPrincipal.id!)}
                                    className="inline-flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] px-2 py-0.5 rounded font-semibold border border-indigo-150 transition-all cursor-pointer"
                                    title={`Ver ficha de ${empresaPrincipal.nombre}`}
                                  >
                                    🏢 {empresaPrincipal.nombre}
                                  </button>
                                )}
                                {otrasEmpresas.map((e) => (
                                  <button
                                    key={e.id}
                                    type="button"
                                    onClick={() => onOpenEmpresa?.(e.id!)}
                                    className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] px-2 py-0.5 rounded font-medium border border-slate-250 transition-all cursor-pointer"
                                    title={`Ver ficha de ${e.nombre}`}
                                  >
                                    🏢 {e.nombre}
                                  </button>
                                ))}
                                {!empresaPrincipal && otrasEmpresas.length === 0 && (
                                  <span className="text-[10px] text-slate-400">Sin empresa vinculada</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              if (participantIds.length <= 1) {
                                alert("La interacción debe tener al menos un participante.");
                                return;
                              }
                              askConfirmation(
                                "¿Quitar Participante?",
                                `¿Estás seguro de que deseas quitar a "${cont.nombre}" de esta interacción?`,
                                () => {
                                  const updatedContactoIds = participantIds.filter((id) => id !== cont.id);
                                  const updatedCompanies = Array.from(
                                    new Set(
                                      contactos
                                        .filter((c) => c.id && updatedContactoIds.includes(c.id))
                                        .map((c) => c.empresaId)
                                        .filter(Boolean)
                                    )
                                  );

                                  const updatedInter = {
                                    ...selectedInteraccion,
                                    contactoId: updatedContactoIds[0],
                                    contactoIds: updatedContactoIds,
                                    empresaIds: updatedCompanies,
                                  };
                                  onUpdateInteraccion(updatedInter);
                                },
                                false,
                                "Quitar"
                              );
                            }}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                            title="Quitar participante"
                          >
                            ✕
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Add participant selector */}
                <div className="flex flex-col gap-2 mt-2 bg-slate-50/50 p-2 rounded-xl border border-slate-150">
                  <label className="text-[10px] font-bold text-slate-500 uppercase ml-1">Añadir participante:</label>
                  <SearchSelect
                    placeholder="Escribe para buscar y añadir participante..."
                    value=""
                    onChange={(val) => {
                      if (!val) return;
                      if (participantIds.includes(val)) return;

                      const updatedContactoIds = [...participantIds, val];
                      const updatedCompanies = Array.from(
                        new Set([
                          ...(selectedInteraccion.empresaIds || []),
                          ...contactos
                            .filter((c) => c.id && updatedContactoIds.includes(c.id))
                            .map((c) => c.empresaId)
                            .filter(Boolean),
                        ])
                      );

                      const updatedInter = {
                        ...selectedInteraccion,
                        contactoId: updatedContactoIds[0],
                        contactoIds: updatedContactoIds,
                        empresaIds: updatedCompanies,
                      };
                      onUpdateInteraccion(updatedInter);
                    }}
                    options={contactos
                      .filter((c) => !participantIds.includes(c.id!))
                      .map((c) => {
                        const empName = empresas.find((e) => e.id === c.empresaId)?.nombre || 'Sin empresa';
                        return { value: c.id!, label: c.nombre, sublabel: empName };
                      })}
                  />
                </div>
              </div>
            </div>

            {/* Sub-steps / checklist */}
            <div>
              <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-2 mb-3">
                📋 Plan de Pasos & Compromisos
              </h4>
              <div className="space-y-2">
                {displayedPasos.map((paso, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50 gap-2"
                  >
                    {editingPasoIndex === idx ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          value={editingPasoText}
                          onChange={(e) => setEditingPasoText(e.target.value)}
                          className="flex-1 bg-white border border-slate-200 rounded-lg py-1 px-2 text-xs outline-none focus:border-indigo-500 font-medium"
                        />
                        <input
                          type="date"
                          value={editingPasoDate}
                          onChange={(e) => setEditingPasoDate(e.target.value)}
                          className="bg-white border border-slate-200 rounded-lg py-1 px-2 text-xs outline-none font-medium"
                        />
                        <button
                          onClick={() => {
                            if (editingPasoText.trim()) {
                              const updatedPasos = [...displayedPasos];
                              updatedPasos[idx] = {
                                ...paso,
                                texto: editingPasoText.trim(),
                                fecha: editingPasoDate,
                              };
                              actualizarPasosYFechaLimite(updatedPasos);
                              setEditingPasoIndex(null);
                            }
                          }}
                          className="p-1 px-2 rounded bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-bold transition-colors cursor-pointer"
                          title="Guardar"
                        >
                          Guardar
                        </button>
                        <button
                          onClick={() => setEditingPasoIndex(null)}
                          className="p-1 px-2 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 text-xs font-bold transition-colors cursor-pointer"
                          title="Cancelar"
                        >
                          X
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={paso.completado || false}
                            onChange={(e) => {
                              const updatedPasos = [...displayedPasos];
                              updatedPasos[idx] = { ...paso, completado: e.target.checked };
                              actualizarPasosYFechaLimite(updatedPasos);
                            }}
                            className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                          />
                          <span className="text-sm text-slate-700">{paso.texto}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[10px] font-bold text-slate-400 bg-white border border-slate-200 px-2 py-0.5 rounded">
                            {paso.fecha}
                          </span>
                          <button
                            onClick={() => {
                              setEditingPasoIndex(idx);
                              setEditingPasoText(paso.texto);
                              setEditingPasoDate(paso.fecha || '');
                            }}
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              askConfirmation(
                                "¿Eliminar paso?",
                                `¿Estás seguro de que deseas eliminar este paso o compromiso: "${paso.texto}"?`,
                                () => {
                                  const updatedPasos = displayedPasos.filter((_, i) => i !== idx);
                                  actualizarPasosYFechaLimite(updatedPasos);
                                },
                                true,
                                "Eliminar Paso"
                              );
                            }}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}

                {/* Add new step inline */}
                <div className="flex items-center gap-2 mt-3">
                  <input
                    type="text"
                    value={newStepText}
                    onChange={(e) => setNewStepText(e.target.value)}
                    placeholder="Compromiso o paso a realizar..."
                    className="flex-1 bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-xs outline-none focus:border-indigo-500 transition-all"
                  />
                  <input
                    type="date"
                    value={newStepDate}
                    onChange={(e) => setNewStepDate(e.target.value)}
                    className="bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-xs outline-none"
                  />
                  <button
                    onClick={() => {
                      if (newStepText.trim()) {
                        const steps = [...displayedPasos];
                        steps.push({ texto: newStepText.trim(), fecha: newStepDate, completado: false });
                        actualizarPasosYFechaLimite(steps);
                        setNewStepText('');
                      }
                    }}
                    className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Etiquetas en edición */}
            <div className="pt-2 border-t border-slate-100">
              <h4 className="font-bold text-slate-800 text-sm mb-2">🏷️ Etiquetas</h4>
              <TagInput
                tags={selectedInteraccion.tags || []}
                suggestions={allInteractionTags}
                onAddTag={(tag) => {
                  const current = selectedInteraccion.tags || [];
                  if (!current.some((t) => t.toLowerCase() === tag.toLowerCase())) {
                    actualizarInteraccion({ tags: [...current, tag] });
                  }
                }}
                onRemoveTag={(tag) => {
                  const current = selectedInteraccion.tags || [];
                  actualizarInteraccion({ tags: current.filter((t) => t !== tag) });
                }}
                placeholder="Ej. Negociación, Incidencia, Auditoría, Urgente..."
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
          <button
            onClick={() => {
              const nuevoEstado = selectedInteraccion.estado === 'pendiente' ? 'completada' : 'pendiente';
              actualizarInteraccion({ estado: nuevoEstado });
            }}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
              selectedInteraccion.estado === 'completada'
                ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                : 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700 shadow-xs'
            }`}
          >
            {selectedInteraccion.estado === 'completada' ? 'Reabrir como Pendiente' : '✓ Marcar como Completada'}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-50 transition-colors shadow-xs text-xs cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
