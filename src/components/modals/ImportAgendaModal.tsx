/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  X,
  Smartphone,
  Upload,
  Check,
  AlertCircle,
  Building2,
  Phone,
  Mail,
  Briefcase,
  CheckSquare,
  Square,
  RefreshCw,
  Search,
  FileText,
  Plus,
  ChevronDown,
  Factory,
  Truck,
  Wrench,
  Package,
  Pencil,
  Linkedin,
  Sparkles,
  Trash2,
  List,
  UserCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Contacto, ContactoDatoAdicional, Empresa, EmpresaTipo } from '../../types';
import {
  isContactPickerSupported,
  pickContactsFromPhone,
  parseVCard,
  parseContactsCsv,
  findContactDuplicate,
  findBestCompanyMatch,
  mergeImportedContact,
  ParsedPhoneContact,
  DuplicateResolutionAction,
  CompanyAssignMode,
} from '../../utils/phoneAgenda';

export interface ImportAgendaResult {
  toCreate: Omit<Contacto, 'id'>[];
  toUpdate: Contacto[];
}

interface ImportAgendaModalProps {
  isOpen: boolean;
  onClose: () => void;
  empresas: Empresa[];
  existingContactos: Contacto[];
  onImport: (payload: ImportAgendaResult) => Promise<void>;
  onAddEmpresaRapida?: (nombre: string, tipo: EmpresaTipo) => Promise<string | undefined>;
}

const TELEFONO_ETIQUETAS = ['Móvil', 'Oficina', 'Directo', 'Personal', 'Otro'];
const EMAIL_ETIQUETAS = ['Trabajo', 'Personal', 'Facturación', 'Otro'];

const EMPRESA_TIPO_META: { value: EmpresaTipo; label: string; icon: React.ReactNode }[] = [
  { value: 'fabricante', label: 'Fabricante', icon: <Factory className="w-3.5 h-3.5" /> },
  { value: 'distribuidor', label: 'Distribuidor', icon: <Truck className="w-3.5 h-3.5" /> },
  { value: 'servicios', label: 'Servicios', icon: <Wrench className="w-3.5 h-3.5" /> },
  { value: 'otros', label: 'Otros', icon: <Package className="w-3.5 h-3.5" /> },
];

export const ImportAgendaModal: React.FC<ImportAgendaModalProps> = ({
  isOpen,
  onClose,
  empresas: initialEmpresas,
  existingContactos,
  onImport,
  onAddEmpresaRapida,
}) => {
  const [localEmpresas, setLocalEmpresas] = useState<Empresa[]>(initialEmpresas);
  useEffect(() => {
    setLocalEmpresas(initialEmpresas);
  }, [initialEmpresas]);

  const [parsedContacts, setParsedContacts] = useState<ParsedPhoneContact[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Empresa global opcional ('' = respetar asignación individual / sin empresa)
  const [defaultEmpresaId, setDefaultEmpresaId] = useState<string>('');
  const [isEmpresaDropdownOpen, setIsEmpresaDropdownOpen] = useState(false);
  const [empresaSearchQuery, setEmpresaSearchQuery] = useState('');
  const empresaDropdownRef = useRef<HTMLDivElement>(null);

  // Modal/formulario para creación rápida de empresa nueva
  const [showCreateEmpresaModal, setShowCreateEmpresaModal] = useState(false);
  const [newEmpresaNombre, setNewEmpresaNombre] = useState('');
  const [newEmpresaTipo, setNewEmpresaTipo] = useState<EmpresaTipo>('distribuidor');
  const [isCreatingEmpresa, setIsCreatingEmpresa] = useState(false);
  const [targetContactIndexForNewEmpresa, setTargetContactIndexForNewEmpresa] = useState<number | null>(null);

  // Filtros, vista y edición inline
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'todos' | 'nuevos' | 'duplicados' | 'sin_empresa' | 'seleccionados'>('todos');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'lista' | 'uno_a_uno'>('lista');
  const [reviewIndex, setReviewIndex] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasContactPicker = useMemo(() => isContactPickerSupported(), []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (empresaDropdownRef.current && !empresaDropdownRef.current.contains(e.target as Node)) {
        setIsEmpresaDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredEmpresas = useMemo(() => {
    const q = empresaSearchQuery.toLowerCase().trim();
    if (!q) return localEmpresas;
    return localEmpresas.filter(
      (e) =>
        e.nombre.toLowerCase().includes(q) ||
        (e.tipo && e.tipo.toLowerCase().includes(q))
    );
  }, [localEmpresas, empresaSearchQuery]);

  // Early return MUST sit after all hooks
  if (!isOpen) return null;

  const selectedDefaultEmpresa = localEmpresas.find((e) => e.id === defaultEmpresaId);

  const processLoadedContacts = (contacts: ParsedPhoneContact[]) => {
    const enriched: ParsedPhoneContact[] = contacts.map((c) => {
      const dup = findContactDuplicate(c, existingContactos);
      const matchedEmp = findBestCompanyMatch(c, localEmpresas);

      let companyMode: CompanyAssignMode = 'none';
      let assignedEmpresaId = '';
      if (matchedEmp?.id) {
        companyMode = 'existing';
        assignedEmpresaId = matchedEmp.id;
      } else if (c.empresaNombre && c.empresaNombre.trim()) {
        companyMode = 'auto_create';
      }

      return {
        ...c,
        isDuplicate: Boolean(dup),
        duplicateMatch: dup
          ? {
              existingId: dup.existing.id || '',
              existingNombre: dup.existing.nombre,
              reason: dup.reason,
            }
          : null,
        duplicateAction: dup ? 'skip' : undefined,
        assignedEmpresaId,
        companyMode,
        newCompanyTipo: 'otros',
        selected: false,
      };
    });
    setEditingIndex(null);
    setViewMode('lista');
    setReviewIndex(0);
    setParsedContacts(enriched);
  };

  // 1. Selector Nativo del Teléfono (Móvil)
  const handleOpenPhonePicker = async () => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const contacts = await pickContactsFromPhone();
      if (contacts.length > 0) {
        processLoadedContacts(contacts);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al acceder a la agenda del dispositivo.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Subida de archivo vCard (.vcf) o CSV (LinkedIn / Google Contacts)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setIsLoading(true);

    const fileName = file.name.toLowerCase();
    const isCsv = fileName.endsWith('.csv') || file.type.includes('csv');

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = (event.target?.result as string) || '';
        const contacts = isCsv ? parseContactsCsv(text) : parseVCard(text);
        if (contacts.length === 0) {
          setErrorMsg(
            isCsv
              ? 'No se encontraron contactos válidos en el CSV. Asegúrate de que incluya cabeceras de LinkedIn (Connections.csv), Google Contacts o Nombre/Email/Teléfono.'
              : 'No se encontraron contactos válidos en el archivo .vcf.'
          );
        } else {
          processLoadedContacts(contacts);
        }
      } catch (err: any) {
        setErrorMsg('Error al leer el archivo: ' + (err.message || 'Formato no reconocido.'));
      } finally {
        setIsLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };

    reader.onerror = () => {
      setErrorMsg('Error al leer el archivo desde el dispositivo.');
      setIsLoading(false);
    };

    reader.readAsText(file);
  };

  const updateContactAt = (index: number, patch: Partial<ParsedPhoneContact>) => {
    setParsedContacts((prev) => {
      const next = [...prev];
      const updated = { ...next[index], ...patch };
      // Re-evaluar duplicado si el usuario editó nombre, email o teléfono
      if (
        patch.nombre !== undefined ||
        patch.email !== undefined ||
        patch.telefono !== undefined ||
        patch.emailsAdicionales !== undefined ||
        patch.telefonosAdicionales !== undefined
      ) {
        const dup = findContactDuplicate(updated, existingContactos);
        updated.isDuplicate = Boolean(dup);
        updated.duplicateMatch = dup
          ? {
              existingId: dup.existing.id || '',
              existingNombre: dup.existing.nombre,
              reason: dup.reason,
            }
          : null;
        if (!dup) {
          updated.duplicateAction = undefined;
        } else if (!updated.duplicateAction) {
          updated.duplicateAction = updated.selected ? 'merge' : 'skip';
        }
      }
      next[index] = updated;
      return next;
    });
  };

  const syncDuplicateSelection = (
    contact: ParsedPhoneContact,
    select: boolean
  ): ParsedPhoneContact => {
    if (!contact.isDuplicate) return { ...contact, selected: select };
    return {
      ...contact,
      selected: select,
      duplicateAction: select
        ? contact.duplicateAction === 'skip' || !contact.duplicateAction
          ? 'merge'
          : contact.duplicateAction
        : 'skip',
    };
  };

  const setContactSelection = (index: number, select: boolean) => {
    const current = parsedContacts[index];
    if (!current) return;
    if (current.isDuplicate) {
      updateContactAt(index, {
        selected: select,
        duplicateAction: select
          ? current.duplicateAction === 'skip' || !current.duplicateAction
            ? 'merge'
            : current.duplicateAction
          : 'skip',
      });
    } else {
      updateContactAt(index, { selected: select });
    }
  };

  const toggleContactSelection = (index: number) => {
    const current = parsedContacts[index];
    if (!current) return;
    setContactSelection(index, !current.selected);
  };

  const handleDuplicateActionChange = (index: number, action: DuplicateResolutionAction) => {
    updateContactAt(index, {
      duplicateAction: action,
      selected: action !== 'skip',
    });
  };

  const handleApplyDuplicateActionToAll = (action: DuplicateResolutionAction) => {
    setParsedContacts((prev) =>
      prev.map((c) => {
        if (!c.isDuplicate) return c;
        return {
          ...c,
          duplicateAction: action,
          selected: action !== 'skip',
        };
      })
    );
  };

  const handleRowCompanySelect = (index: number, val: string) => {
    if (val === '__none__') {
      updateContactAt(index, { companyMode: 'none', assignedEmpresaId: '' });
    } else if (val === '__auto_create__') {
      updateContactAt(index, { companyMode: 'auto_create', assignedEmpresaId: '' });
    } else {
      updateContactAt(index, { companyMode: 'existing', assignedEmpresaId: val });
    }
  };

  const handleSelectAll = (select: boolean) => {
    setParsedContacts((prev) => prev.map((c) => syncDuplicateSelection(c, select)));
  };

  const handleToggleSelectIndices = (indices: number[], select: boolean) => {
    const indexSet = new Set(indices);
    setParsedContacts((prev) =>
      prev.map((c, idx) => (indexSet.has(idx) ? syncDuplicateSelection(c, select) : c))
    );
  };

  const handleSelectOnlyNew = () => {
    setParsedContacts((prev) =>
      prev.map((c) => (c.isDuplicate ? { ...c, selected: false, duplicateAction: 'skip' } : { ...c, selected: true }))
    );
  };

  // Creación rápida de empresa nueva
  const handleCreateNewEmpresa = async (nombreToCreate?: string, tipoToCreate?: EmpresaTipo) => {
    const name = (nombreToCreate || newEmpresaNombre).trim();
    const tipo = tipoToCreate || newEmpresaTipo;
    if (!name) return;

    if (!onAddEmpresaRapida) {
      setErrorMsg('La función para crear empresas no está disponible.');
      return;
    }

    setIsCreatingEmpresa(true);
    setErrorMsg(null);

    try {
      const newId = await onAddEmpresaRapida(name, tipo);
      if (newId) {
        const createdEmpresa: Empresa = {
          id: newId,
          nombre: name,
          tipo,
          estado: 'prospecto',
          nit: '',
          direccion: '',
          cp: '',
          ciudad: '',
          provincia: '',
          pais: 'España',
          telefono: '',
          email: '',
          web: '',
          notas: 'Creada durante importación de contactos.',
          tags: ['Importado'],
          esTambien: [],
          fecha_creacion: new Date().toISOString(),
        };

        setLocalEmpresas((prev) => [...prev, createdEmpresa]);

        if (targetContactIndexForNewEmpresa !== null) {
          // Asignar al contacto objetivo y a otros que compartan exactamente ese nombre de empresa
          const targetLower = name.toLowerCase();
          setParsedContacts((prev) =>
            prev.map((c, idx) => {
              if (
                idx === targetContactIndexForNewEmpresa ||
                (c.empresaNombre && c.empresaNombre.trim().toLowerCase() === targetLower && c.companyMode !== 'existing')
              ) {
                return { ...c, assignedEmpresaId: newId, companyMode: 'existing' };
              }
              return c;
            })
          );
          setTargetContactIndexForNewEmpresa(null);
        } else {
          setDefaultEmpresaId(newId);
        }

        setNewEmpresaNombre('');
        setShowCreateEmpresaModal(false);
        setIsEmpresaDropdownOpen(false);
        setEmpresaSearchQuery('');
      }
    } catch (err: any) {
      setErrorMsg('Error al crear la nueva empresa: ' + (err.message || ''));
    } finally {
      setIsCreatingEmpresa(false);
    }
  };

  // Contadores
  const duplicateCount = parsedContacts.filter((c) => c.isDuplicate).length;
  const newCount = parsedContacts.filter((c) => !c.isDuplicate).length;
  const noCompanyCount = parsedContacts.filter(
    (c) => !defaultEmpresaId && (c.companyMode === 'none' || (!c.assignedEmpresaId && !c.empresaNombre))
  ).length;

  const willCreateCount = parsedContacts.filter(
    (c) => c.selected && (!c.isDuplicate || c.duplicateAction === 'create_new')
  ).length;
  const willUpdateCount = parsedContacts.filter(
    (c) => c.selected && c.isDuplicate && (c.duplicateAction === 'merge' || c.duplicateAction === 'overwrite')
  ).length;
  const activeTotalCount = willCreateCount + willUpdateCount;

  const filteredContacts = parsedContacts
    .map((contact, index) => ({ contact, originalIndex: index }))
    .filter(({ contact }) => {
      if (filterMode === 'nuevos' && contact.isDuplicate) return false;
      if (filterMode === 'duplicados' && !contact.isDuplicate) return false;
      if (
        filterMode === 'sin_empresa' &&
        (defaultEmpresaId || contact.companyMode === 'existing' || (contact.companyMode === 'auto_create' && contact.empresaNombre))
      ) {
        return false;
      }
      if (filterMode === 'seleccionados' && !contact.selected) return false;

      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        contact.nombre.toLowerCase().includes(q) ||
        (contact.cargo && contact.cargo.toLowerCase().includes(q)) ||
        (contact.telefono && contact.telefono.toLowerCase().includes(q)) ||
        (contact.email && contact.email.toLowerCase().includes(q)) ||
        (contact.empresaNombre && contact.empresaNombre.toLowerCase().includes(q))
      );
    });

  const visibleIndices = filteredContacts.map((f) => f.originalIndex);
  const allVisibleSelected =
    filteredContacts.length > 0 && filteredContacts.every(({ contact }) => !!contact.selected);
  const someVisibleSelected = filteredContacts.some(({ contact }) => !!contact.selected);

  const safeReviewIndex =
    parsedContacts.length > 0 ? Math.min(reviewIndex, parsedContacts.length - 1) : 0;
  const currentReviewContact = parsedContacts[safeReviewIndex];

  const getCompanySelectValue = (contact: ParsedPhoneContact) =>
    contact.companyMode === 'existing' && contact.assignedEmpresaId
      ? contact.assignedEmpresaId
      : contact.companyMode === 'auto_create' && contact.empresaNombre
      ? '__auto_create__'
      : '__none__';

  const renderCompanyAndDuplicateControls = (
    contact: ParsedPhoneContact,
    targetIndex: number
  ) => {
    const companySelectValue = getCompanySelectValue(contact);
    return (
      <>
        {contact.isDuplicate && (
          <select
            value={contact.duplicateAction || 'skip'}
            onChange={(e) =>
              handleDuplicateActionChange(
                targetIndex,
                e.target.value as DuplicateResolutionAction
              )
            }
            title="Qué hacer con este contacto repetido"
            className={`border rounded-lg px-2 py-1 text-[11px] font-bold focus:outline-none cursor-pointer ${
              contact.duplicateAction === 'skip'
                ? 'bg-slate-100 border-slate-200 text-slate-500'
                : contact.duplicateAction === 'overwrite'
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-indigo-50 border-indigo-300 text-indigo-800'
            }`}
          >
            <option value="skip">Omitir duplicado</option>
            <option value="merge">Fusionar (completar)</option>
            <option value="overwrite">Sobrescribir</option>
            <option value="create_new">Crear como nuevo</option>
          </select>
        )}

        {!defaultEmpresaId && (
          <div className="flex items-center gap-1">
            <select
              value={companySelectValue}
              onChange={(e) => handleRowCompanySelect(targetIndex, e.target.value)}
              title="Empresa asignada"
              className={`bg-white border rounded-lg px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-indigo-500 cursor-pointer max-w-[210px] truncate ${
                companySelectValue === '__auto_create__'
                  ? 'border-emerald-300 bg-emerald-50/60 text-emerald-800'
                  : companySelectValue === '__none__'
                  ? 'border-slate-200 text-slate-500'
                  : 'border-indigo-200 text-slate-800'
              }`}
            >
              <option value="__none__">Sin empresa asignada</option>
              {contact.empresaNombre && (
                <option value="__auto_create__">
                  ✨ Crear «{contact.empresaNombre}»
                </option>
              )}
              {localEmpresas.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nombre} ({emp.tipo})
                </option>
              ))}
            </select>

            {companySelectValue === '__auto_create__' && (
              <select
                value={contact.newCompanyTipo || 'otros'}
                onChange={(e) =>
                  updateContactAt(targetIndex, {
                    newCompanyTipo: e.target.value as EmpresaTipo,
                  })
                }
                title="Tipo para la nueva empresa"
                className="bg-emerald-50 border border-emerald-200 rounded-lg px-1.5 py-1 text-[10px] font-bold text-emerald-800 cursor-pointer"
              >
                <option value="fabricante">Fabricante</option>
                <option value="distribuidor">Distribuidor</option>
                <option value="servicios">Servicios</option>
                <option value="otros">Otros</option>
              </select>
            )}

            {onAddEmpresaRapida && (
              <button
                type="button"
                onClick={() => {
                  setNewEmpresaNombre(contact.empresaNombre || '');
                  setTargetContactIndexForNewEmpresa(targetIndex);
                  setShowCreateEmpresaModal(true);
                }}
                title="Crear empresa manualmente ahora"
                className="p-1 bg-white hover:bg-indigo-50 text-indigo-600 border border-slate-200 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </>
    );
  };

  const renderContactEditFields = (
    contact: ParsedPhoneContact,
    targetIndex: number,
    showCloseButton: boolean
  ) => {
    const extraTels = contact.telefonosAdicionales || [];
    const extraMails = contact.emailsAdicionales || [];
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <span className="text-[11px] font-bold text-indigo-900 uppercase flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
            Editar datos antes de importar
          </span>
          {showCloseButton && (
            <button
              type="button"
              onClick={() => setEditingIndex(null)}
              className="text-[11px] font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Cerrar editor
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Nombre completo
            </label>
            <input
              type="text"
              value={contact.nombre}
              onChange={(e) => updateContactAt(targetIndex, { nombre: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Cargo / Puesto
            </label>
            <input
              type="text"
              value={contact.cargo || ''}
              onChange={(e) => updateContactAt(targetIndex, { cargo: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Nombre empresa detectada
            </label>
            <input
              type="text"
              value={contact.empresaNombre || ''}
              onChange={(e) => updateContactAt(targetIndex, { empresaNombre: e.target.value })}
              placeholder="Si no existe puedes crearla o dejar vacío"
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Teléfono principal
            </label>
            <input
              type="text"
              value={contact.telefono || ''}
              onChange={(e) => updateContactAt(targetIndex, { telefono: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Email principal
            </label>
            <input
              type="email"
              value={contact.email || ''}
              onChange={(e) => updateContactAt(targetIndex, { email: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Cumpleaños
            </label>
            <input
              type="date"
              value={contact.cumpleanos || ''}
              onChange={(e) => updateContactAt(targetIndex, { cumpleanos: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Perfil de LinkedIn / URL
            </label>
            <input
              type="text"
              value={contact.linkedin || ''}
              onChange={(e) => updateContactAt(targetIndex, { linkedin: e.target.value })}
              placeholder="https://linkedin.com/in/..."
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Notas
            </label>
            <input
              type="text"
              value={contact.notas || ''}
              onChange={(e) => updateContactAt(targetIndex, { notas: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>
        </div>

        {/* Teléfonos y Emails adicionales editables */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Teléfonos adicionales</span>
              <button
                type="button"
                onClick={() => {
                  const next: ContactoDatoAdicional[] = [
                    ...extraTels,
                    { id: `tel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, etiqueta: 'Oficina', valor: '' },
                  ];
                  updateContactAt(targetIndex, { telefonosAdicionales: next });
                }}
                className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                + Añadir teléfono
              </button>
            </div>
            {extraTels.map((t, tIdx) => (
              <div key={t.id || tIdx} className="flex items-center gap-1">
                <select
                  value={TELEFONO_ETIQUETAS.includes(t.etiqueta) ? t.etiqueta : 'Otro'}
                  onChange={(e) => {
                    const next = extraTels.map((item, i) => (i === tIdx ? { ...item, etiqueta: e.target.value } : item));
                    updateContactAt(targetIndex, { telefonosAdicionales: next });
                  }}
                  className="w-20 bg-slate-50 border border-slate-200 rounded-lg py-1 px-1 text-[11px]"
                >
                  {TELEFONO_ETIQUETAS.map((lbl) => (
                    <option key={lbl} value={lbl}>{lbl}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={t.valor}
                  onChange={(e) => {
                    const next = extraTels.map((item, i) => (i === tIdx ? { ...item, valor: e.target.value } : item));
                    updateContactAt(targetIndex, { telefonosAdicionales: next });
                  }}
                  placeholder="Número..."
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = extraTels.filter((_, i) => i !== tIdx);
                    updateContactAt(targetIndex, { telefonosAdicionales: next });
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 uppercase">Emails adicionales</span>
              <button
                type="button"
                onClick={() => {
                  const next: ContactoDatoAdicional[] = [
                    ...extraMails,
                    { id: `mail_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, etiqueta: 'Personal', valor: '' },
                  ];
                  updateContactAt(targetIndex, { emailsAdicionales: next });
                }}
                className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                + Añadir email
              </button>
            </div>
            {extraMails.map((m, mIdx) => (
              <div key={m.id || mIdx} className="flex items-center gap-1">
                <select
                  value={EMAIL_ETIQUETAS.includes(m.etiqueta) ? m.etiqueta : 'Otro'}
                  onChange={(e) => {
                    const next = extraMails.map((item, i) => (i === mIdx ? { ...item, etiqueta: e.target.value } : item));
                    updateContactAt(targetIndex, { emailsAdicionales: next });
                  }}
                  className="w-20 bg-slate-50 border border-slate-200 rounded-lg py-1 px-1 text-[11px]"
                >
                  {EMAIL_ETIQUETAS.map((lbl) => (
                    <option key={lbl} value={lbl}>{lbl}</option>
                  ))}
                </select>
                <input
                  type="email"
                  value={m.valor}
                  onChange={(e) => {
                    const next = extraMails.map((item, i) => (i === mIdx ? { ...item, valor: e.target.value } : item));
                    updateContactAt(targetIndex, { emailsAdicionales: next });
                  }}
                  placeholder="Correo..."
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = extraMails.filter((_, i) => i !== mIdx);
                    updateContactAt(targetIndex, { emailsAdicionales: next });
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // Confirmar e importar al SRM
  const handleConfirmImport = async () => {
    const selectedItems = parsedContacts.filter(
      (c) => c.selected && (!c.isDuplicate || (c.duplicateAction && c.duplicateAction !== 'skip'))
    );
    if (selectedItems.length === 0) return;

    setIsSaving(true);
    setErrorMsg(null);

    try {
      // 1. Crear automáticamente empresas nuevas marcadas como 'auto_create' (agrupadas por nombre)
      const createdEmpMap = new Map<string, string>();
      if (onAddEmpresaRapida && !defaultEmpresaId) {
        const pendingCompanies = new Map<string, { name: string; tipo: EmpresaTipo }>();
        for (const item of selectedItems) {
          if (item.companyMode === 'auto_create' && item.empresaNombre?.trim()) {
            const rawName = item.empresaNombre.trim();
            const key = rawName.toLowerCase();
            const existing = localEmpresas.find((e) => e.nombre.trim().toLowerCase() === key);
            if (existing?.id) {
              createdEmpMap.set(key, existing.id);
            } else if (!pendingCompanies.has(key)) {
              pendingCompanies.set(key, { name: rawName, tipo: item.newCompanyTipo || 'otros' });
            }
          }
        }

        for (const [key, info] of pendingCompanies.entries()) {
          const newEmpId = await onAddEmpresaRapida(info.name, info.tipo);
          if (newEmpId) {
            createdEmpMap.set(key, newEmpId);
          }
        }
      }

      const resolveEmpresaId = (item: ParsedPhoneContact): string => {
        if (defaultEmpresaId) return defaultEmpresaId;
        if (item.companyMode === 'none') return '';
        if (item.companyMode === 'existing' && item.assignedEmpresaId) {
          return item.assignedEmpresaId;
        }
        if (item.companyMode === 'auto_create' && item.empresaNombre?.trim()) {
          return createdEmpMap.get(item.empresaNombre.trim().toLowerCase()) || '';
        }
        return item.assignedEmpresaId || '';
      };

      const toCreate: Omit<Contacto, 'id'>[] = [];
      const toUpdate: Contacto[] = [];

      for (const item of selectedItems) {
        const resolvedEmpId = resolveEmpresaId(item);
        const cleanExtraPhones = (item.telefonosAdicionales || []).filter((t) => t.valor?.trim());
        const cleanExtraEmails = (item.emailsAdicionales || []).filter((e) => e.valor?.trim());

        if (
          item.isDuplicate &&
          item.duplicateMatch?.existingId &&
          (item.duplicateAction === 'merge' || item.duplicateAction === 'overwrite')
        ) {
          const existing = existingContactos.find((c) => c.id === item.duplicateMatch?.existingId);
          if (existing) {
            toUpdate.push(mergeImportedContact(existing, item, item.duplicateAction, resolvedEmpId));
            continue;
          }
        }

        const sourceTag =
          item.source === 'linkedin'
            ? 'LinkedIn'
            : item.source === 'vcard'
            ? 'vCard'
            : item.source === 'csv'
            ? 'CSV'
            : 'Agenda';

        const defaultNote =
          item.empresaNombre && !resolvedEmpId
            ? `Empresa indicada al importar: ${item.empresaNombre}`
            : `Importado desde ${sourceTag}.`;

        toCreate.push({
          nombre: (item.nombre || 'Contacto Importado').trim(),
          empresaId: resolvedEmpId,
          cargo: (item.cargo || '').trim(),
          reportaA: null,
          telefono: (item.telefono || '').trim(),
          ...(cleanExtraPhones.length > 0 ? { telefonosAdicionales: cleanExtraPhones } : {}),
          email: (item.email || '').trim(),
          ...(cleanExtraEmails.length > 0 ? { emailsAdicionales: cleanExtraEmails } : {}),
          linkedin: (item.linkedin || '').trim(),
          ...(item.cumpleanos ? { cumpleanos: item.cumpleanos } : {}),
          foto: '',
          notas: (item.notas || '').trim() || defaultNote,
          notasHistorial: [],
          tags: [sourceTag],
          estado: 'activo',
          fecha_creacion: new Date().toISOString(),
        });
      }

      await onImport({ toCreate, toUpdate });
      onClose();
    } catch (err: any) {
      setErrorMsg('Error al guardar los contactos importados: ' + (err.message || ''));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-5 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Importar Contactos (vCard, LinkedIn, Agenda)
              </h3>
              <p className="text-xs text-slate-500">
                {parsedContacts.length > 0
                  ? `${parsedContacts.length} contactos detectados · ${newCount} nuevos · ${duplicateCount} repetidos`
                  : 'Importa archivos .vcf (vCard), .csv de LinkedIn / Google Contacts o desde tu móvil'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error */}
        {errorMsg && (
          <div className="mx-5 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2.5 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMsg}</div>
          </div>
        )}

        {/* Cuerpo */}
        <div className="p-5 flex-1 min-h-0 overflow-y-auto space-y-4">
          {parsedContacts.length === 0 ? (
            /* PASO 1: Selección del origen */
            <div className="py-4 space-y-5 max-w-2xl mx-auto">
              {hasContactPicker && (
                <div className="p-5 bg-gradient-to-br from-indigo-50/60 to-purple-50/60 border border-indigo-100 rounded-2xl text-center space-y-3">
                  <div className="w-11 h-11 mx-auto bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-md shadow-indigo-200">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Abrir Agenda de este Teléfono</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Selecciona directamente los contactos guardados en tu dispositivo móvil.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenPhonePicker}
                    disabled={isLoading}
                    className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-100 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                    <span>{isLoading ? 'Abriendo agenda...' : 'Seleccionar Contactos del Móvil'}</span>
                  </button>
                </div>
              )}

              <div className="p-6 border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-2xl text-center space-y-3 transition-colors bg-slate-50/50">
                <div className="w-12 h-12 mx-auto bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Subir archivo vCard (.vcf) o CSV de LinkedIn / Google Contacts
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
                    Podrás revisar, editar cada campo, decidir qué hacer con los duplicados y elegir si crear las empresas nuevas o importar contactos sin empresa.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer">
                  <FileText className="w-4 h-4" />
                  <span>Seleccionar archivo .vcf o .csv</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".vcf,.vcard,.csv,text/vcard,text/csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <div className="pt-3 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left text-[11px] text-slate-600">
                  <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                    <p className="font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                      <Linkedin className="w-3.5 h-3.5 text-blue-600" /> Cómo exportar desde LinkedIn
                    </p>
                    <p className="text-slate-500 leading-relaxed">
                      En LinkedIn ve a <strong>Configuración y privacidad → Privacidad de datos → Obtener una copia de tus datos</strong>, marca <strong>Contactos</strong> y sube aquí el archivo <code className="bg-slate-100 px-1 rounded">Connections.csv</code>.
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                    <p className="font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                      <Smartphone className="w-3.5 h-3.5 text-indigo-600" /> Desde móvil / Google / Apple
                    </p>
                    <p className="text-slate-500 leading-relaxed">
                      Exporta tus contactos como <strong>vCard (.vcf)</strong> (conserva todos los teléfonos, emails y cumpleaños) o como <strong>CSV de Google Contacts</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* PASO 2: Revisión completa, edición inline, resolución de duplicados y empresas */
            <div className="space-y-3">
              {/* Barra superior: Empresa global opcional + acciones masivas */}
              <div className="p-3.5 bg-gradient-to-r from-slate-50 to-indigo-50/30 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex-1 relative" ref={empresaDropdownRef}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Empresa por defecto (opcional):</span>
                      </label>
                      {onAddEmpresaRapida && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetContactIndexForNewEmpresa(null);
                            setNewEmpresaNombre('');
                            setShowCreateEmpresaModal(true);
                          }}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Añadir nueva empresa</span>
                        </button>
                      )}
                    </div>

                    <div
                      onClick={() => setIsEmpresaDropdownOpen((prev) => !prev)}
                      className={`flex items-center justify-between px-3 py-2 bg-white border rounded-xl text-xs font-semibold cursor-pointer shadow-2xs transition-all ${
                        isEmpresaDropdownOpen ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {selectedDefaultEmpresa ? (
                          <>
                            <Building2 className="w-4 h-4 text-indigo-500 shrink-0" />
                            <span className="text-slate-900 font-bold truncate">
                              Forzar todos a: {selectedDefaultEmpresa.nombre}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 capitalize shrink-0">
                              {selectedDefaultEmpresa.tipo}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-600">
                            ✨ Automático por fila (coincidencia SRM, crear empresa o dejar sin empresa)
                          </span>
                        )}
                      </div>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isEmpresaDropdownOpen ? 'rotate-180' : ''}`} />
                    </div>

                    {isEmpresaDropdownOpen && (
                      <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden text-xs">
                        <div className="p-2 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2">
                          <Search className="w-4 h-4 text-slate-400 shrink-0" />
                          <input
                            type="text"
                            value={empresaSearchQuery}
                            onChange={(e) => setEmpresaSearchQuery(e.target.value)}
                            placeholder="Buscar empresa..."
                            autoFocus
                            className="w-full bg-transparent border-none outline-none text-xs font-medium text-slate-800 placeholder-slate-400"
                          />
                        </div>
                        <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                          <div
                            onClick={() => {
                              setDefaultEmpresaId('');
                              setIsEmpresaDropdownOpen(false);
                            }}
                            className={`px-3 py-2 cursor-pointer flex items-center justify-between ${
                              !defaultEmpresaId ? 'bg-indigo-50/70 text-indigo-700 font-bold' : 'hover:bg-slate-50 text-slate-600'
                            }`}
                          >
                            <span>Configuración individual por cada contacto (recomendado)</span>
                            {!defaultEmpresaId && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                          </div>
                          {filteredEmpresas.map((emp) => (
                            <div
                              key={emp.id}
                              onClick={() => {
                                setDefaultEmpresaId(emp.id!);
                                setIsEmpresaDropdownOpen(false);
                                setEmpresaSearchQuery('');
                              }}
                              className={`px-3 py-2 cursor-pointer flex items-center justify-between ${
                                emp.id === defaultEmpresaId ? 'bg-indigo-50/70 text-indigo-700 font-bold' : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <span className="truncate">{emp.nombre}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 capitalize">
                                {emp.tipo}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Selector de vista y resumen */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-end">
                    <div className="inline-flex items-center bg-white border border-slate-200 p-0.5 rounded-xl shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setViewMode('lista')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          viewMode === 'lista'
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>Vista lista</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('uno_a_uno')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          viewMode === 'uno_a_uno'
                            ? 'bg-indigo-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Revisar uno a uno</span>
                      </button>
                    </div>
                    <span className="text-xs font-bold text-slate-700 bg-white px-2.5 py-2 border border-slate-200 rounded-xl">
                      {activeTotalCount} / {parsedContacts.length} marcados
                    </span>
                  </div>
                </div>

                {/* Barra global para duplicados si existen */}
                {duplicateCount > 0 && (
                  <div className="pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-800 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                      <span>{duplicateCount} contacto{duplicateCount !== 1 ? 's' : ''} ya existe{duplicateCount !== 1 ? 'n' : ''} en tu SRM — acción masiva:</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApplyDuplicateActionToAll('skip')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                      >
                        Omitir todos
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyDuplicateActionToAll('merge')}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-[11px] cursor-pointer"
                      >
                        Fusionar / completar todos
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyDuplicateActionToAll('overwrite')}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] cursor-pointer"
                      >
                        Sobrescribir todos
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyDuplicateActionToAll('create_new')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-semibold text-[11px] cursor-pointer"
                      >
                        Crear copias
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {viewMode === 'uno_a_uno' && currentReviewContact ? (
                /* MODO REVISIÓN UNO A UNO */
                <div className="border border-indigo-200 bg-indigo-50/20 rounded-2xl p-4 space-y-4">
                  {/* Cabecera de progreso y navegación */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold text-indigo-900 bg-indigo-100 px-2.5 py-1 rounded-lg">
                        Contacto {safeReviewIndex + 1} de {parsedContacts.length}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                          currentReviewContact.selected
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {currentReviewContact.selected ? 'Incluido para importar' : 'Omitido (no se importará)'}
                      </span>
                      {currentReviewContact.source && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white text-slate-500 border border-slate-200">
                          {currentReviewContact.source === 'linkedin'
                            ? 'LinkedIn'
                            : currentReviewContact.source === 'vcard'
                            ? 'vCard'
                            : currentReviewContact.source === 'phone'
                            ? 'Móvil'
                            : 'CSV'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReviewIndex(Math.max(0, safeReviewIndex - 1))}
                        disabled={safeReviewIndex === 0}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          safeReviewIndex === 0
                            ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Anterior</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReviewIndex(Math.min(parsedContacts.length - 1, safeReviewIndex + 1))
                        }
                        disabled={safeReviewIndex >= parsedContacts.length - 1}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          safeReviewIndex >= parsedContacts.length - 1
                            ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <span>Siguiente</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Barra de progreso visual */}
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-200"
                      style={{
                        width: `${Math.round(((safeReviewIndex + 1) / parsedContacts.length) * 100)}%`,
                      }}
                    />
                  </div>

                  {/* Aviso de duplicado + Controles de empresa/duplicado */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white p-3 rounded-xl border border-slate-200">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!!currentReviewContact.selected}
                        onChange={() => toggleContactSelection(safeReviewIndex)}
                        className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        {currentReviewContact.nombre || 'Sin nombre'}
                      </span>
                      {currentReviewContact.isDuplicate && currentReviewContact.duplicateMatch && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          ⚠️ Coincide con «{currentReviewContact.duplicateMatch.existingNombre}» ({currentReviewContact.duplicateMatch.reason})
                        </span>
                      )}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderCompanyAndDuplicateControls(currentReviewContact, safeReviewIndex)}
                    </div>
                  </div>

                  {/* Formulario completo editable */}
                  <div className="p-3.5 bg-white border border-indigo-200 rounded-xl shadow-xs">
                    {renderContactEditFields(currentReviewContact, safeReviewIndex, false)}
                  </div>

                  {/* Acciones rápidas de revisión */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setViewMode('lista')}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Volver a vista lista
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setContactSelection(safeReviewIndex, false);
                          if (safeReviewIndex < parsedContacts.length - 1) {
                            setReviewIndex(safeReviewIndex + 1);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>
                          {safeReviewIndex < parsedContacts.length - 1
                            ? 'Omitir y siguiente'
                            : 'Omitir'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContactSelection(safeReviewIndex, true);
                          if (safeReviewIndex < parsedContacts.length - 1) {
                            setReviewIndex(safeReviewIndex + 1);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {safeReviewIndex < parsedContacts.length - 1
                            ? 'Incluir y siguiente'
                            : 'Incluir'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Filtros y buscador */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Filtrar por nombre, cargo, teléfono, email o empresa..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                      {(
                        [
                          { id: 'todos', label: `Todos (${parsedContacts.length})` },
                          { id: 'nuevos', label: `Nuevos (${newCount})` },
                          { id: 'duplicados', label: `Repetidos (${duplicateCount})` },
                          { id: 'sin_empresa', label: `Sin empresa (${noCompanyCount})` },
                          { id: 'seleccionados', label: `Activos (${activeTotalCount})` },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setFilterMode(mode.id)}
                          className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                            filterMode === mode.id ? 'bg-white text-indigo-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lista editable de contactos */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    {/* Cabecera con casilla de selección masiva */}
                    {filteredContacts.length > 0 && (
                      <div className="bg-slate-50 border-b border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            ref={(el) => {
                              if (el) {
                                el.indeterminate = someVisibleSelected && !allVisibleSelected;
                              }
                            }}
                            onChange={(e) =>
                              handleToggleSelectIndices(visibleIndices, e.target.checked)
                            }
                            className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                          />
                          <span className="font-bold text-slate-700">
                            Seleccionar / deseleccionar todos{' '}
                            {filteredContacts.length !== parsedContacts.length
                              ? `(${filteredContacts.length} visibles)`
                              : `(${parsedContacts.length})`}
                          </span>
                        </label>
                        <div className="flex items-center gap-2">
                          {duplicateCount > 0 && newCount > 0 && (
                            <button
                              type="button"
                              onClick={handleSelectOnlyNew}
                              className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-bold text-slate-600 transition-colors cursor-pointer"
                            >
                              Solo nuevos ({newCount})
                            </button>
                          )}
                          <span className="text-[11px] font-semibold text-slate-500">
                            {activeTotalCount} seleccionados
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                      {filteredContacts.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-400">
                          No hay contactos que coincidan con el filtro.
                        </div>
                      ) : (
                        filteredContacts.map(({ contact, originalIndex }) => {
                          const isEditing = editingIndex === originalIndex;
                          const extraTels = contact.telefonosAdicionales || [];
                          const extraMails = contact.emailsAdicionales || [];

                          return (
                            <div
                              key={originalIndex}
                              className={`p-3 text-xs transition-colors ${
                                contact.selected ? 'bg-indigo-50/25' : 'bg-slate-50/40 opacity-85'
                              }`}
                            >
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                                {/* Checkbox + Datos principales */}
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  <input
                                    type="checkbox"
                                    checked={!!contact.selected}
                                    onChange={() => toggleContactSelection(originalIndex)}
                                    className="w-4 h-4 mt-0.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span
                                        onClick={() => toggleContactSelection(originalIndex)}
                                        className="font-bold text-slate-900 cursor-pointer hover:text-indigo-700"
                                      >
                                        {contact.nombre}
                                      </span>
                                      {contact.source && (
                                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                                          {contact.source === 'linkedin'
                                            ? 'LinkedIn'
                                            : contact.source === 'vcard'
                                            ? 'vCard'
                                            : contact.source === 'phone'
                                            ? 'Móvil'
                                            : 'CSV'}
                                        </span>
                                      )}
                                      {contact.isDuplicate && contact.duplicateMatch && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                          ⚠️ Coincide con «{contact.duplicateMatch.existingNombre}» ({contact.duplicateMatch.reason})
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 flex-wrap">
                                      {contact.cargo && (
                                        <span className="flex items-center gap-1">
                                          <Briefcase className="w-3 h-3 text-slate-400" />
                                          {contact.cargo}
                                        </span>
                                      )}
                                      {contact.empresaNombre && (
                                        <span className="flex items-center gap-1 text-indigo-700 font-medium">
                                          <Building2 className="w-3 h-3 text-indigo-400" />
                                          {contact.empresaNombre}
                                        </span>
                                      )}
                                      {contact.telefono && (
                                        <span className="flex items-center gap-1">
                                          <Phone className="w-3 h-3 text-slate-400" />
                                          {contact.telefono}
                                          {extraTels.length > 0 && (
                                            <span className="text-[10px] font-bold text-indigo-600">+{extraTels.length}</span>
                                          )}
                                        </span>
                                      )}
                                      {contact.email && (
                                        <span className="flex items-center gap-1 truncate max-w-[210px]">
                                          <Mail className="w-3 h-3 text-slate-400" />
                                          {contact.email}
                                          {extraMails.length > 0 && (
                                            <span className="text-[10px] font-bold text-indigo-600">+{extraMails.length}</span>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Controles por fila: duplicado, empresa, editar */}
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 lg:pl-0">
                                  {renderCompanyAndDuplicateControls(contact, originalIndex)}

                                  <button
                                    type="button"
                                    onClick={() => setEditingIndex(isEditing ? null : originalIndex)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                      isEditing
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-indigo-600'
                                    }`}
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>{isEditing ? 'Listo' : 'Editar'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewIndex(originalIndex);
                                      setViewMode('uno_a_uno');
                                    }}
                                    title="Revisar este contacto uno a uno"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border bg-white text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors cursor-pointer"
                                  >
                                    <UserCheck className="w-3 h-3" />
                                    <span>Revisar</span>
                                  </button>
                                </div>
                              </div>

                              {/* Panel de edición completa inline */}
                              {isEditing && (
                                <div className="mt-3 ml-6 p-3.5 bg-white border border-indigo-200 rounded-xl shadow-xs">
                                  {renderContactEditFields(contact, originalIndex, true)}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Pie del modal */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
          {parsedContacts.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setParsedContacts([]);
                  setEditingIndex(null);
                  setViewMode('lista');
                  setReviewIndex(0);
                }}
                className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
              >
                Volver a elegir origen
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={activeTotalCount === 0 || isSaving}
                  className={`px-5 py-2 font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer ${
                    activeTotalCount === 0 || isSaving
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-100'
                  }`}
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Procesando importación...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        Importar ({willCreateCount} nuevos{willUpdateCount > 0 ? ` · ${willUpdateCount} actualizar` : ''})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="flex justify-end w-full">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors text-xs cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mini Modal para AÑADIR NUEVA EMPRESA */}
      {showCreateEmpresaModal && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn"
          onClick={() => setShowCreateEmpresaModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-5 space-y-4 animate-scaleUp text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm">
                <Building2 className="w-4 h-4" />
                <span>Nueva Empresa para el Contacto</span>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateEmpresaModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre de la empresa *
                </label>
                <input
                  type="text"
                  value={newEmpresaNombre}
                  onChange={(e) => setNewEmpresaNombre(e.target.value)}
                  placeholder="Ej: Acero del Norte S.L."
                  autoFocus
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tipo de empresa
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {EMPRESA_TIPO_META.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setNewEmpresaTipo(opt.value)}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        newEmpresaTipo === opt.value
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700 ring-2 ring-indigo-200'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowCreateEmpresaModal(false)}
                className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleCreateNewEmpresa()}
                disabled={!newEmpresaNombre.trim() || isCreatingEmpresa}
                className={`px-4 py-2 text-xs font-bold rounded-xl text-white transition-all flex items-center gap-1.5 ${
                  !newEmpresaNombre.trim() || isCreatingEmpresa
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-100 cursor-pointer'
                }`}
              >
                {isCreatingEmpresa ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span>Crear y Asignar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
