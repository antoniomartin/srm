import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  GitMerge,
  Loader2,
  Trash2,
  ExternalLink,
  Search,
} from 'lucide-react';
import { Contacto, Documento, Empresa, Relacion } from '../types';
import { findDuplicateEmpresaGroups } from '../utils/companyDuplicates';

interface DuplicateSuppliersPanelProps {
  empresas: Empresa[];
  contactos: Contacto[];
  documentos: Documento[];
  relaciones: Relacion[];
  onOpenEmpresa: (id: string) => void;
  onMergeEmpresas: (primaryId: string, duplicateIds: string[]) => Promise<void>;
  onDeleteEmpresa: (id: string) => Promise<void>;
  askConfirmation: (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
}

export const DuplicateSuppliersPanel: React.FC<DuplicateSuppliersPanelProps> = ({
  empresas,
  contactos,
  documentos,
  relaciones,
  onOpenEmpresa,
  onMergeEmpresas,
  onDeleteEmpresa,
  askConfirmation,
}) => {
  const [selectedPrimaryByGroup, setSelectedPrimaryByGroup] = useState<Record<string, string>>({});
  const [busyGroupKey, setBusyGroupKey] = useState<string | null>(null);
  const [filterExactOnly, setFilterExactOnly] = useState(false);

  const duplicateGroups = useMemo(() => findDuplicateEmpresaGroups(empresas), [empresas]);
  const visibleGroups = useMemo(
    () => (filterExactOnly ? duplicateGroups.filter((g) => g.severity === 'exact') : duplicateGroups),
    [duplicateGroups, filterExactOnly]
  );

  const getStats = (empId?: string) => {
    if (!empId) return { contacts: 0, docs: 0, rels: 0 };
    const contacts = contactos.filter(
      (c) => c.empresaId === empId || (c.empresaIds || []).includes(empId)
    ).length;
    const docs = documentos.filter((d) => d.empresaId === empId).length;
    const rels = relaciones.filter(
      (r) => r.fabricanteId === empId || r.distribuidorId === empId
    ).length;
    return { contacts, docs, rels };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-600 rounded-xl shrink-0 mt-0.5">
            <GitMerge className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-slate-800 text-base">
                Detector y Gestor de Proveedores Duplicados
              </h4>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  duplicateGroups.length > 0
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {duplicateGroups.length > 0
                  ? `${duplicateGroups.length} grupo${duplicateGroups.length === 1 ? '' : 's'} detectado${duplicateGroups.length === 1 ? '' : 's'}`
                  : '✓ Sin duplicados'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Detecta automáticamente proveedores repetidos por CIF/NIF, D-U-N-S, nombre normalizado, dominio web, email o teléfono, y permite fusionarlos (moviendo contactos, documentos y relaciones) o eliminarlos.
            </p>
          </div>
        </div>

        {duplicateGroups.length > 0 && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer shrink-0 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <input
              type="checkbox"
              checked={filterExactOnly}
              onChange={(e) => setFilterExactOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Solo coincidencias exactas</span>
          </label>
        )}
      </div>

      {visibleGroups.length === 0 ? (
        <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200/80 flex items-center gap-2.5 text-xs text-emerald-800 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            {duplicateGroups.length === 0
              ? 'No se han encontrado proveedores duplicados en tu base de datos.'
              : 'No hay coincidencias exactas; desmarca el filtro para revisar nombres o teléfonos similares.'}
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleGroups.map((group) => {
            const defaultPrimary =
              group.empresas
                .slice()
                .sort((a, b) => {
                  const sa = getStats(a.id);
                  const sb = getStats(b.id);
                  return sb.contacts + sb.docs + sb.rels - (sa.contacts + sa.docs + sa.rels);
                })[0]?.id || '';

            const primaryId = selectedPrimaryByGroup[group.key] || defaultPrimary;
            const duplicateIds = group.empresas
              .map((e) => e.id)
              .filter((id): id is string => Boolean(id && id !== primaryId));
            const primaryEmp = group.empresas.find((e) => e.id === primaryId);
            const isBusy = busyGroupKey === group.key;

            return (
              <div
                key={group.key}
                className={`rounded-xl border p-4 space-y-3 ${
                  group.severity === 'exact'
                    ? 'bg-amber-50/40 border-amber-200'
                    : 'bg-slate-50/60 border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                        group.severity === 'exact'
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                    >
                      {group.severity === 'exact' ? 'Coincidencia exacta' : 'Similitud'}
                    </span>
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Search className="w-3.5 h-3.5 text-slate-400" />
                      {group.reason}
                    </span>
                  </div>

                  {primaryId && duplicateIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        askConfirmation(
                          '¿Fusionar proveedores duplicados?',
                          `Se conservará "${primaryEmp?.nombre || ''}" como proveedor principal y se transferirán todos los contactos, documentos, relaciones B2B y datos faltantes desde los otros ${duplicateIds.length} registro(s), eliminando los duplicados.`,
                          async () => {
                            setBusyGroupKey(group.key);
                            try {
                              await onMergeEmpresas(primaryId, duplicateIds);
                            } finally {
                              setBusyGroupKey(null);
                            }
                          },
                          false,
                          'Fusionar en principal',
                          'Cancelar'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg shadow-xs transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <GitMerge className="w-3.5 h-3.5" />
                      )}
                      <span>Fusionar en el principal</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {group.empresas.map((emp) => {
                    const isPrimary = emp.id === primaryId;
                    const stats = getStats(emp.id);
                    return (
                      <div
                        key={emp.id}
                        className={`rounded-xl border p-3 transition-all flex flex-col justify-between gap-2 ${
                          isPrimary
                            ? 'bg-white border-indigo-400 ring-2 ring-indigo-100 shadow-xs'
                            : 'bg-white/80 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                            <input
                              type="radio"
                              name={`primary-${group.key}`}
                              checked={isPrimary}
                              onChange={() =>
                                emp.id &&
                                setSelectedPrimaryByGroup((prev) => ({ ...prev, [group.key]: emp.id! }))
                              }
                              className="mt-1 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {emp.nombre}
                                </span>
                                {isPrimary && (
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    Principal
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {[emp.nit || 'Sin CIF', emp.ciudad || 'Sin ciudad', emp.estado]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-1 flex flex-wrap gap-2">
                                <span>👥 {stats.contacts} contactos</span>
                                <span>📄 {stats.docs} docs</span>
                                <span>🔗 {stats.rels} relaciones</span>
                              </div>
                            </div>
                          </label>
                        </div>

                        <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-100">
                          {emp.id && (
                            <button
                              type="button"
                              onClick={() => onOpenEmpresa(emp.id!)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" /> Ver ficha
                            </button>
                          )}
                          {emp.id && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                askConfirmation(
                                  '¿Eliminar proveedor duplicado?',
                                  `Se eliminará permanentemente "${emp.nombre}". Si tiene contactos o documentos asociados, es recomendable usar "Fusionar en el principal" en lugar de eliminar.`,
                                  async () => {
                                    setBusyGroupKey(group.key);
                                    try {
                                      await onDeleteEmpresa(emp.id!);
                                    } finally {
                                      setBusyGroupKey(null);
                                    }
                                  },
                                  true,
                                  'Eliminar',
                                  'Cancelar'
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Borrar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
