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
  ExternalLink,
  RotateCcw,
  Ban,
  PanelLeftClose,
  PanelLeftOpen,
  Filter,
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
  getImportSourceTag,
  getContactDiscardKey,
  loadDiscardedImportKeys,
  saveDiscardedImportKeys,
  clearDiscardedImportKeys,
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
  onAddEmpresaRapida?: (nombre: string, tipo: EmpresaTipo, extraTags?: string[]) => Promise<string | undefined>;
}

type FilterTabMode =
  | 'pendientes'
  | 'seleccionados'
  | 'descartados'
  | 'duplicados'
  | 'sin_empresa'
  | 'todos';

const NO_COMPANY_FILTER_KEY = '__SIN_EMPRESA__';

const TELEFONO_ETIQUETAS = ['Móvil', 'Oficina', 'Directo', 'Personal', 'Otro'];
const EMAIL_ETIQUETAS = ['Trabajo', 'Personal', 'Facturación', 'Otro'];

const EMPRESA_TIPO_META: { value: EmpresaTipo; label: string; icon: React.ReactNode }[] = [
  { value: 'fabricante', label: 'Fabricante', icon: <Factory className="w-3.5 h-3.5" /> },
  { value: 'distribuidor', label: 'Distribuidor', icon: <Truck className="w-3.5 h-3.5" /> },
  { value: 'servicios', label: 'Servicios', icon: <Wrench className="w-3.5 h-3.5" /> },
  { value: 'otros', label: 'Otros', icon: <Package className="w-3.5 h-3.5" /> },
];

const normalizeLinkedinHref = (raw?: string): string | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.toLowerCase().includes('linkedin.com')) return `https://${trimmed.replace(/^\/+/, '')}`;
  return null;
};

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
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Edición rápida del nombre de empresa agrupada en barra lateral
  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);
  const [editingGroupValue, setEditingGroupValue] = useState<string>('');

  // Memoria de descartados entre importaciones
  const [rememberDiscards, setRememberDiscards] = useState(true);
  const [savedDiscardMemoryCount, setSavedDiscardMemoryCount] = useState<number>(() =>
    loadDiscardedImportKeys().size
  );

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

  // Filtros, panel lateral de empresas, vista y edición inline
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<FilterTabMode>('pendientes');
  const [companyFilterKey, setCompanyFilterKey] = useState<string | null>(null);
  const [companySidebarSearch, setCompanySidebarSearch] = useState('');
  const [showCompanySidebar, setShowCompanySidebar] = useState(true);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'lista' | 'uno_a_uno'>('lista');
  const [reviewOnlyPending, setReviewOnlyPending] = useState<boolean>(false);
  const [reviewCursorIndex, setReviewCursorIndex] = useState<number>(0);

  const linkedinInputRef = useRef<HTMLInputElement>(null);
  const generalFileInputRef = useRef<HTMLInputElement>(null);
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

  const sortedLocalEmpresas = useMemo(
    () =>
      [...localEmpresas].sort((a, b) =>
        (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' })
      ),
    [localEmpresas]
  );

  const filteredEmpresas = useMemo(() => {
    const q = empresaSearchQuery.toLowerCase().trim();
    if (!q) return sortedLocalEmpresas;
    return sortedLocalEmpresas.filter(
      (e) =>
        e.nombre.toLowerCase().includes(q) ||
        (e.tipo && e.tipo.toLowerCase().includes(q))
    );
  }, [sortedLocalEmpresas, empresaSearchQuery]);

  // Agrupación de empresas detectadas en el archivo importado (ordenadas alfabéticamente A-Z)
  const detectedCompanyGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        total: number;
        pending: number;
        selected: number;
        discarded: number;
        indices: number[];
      }
    >();

    parsedContacts.forEach((c, idx) => {
      const raw = (c.empresaNombre || '').trim();
      const key = raw ? raw.toLowerCase() : NO_COMPANY_FILTER_KEY;
      const label = raw || 'Sin empresa indicada';
      let entry = map.get(key);
      if (!entry) {
        entry = { key, label, total: 0, pending: 0, selected: 0, discarded: 0, indices: [] };
        map.set(key, entry);
      }
      entry.total += 1;
      entry.indices.push(idx);
      if (c.discarded) {
        entry.discarded += 1;
      } else if (c.selected) {
        entry.selected += 1;
      } else {
        entry.pending += 1;
      }
    });

    const list = Array.from(map.values()).sort((a, b) => {
      if (a.key === NO_COMPANY_FILTER_KEY) return 1;
      if (b.key === NO_COMPANY_FILTER_KEY) return -1;
      return a.label.localeCompare(b.label, 'es', { sensitivity: 'base' });
    });

    const q = companySidebarSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((g) => g.label.toLowerCase().includes(q));
  }, [parsedContacts, companySidebarSearch]);

  // Cola para modo "Revisar uno a uno"
  const reviewQueueIndices = useMemo(() => {
    if (!reviewOnlyPending) {
      return parsedContacts.map((_, idx) => idx);
    }
    return parsedContacts
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => !c.selected && !c.discarded)
      .map(({ idx }) => idx);
  }, [parsedContacts, reviewOnlyPending]);

  const activeReviewOriginalIndex = useMemo(() => {
    if (reviewQueueIndices.length === 0) return -1;
    if (reviewQueueIndices.includes(reviewCursorIndex)) return reviewCursorIndex;
    return reviewQueueIndices[0];
  }, [reviewQueueIndices, reviewCursorIndex]);

  // Atajos de teclado en modo "Revisar uno a uno" (solo cuando no se está escribiendo en un input)
  useEffect(() => {
    if (!isOpen || viewMode !== 'uno_a_uno' || parsedContacts.length === 0 || showCreateEmpresaModal) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (activeReviewOriginalIndex < 0) return;

      const posInQueue = reviewQueueIndices.indexOf(activeReviewOriginalIndex);
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (posInQueue > 0) setReviewCursorIndex(reviewQueueIndices[posInQueue - 1]);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (posInQueue >= 0 && posInQueue < reviewQueueIndices.length - 1) {
          setReviewCursorIndex(reviewQueueIndices[posInQueue + 1]);
        }
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        const nextIdx =
          posInQueue >= 0 && posInQueue < reviewQueueIndices.length - 1
            ? reviewQueueIndices[posInQueue + 1]
            : posInQueue > 0
            ? reviewQueueIndices[posInQueue - 1]
            : activeReviewOriginalIndex;
        setParsedContacts((prev) =>
          prev.map((item, i) =>
            i === activeReviewOriginalIndex
              ? {
                  ...item,
                  selected: false,
                  discarded: true,
                  duplicateAction: item.isDuplicate ? 'skip' : item.duplicateAction,
                }
              : item
          )
        );
        setReviewCursorIndex(nextIdx);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        const nextIdx =
          posInQueue >= 0 && posInQueue < reviewQueueIndices.length - 1
            ? reviewQueueIndices[posInQueue + 1]
            : posInQueue > 0
            ? reviewQueueIndices[posInQueue - 1]
            : activeReviewOriginalIndex;
        setParsedContacts((prev) =>
          prev.map((item, i) =>
            i === activeReviewOriginalIndex
              ? {
                  ...item,
                  selected: true,
                  discarded: false,
                  duplicateAction: item.isDuplicate
                    ? item.duplicateAction === 'skip' || !item.duplicateAction
                      ? 'merge'
                      : item.duplicateAction
                    : item.duplicateAction,
                }
              : item
          )
        );
        setReviewCursorIndex(nextIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, viewMode, parsedContacts.length, showCreateEmpresaModal, activeReviewOriginalIndex, reviewQueueIndices]);

  // Early return MUST sit after all hooks
  if (!isOpen) return null;

  const selectedDefaultEmpresa = localEmpresas.find((e) => e.id === defaultEmpresaId);

  const processLoadedContacts = (contacts: ParsedPhoneContact[]) => {
    const rememberedKeys = loadDiscardedImportKeys();
    setSavedDiscardMemoryCount(rememberedKeys.size);

    const enriched: ParsedPhoneContact[] = contacts.map((c) => {
      const dup = findContactDuplicate(c, existingContactos);
      const matchedEmp = findBestCompanyMatch(c, localEmpresas);
      const discardKey = getContactDiscardKey(c);
      const wasDiscardedBefore = Boolean(discardKey && rememberedKeys.has(discardKey));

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
        discarded: wasDiscardedBefore,
        previouslyDiscarded: wasDiscardedBefore,
      };
    });

    const initialPending = enriched.filter((c) => !c.selected && !c.discarded).length;
    setEditingIndex(null);
    setCompanyFilterKey(null);
    setCompanySidebarSearch('');
    setSearchTerm('');
    setFilterMode(initialPending > 0 ? 'pendientes' : 'todos');
    setViewMode('lista');
    setReviewCursorIndex(0);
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
      setErrorMsg(err.message || 'No se pudo acceder a la agenda del dispositivo.');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Lectura de archivo (.vcf o .csv)
  const readContactFile = (file: File) => {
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
              ? 'No se encontraron contactos válidos en el CSV. Asegúrate de subir el archivo Connections.csv de LinkedIn (o un CSV con Nombre/Empresa/Email).'
              : 'No se encontraron contactos válidos en el archivo .vcf.'
          );
        } else {
          processLoadedContacts(contacts);
        }
      } catch (err: any) {
        setErrorMsg('Error al leer el archivo: ' + (err.message || 'Formato no reconocido.'));
      } finally {
        setIsLoading(false);
        if (linkedinInputRef.current) linkedinInputRef.current.value = '';
        if (generalFileInputRef.current) generalFileInputRef.current.value = '';
      }
    };

    reader.onerror = () => {
      setErrorMsg('Error al leer el archivo desde el dispositivo.');
      setIsLoading(false);
    };

    reader.readAsText(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    readContactFile(file);
  };

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readContactFile(file);
  };

  const updateContactAt = (index: number, patch: Partial<ParsedPhoneContact>) => {
    setParsedContacts((prev) => {
      const next = [...prev];
      const updated = { ...next[index], ...patch };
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

  const applyTriageState = (
    contact: ParsedPhoneContact,
    state: 'include' | 'discard' | 'pending'
  ): ParsedPhoneContact => {
    if (state === 'discard') {
      return {
        ...contact,
        selected: false,
        discarded: true,
        duplicateAction: contact.isDuplicate ? 'skip' : contact.duplicateAction,
      };
    }
    if (state === 'include') {
      return {
        ...contact,
        selected: true,
        discarded: false,
        duplicateAction: contact.isDuplicate
          ? contact.duplicateAction === 'skip' || !contact.duplicateAction
            ? 'merge'
            : contact.duplicateAction
          : contact.duplicateAction,
      };
    }
    return {
      ...contact,
      selected: false,
      discarded: false,
      duplicateAction: contact.isDuplicate ? 'skip' : contact.duplicateAction,
    };
  };

  const setContactTriage = (index: number, state: 'include' | 'discard' | 'pending') => {
    setParsedContacts((prev) =>
      prev.map((c, idx) => (idx === index ? applyTriageState(c, state) : c))
    );
  };

  const toggleContactSelection = (index: number) => {
    const current = parsedContacts[index];
    if (!current) return;
    setContactTriage(index, current.selected ? 'pending' : 'include');
  };

  const setBulkTriageByIndices = (
    indices: number[],
    state: 'include' | 'discard' | 'pending'
  ) => {
    const indexSet = new Set(indices);
    setParsedContacts((prev) =>
      prev.map((c, idx) => (indexSet.has(idx) ? applyTriageState(c, state) : c))
    );
  };

  const handleDuplicateActionChange = (index: number, action: DuplicateResolutionAction) => {
    updateContactAt(index, {
      duplicateAction: action,
      selected: action !== 'skip',
      discarded: false,
    });
  };

  const handleApplyDuplicateActionToAll = (action: DuplicateResolutionAction) => {
    setParsedContacts((prev) =>
      prev.map((c) => {
        if (!c.isDuplicate || c.discarded) return c;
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
      const chosen = localEmpresas.find((e) => e.id === val);
      updateContactAt(index, {
        companyMode: 'existing',
        assignedEmpresaId: val,
        ...(chosen ? { empresaNombre: chosen.nombre } : {}),
      });
    }
  };

  const handleRenameCompanyGroup = (indices: number[], newRawName: string) => {
    const trimmed = newRawName.trim();
    const indexSet = new Set(indices);
    const matchedEmp = trimmed
      ? localEmpresas.find((e) => e.nombre.trim().toLowerCase() === trimmed.toLowerCase())
      : undefined;

    setParsedContacts((prev) =>
      prev.map((c, idx) => {
        if (!indexSet.has(idx)) return c;
        if (!trimmed) {
          return { ...c, empresaNombre: '', companyMode: 'none', assignedEmpresaId: '' };
        }
        if (matchedEmp?.id) {
          return {
            ...c,
            empresaNombre: matchedEmp.nombre,
            companyMode: 'existing',
            assignedEmpresaId: matchedEmp.id,
          };
        }
        return {
          ...c,
          empresaNombre: trimmed,
          companyMode: 'auto_create',
          assignedEmpresaId: '',
        };
      })
    );
    setEditingGroupKey(null);
    if (companyFilterKey !== null) {
      setCompanyFilterKey(trimmed ? trimmed.toLowerCase() : NO_COMPANY_FILTER_KEY);
    }
  };

  const handleSelectOnlyNew = () => {
    setParsedContacts((prev) =>
      prev.map((c) => {
        if (c.discarded) return c;
        return c.isDuplicate
          ? { ...c, selected: false, duplicateAction: 'skip' }
          : { ...c, selected: true };
      })
    );
  };

  const handleClearRememberedDiscards = () => {
    clearDiscardedImportKeys();
    setSavedDiscardMemoryCount(0);
    setParsedContacts((prev) =>
      prev.map((c) =>
        c.previouslyDiscarded ? { ...c, discarded: false, previouslyDiscarded: false } : c
      )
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

    const inferredSourceTag =
      targetContactIndexForNewEmpresa !== null && parsedContacts[targetContactIndexForNewEmpresa]
        ? getImportSourceTag(parsedContacts[targetContactIndexForNewEmpresa].source)
        : parsedContacts.some((c) => c.source === 'linkedin')
        ? 'LinkedIn'
        : parsedContacts[0]
        ? getImportSourceTag(parsedContacts[0].source)
        : 'Agenda';

    try {
      const newId = await onAddEmpresaRapida(name, tipo, [inferredSourceTag]);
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
          notas: '',
          tags: [inferredSourceTag],
          esTambien: [],
          fecha_creacion: new Date().toISOString(),
        };

        setLocalEmpresas((prev) => [...prev, createdEmpresa]);

        if (targetContactIndexForNewEmpresa !== null) {
          const targetLower = name.toLowerCase();
          setParsedContacts((prev) =>
            prev.map((c, idx) => {
              if (
                idx === targetContactIndexForNewEmpresa ||
                (c.empresaNombre &&
                  c.empresaNombre.trim().toLowerCase() === targetLower &&
                  c.companyMode !== 'existing')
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

  // Contadores globales
  const pendingCount = parsedContacts.filter((c) => !c.selected && !c.discarded).length;
  const discardedCount = parsedContacts.filter((c) => !!c.discarded).length;
  const previouslyDiscardedCount = parsedContacts.filter((c) => !!c.previouslyDiscarded && !!c.discarded).length;
  const duplicateCount = parsedContacts.filter((c) => c.isDuplicate && !c.discarded).length;
  const newCount = parsedContacts.filter((c) => !c.isDuplicate && !c.discarded).length;
  const linkedinDetectedCount = parsedContacts.filter((c) => c.source === 'linkedin').length;

  const noCompanyActiveIndices = parsedContacts
    .map((c, idx) => ({ c, idx }))
    .filter(
      ({ c }) =>
        !c.discarded &&
        !defaultEmpresaId &&
        (c.companyMode === 'none' || (!c.assignedEmpresaId && !c.empresaNombre?.trim()))
    )
    .map(({ idx }) => idx);

  const noPositionActiveIndices = parsedContacts
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => !c.discarded && !(c.cargo || '').trim())
    .map(({ idx }) => idx);

  const duplicateActiveIndices = parsedContacts
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => !c.discarded && !!c.isDuplicate)
    .map(({ idx }) => idx);

  const willCreateCount = parsedContacts.filter(
    (c) => !c.discarded && c.selected && (!c.isDuplicate || c.duplicateAction === 'create_new')
  ).length;
  const willUpdateCount = parsedContacts.filter(
    (c) =>
      !c.discarded &&
      c.selected &&
      c.isDuplicate &&
      (c.duplicateAction === 'merge' || c.duplicateAction === 'overwrite')
  ).length;
  const activeTotalCount = willCreateCount + willUpdateCount;

  // Filtrado principal de la lista
  const filteredContacts = parsedContacts
    .map((contact, index) => ({ contact, originalIndex: index }))
    .filter(({ contact }) => {
      // 1. Filtro por empresa del panel lateral
      if (companyFilterKey !== null) {
        const rawComp = (contact.empresaNombre || '').trim();
        const key = rawComp ? rawComp.toLowerCase() : NO_COMPANY_FILTER_KEY;
        if (key !== companyFilterKey) return false;
      }

      // 2. Filtro por pestaña de estado
      if (filterMode === 'pendientes' && (contact.selected || contact.discarded)) return false;
      if (filterMode === 'seleccionados' && (!contact.selected || contact.discarded)) return false;
      if (filterMode === 'descartados' && !contact.discarded) return false;
      if (filterMode === 'duplicados' && (!contact.isDuplicate || contact.discarded)) return false;
      if (
        filterMode === 'sin_empresa' &&
        (contact.discarded ||
          defaultEmpresaId ||
          contact.companyMode === 'existing' ||
          (contact.companyMode === 'auto_create' && contact.empresaNombre?.trim()))
      ) {
        return false;
      }

      // 3. Búsqueda por texto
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
  const nonDiscardedVisibleIndices = filteredContacts
    .filter(({ contact }) => !contact.discarded)
    .map((f) => f.originalIndex);
  const discardedVisibleIndices = filteredContacts
    .filter(({ contact }) => !!contact.discarded)
    .map((f) => f.originalIndex);

  const checkableIndices =
    nonDiscardedVisibleIndices.length > 0 ? nonDiscardedVisibleIndices : visibleIndices;
  const allVisibleSelected =
    checkableIndices.length > 0 &&
    checkableIndices.every((idx) => !!parsedContacts[idx]?.selected && !parsedContacts[idx]?.discarded);
  const someVisibleSelected = checkableIndices.some(
    (idx) => !!parsedContacts[idx]?.selected && !parsedContacts[idx]?.discarded
  );

  const persistCurrentDiscardsIfEnabled = () => {
    if (!rememberDiscards) return;
    const existingKeys = loadDiscardedImportKeys();
    for (const c of parsedContacts) {
      const k = getContactDiscardKey(c);
      if (!k) continue;
      if (c.discarded) {
        existingKeys.add(k);
      } else {
        existingKeys.delete(k);
      }
    }
    saveDiscardedImportKeys(existingKeys);
    setSavedDiscardMemoryCount(existingKeys.size);
  };

  const handleSaveOnlyDiscardsAndClose = () => {
    persistCurrentDiscardsIfEnabled();
    onClose();
  };

  // Confirmar e importar al SRM
  const handleConfirmImport = async () => {
    const selectedItems = parsedContacts.filter(
      (c) =>
        !c.discarded &&
        c.selected &&
        (!c.isDuplicate || (c.duplicateAction && c.duplicateAction !== 'skip'))
    );
    if (selectedItems.length === 0) return;

    setIsSaving(true);
    setErrorMsg(null);

    try {
      // Guardar memoria de descartados si está activado
      persistCurrentDiscardsIfEnabled();

      // 1. Crear automáticamente empresas nuevas marcadas como 'auto_create' (agrupadas por nombre, con etiqueta de origen y sin nota)
      const createdEmpMap = new Map<string, string>();
      if (onAddEmpresaRapida && !defaultEmpresaId) {
        const pendingCompanies = new Map<
          string,
          { name: string; tipo: EmpresaTipo; tags: Set<string> }
        >();
        for (const item of selectedItems) {
          if (item.companyMode === 'auto_create' && item.empresaNombre?.trim()) {
            const rawName = item.empresaNombre.trim();
            const key = rawName.toLowerCase();
            const existing = localEmpresas.find((e) => e.nombre.trim().toLowerCase() === key);
            if (existing?.id) {
              createdEmpMap.set(key, existing.id);
            } else {
              const itemTag = getImportSourceTag(item.source);
              const current = pendingCompanies.get(key);
              if (current) {
                current.tags.add(itemTag);
              } else {
                pendingCompanies.set(key, {
                  name: rawName,
                  tipo: item.newCompanyTipo || 'otros',
                  tags: new Set([itemTag]),
                });
              }
            }
          }
        }

        for (const [key, info] of pendingCompanies.entries()) {
          const newEmpId = await onAddEmpresaRapida(
            info.name,
            info.tipo,
            Array.from(info.tags)
          );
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

        const sourceTag = getImportSourceTag(item.source);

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
          notas: (item.notas || '').trim(),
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

  const getCompanySelectValue = (contact: ParsedPhoneContact) =>
    contact.companyMode === 'existing' && contact.assignedEmpresaId
      ? contact.assignedEmpresaId
      : contact.companyMode === 'auto_create'
      ? '__auto_create__'
      : '__none__';

  const renderCompanyAndDuplicateControls = (
    contact: ParsedPhoneContact,
    targetIndex: number
  ) => {
    const companySelectValue = getCompanySelectValue(contact);
    const trimmedManualName = (contact.empresaNombre || '').trim();
    const matchedExistingByManual =
      companySelectValue === '__auto_create__' && trimmedManualName
        ? sortedLocalEmpresas.find(
            (e) => e.nombre.trim().toLowerCase() === trimmedManualName.toLowerCase()
          )
        : undefined;

    return (
      <>
        {contact.isDuplicate && !contact.discarded && (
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

        {!defaultEmpresaId && !contact.discarded && (
          <div className="flex flex-wrap items-center gap-1">
            <select
              value={companySelectValue}
              onChange={(e) => handleRowCompanySelect(targetIndex, e.target.value)}
              title="Empresa asignada en el SRM (ordenadas A-Z)"
              className={`bg-white border rounded-lg px-2 py-1 text-[11px] font-semibold focus:outline-none focus:border-indigo-500 cursor-pointer max-w-[220px] truncate ${
                companySelectValue === '__auto_create__'
                  ? 'border-emerald-300 bg-emerald-50/60 text-emerald-800'
                  : companySelectValue === '__none__'
                  ? 'border-slate-200 text-slate-500'
                  : 'border-indigo-200 text-slate-800'
              }`}
            >
              <option value="__none__">Sin empresa asignada</option>
              <option value="__auto_create__">
                {trimmedManualName
                  ? `✨ Crear / editar «${trimmedManualName}»`
                  : '✨ Escribir empresa a mano...'}
              </option>
              {sortedLocalEmpresas.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nombre} ({emp.tipo})
                </option>
              ))}
            </select>

            {companySelectValue !== '__auto_create__' && (
              <button
                type="button"
                onClick={() => {
                  const currentEmpName =
                    companySelectValue !== '__none__'
                      ? sortedLocalEmpresas.find((e) => e.id === companySelectValue)?.nombre ||
                        contact.empresaNombre ||
                        ''
                      : contact.empresaNombre || '';
                  updateContactAt(targetIndex, {
                    companyMode: 'auto_create',
                    assignedEmpresaId: '',
                    empresaNombre: currentEmpName,
                  });
                }}
                title="Escribir o editar el nombre de la empresa a mano"
                className="p-1 bg-white hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 border border-slate-200 rounded-lg cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}

            {companySelectValue === '__auto_create__' && (
              <>
                <input
                  type="text"
                  list="srm-import-empresas-datalist"
                  value={contact.empresaNombre || ''}
                  onChange={(e) =>
                    updateContactAt(targetIndex, {
                      empresaNombre: e.target.value,
                    })
                  }
                  placeholder="Escribe nombre de empresa..."
                  title="Edita a mano el nombre de la empresa"
                  className="bg-white border border-emerald-300 focus:border-indigo-500 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-800 w-44 outline-none"
                />

                {matchedExistingByManual ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateContactAt(targetIndex, {
                        companyMode: 'existing',
                        assignedEmpresaId: matchedExistingByManual.id || '',
                        empresaNombre: matchedExistingByManual.nombre,
                      })
                    }
                    className="px-1.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold cursor-pointer"
                    title="Vincular a la empresa ya existente en el SRM"
                  >
                    Vincular SRM
                  </button>
                ) : (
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
              </>
            )}

            {onAddEmpresaRapida && (
              <button
                type="button"
                onClick={() => {
                  setNewEmpresaNombre(contact.empresaNombre || '');
                  setTargetContactIndexForNewEmpresa(targetIndex);
                  setShowCreateEmpresaModal(true);
                }}
                title="Crear empresa inmediatamente en el SRM"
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
            Editar o completar ficha antes de importar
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              Empresa detectada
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
              placeholder="+34 600 000 000"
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
              placeholder="nombre@empresa.com"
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
              placeholder="https://www.linkedin.com/in/..."
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
              Notas iniciales
            </label>
            <input
              type="text"
              value={contact.notas || ''}
              onChange={(e) => updateContactAt(targetIndex, { notas: e.target.value })}
              placeholder="Contexto, feria, sector..."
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

  const currentReviewContact =
    activeReviewOriginalIndex >= 0 ? parsedContacts[activeReviewOriginalIndex] : undefined;
  const currentPosInQueue =
    activeReviewOriginalIndex >= 0 ? reviewQueueIndices.indexOf(activeReviewOriginalIndex) : -1;

  const advanceReviewAndApply = (state?: 'include' | 'discard' | 'pending') => {
    if (activeReviewOriginalIndex < 0) return;
    const nextIdx =
      currentPosInQueue >= 0 && currentPosInQueue < reviewQueueIndices.length - 1
        ? reviewQueueIndices[currentPosInQueue + 1]
        : currentPosInQueue > 0
        ? reviewQueueIndices[currentPosInQueue - 1]
        : activeReviewOriginalIndex;

    if (state) {
      setContactTriage(activeReviewOriginalIndex, state);
    }
    setReviewCursorIndex(nextIdx);
  };

  const activeCompanyGroupLabel =
    companyFilterKey !== null
      ? detectedCompanyGroups.find((g) => g.key === companyFilterKey)?.label ||
        (companyFilterKey === NO_COMPANY_FILTER_KEY ? 'Sin empresa indicada' : companyFilterKey)
      : null;

  return (
    <div
      className="fixed inset-0 md:left-16 bg-slate-900/35 backdrop-blur-[2px] z-[60] flex overflow-hidden transition-opacity duration-300"
      onClick={onClose}
    >
      <datalist id="srm-import-empresas-datalist">
        {sortedLocalEmpresas.map((emp) => (
          <option key={emp.id} value={emp.nombre} />
        ))}
      </datalist>

      <div
        className="w-full h-full bg-white shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-transform duration-300 text-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera a pantalla completa estilo Empresa / Contacto */}
        <div className="flex items-center justify-between px-5 py-3 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                linkedinDetectedCount > 0
                  ? 'bg-[#0A66C2] text-white'
                  : 'bg-indigo-600 text-white'
              }`}
            >
              {linkedinDetectedCount > 0 ? (
                <Linkedin className="w-5 h-5" />
              ) : (
                <Upload className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-white text-sm sm:text-base truncate">
                  {linkedinDetectedCount > 0
                    ? 'Selección y Limpieza de Contactos de LinkedIn'
                    : 'Importador de Contactos (LinkedIn, vCard, Agenda)'}
                </h3>
                {parsedContacts.length > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 border border-slate-700">
                    {parsedContacts.length} cargados
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                {parsedContacts.length > 0
                  ? `${pendingCount} pendientes de revisar · ${activeTotalCount} marcados para subir · ${discardedCount} descartados${
                      previouslyDiscardedCount > 0
                        ? ` (${previouslyDiscardedCount} recordados de antes)`
                        : ''
                    }`
                  : 'Filtra tu red de LinkedIn o agenda, descarta los contactos que no interesen al SRM y edita fichas antes de subirlas'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Error */}
        {errorMsg && (
          <div className="mx-5 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start justify-between gap-2.5 shrink-0">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>{errorMsg}</div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-400 hover:text-rose-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Cuerpo principal */}
        {parsedContacts.length === 0 ? (
          /* PASO 1: Selección del origen (Diseño amplio con tarjeta dedicada a LinkedIn) */
          <div
            className="p-6 flex-1 min-h-0 overflow-y-auto"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropFile}
          >
            <div className="max-w-4xl mx-auto space-y-5 py-2">
              <div
                className={`grid grid-cols-1 ${
                  hasContactPicker ? 'lg:grid-cols-3' : 'md:grid-cols-2'
                } gap-5`}
              >
                {/* TARJETA 1: LINKEDIN */}
                <div
                  className={`p-6 rounded-2xl border-2 transition-all flex flex-col justify-between space-y-4 ${
                    isDraggingFile
                      ? 'border-[#0A66C2] bg-blue-50/60 ring-4 ring-blue-100'
                      : 'border-blue-200/90 bg-gradient-to-br from-blue-50/50 via-white to-indigo-50/30 hover:border-[#0A66C2]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 bg-[#0A66C2] text-white rounded-2xl flex items-center justify-center shadow-md shadow-blue-200">
                        <Linkedin className="w-6 h-6" />
                      </div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-100 text-[#0A66C2]">
                        Recomendado Red Profesional
                      </span>
                    </div>

                    <div>
                      <h4 className="font-extrabold text-slate-900 text-base">
                        Importar Contactos de LinkedIn
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Sube tu archivo <code className="bg-blue-100/70 text-[#0A66C2] font-bold px-1.5 py-0.5 rounded">Connections.csv</code> y utiliza la mesa de triaje para <strong>descartar contactos irrelevantes</strong> (por persona, búsqueda o empresa entera) y subir solo los que interesen al SRM.
                      </p>
                    </div>

                    <div className="bg-white/90 p-3.5 rounded-xl border border-blue-100 text-[11px] text-slate-600 space-y-1.5">
                      <p className="font-bold text-slate-800">¿Dónde descargo el archivo en LinkedIn?</p>
                      <ol className="list-decimal list-inside space-y-1 text-slate-500">
                        <li>Entra en LinkedIn → <strong>Yo → Ajustes y privacidad</strong>.</li>
                        <li>Ve a <strong>Privacidad de datos → Obtener una copia de tus datos</strong>.</li>
                        <li>Marca únicamente <strong>Contactos (Connections)</strong> y solicita el archivo.</li>
                      </ol>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0A66C2] hover:bg-[#084e96] text-white font-bold text-xs rounded-xl shadow-md shadow-blue-200/70 transition-all cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>Subir Connections.csv de LinkedIn</span>
                      <input
                        ref={linkedinInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    {savedDiscardMemoryCount > 0 && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                        <span>
                          🧠 {savedDiscardMemoryCount} descartado{savedDiscardMemoryCount !== 1 ? 's' : ''} recordado{savedDiscardMemoryCount !== 1 ? 's' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={handleClearRememberedDiscards}
                          className="text-rose-600 hover:underline font-semibold cursor-pointer"
                        >
                          Olvidar lista
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* TARJETA 2: VCARD / GOOGLE CONTACTS */}
                <div
                  className={`p-6 rounded-2xl border-2 border-dashed transition-all flex flex-col justify-between space-y-4 ${
                    isDraggingFile
                      ? 'border-indigo-500 bg-indigo-50/50'
                      : 'border-slate-200 hover:border-indigo-400 bg-slate-50/60'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-2xl flex items-center justify-center">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-slate-900 text-base">
                        Archivo vCard (.vcf) o Google CSV
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        Importa agendas exportadas desde <strong>iPhone / iCloud, Android, Outlook o Google Contacts</strong> conservando múltiples teléfonos, correos, notas y cumpleaños.
                      </p>
                    </div>
                    <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 text-[11px] text-slate-500 leading-relaxed">
                      También puedes arrastrar y soltar cualquier archivo <strong>.vcf</strong> o <strong>.csv</strong> directamente sobre esta ventana.
                    </div>
                  </div>

                  <label className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Seleccionar archivo .vcf o .csv</span>
                    <input
                      ref={generalFileInputRef}
                      type="file"
                      accept=".vcf,.vcard,.csv,text/vcard,text/csv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* TARJETA 3: AGENDA MÓVIL NATIVA (si disponible) */}
                {hasContactPicker && (
                  <div className="p-6 rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 to-purple-50/60 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-md shadow-indigo-200">
                        <Smartphone className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-slate-900 text-base">
                          Agenda de este Teléfono
                        </h4>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Abre directamente el selector nativo de contactos de tu dispositivo móvil.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenPhonePicker}
                      disabled={isLoading}
                      className="w-full px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-100 transition-all cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Smartphone className="w-4 h-4" />
                      )}
                      <span>{isLoading ? 'Abriendo agenda...' : 'Elegir desde el móvil'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* PASO 2: MESA DE TRIAJE A PANTALLA AMPLIA (flex-1 min-h-0 sin cajas pequeñas) */
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Barra superior compacta: Pestañas de estado + Empresa por defecto compacta + Selector de vista */}
            <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              {/* Pestañas de triaje */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('pendientes');
                    setViewMode('lista');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterMode === 'pendientes' && viewMode === 'lista'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Pendientes</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 text-slate-700">
                    {pendingCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('seleccionados');
                    setViewMode('lista');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterMode === 'seleccionados' && viewMode === 'lista'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-emerald-800 hover:bg-emerald-50/70'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Para subir</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      filterMode === 'seleccionados' && viewMode === 'lista'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {activeTotalCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('descartados');
                    setViewMode('lista');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterMode === 'descartados' && viewMode === 'lista'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-rose-700 hover:bg-rose-50/70'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Descartados</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      filterMode === 'descartados' && viewMode === 'lista'
                        ? 'bg-rose-700 text-white'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {discardedCount}
                  </span>
                </button>

                {duplicateCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMode('duplicados');
                      setViewMode('lista');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${
                      filterMode === 'duplicados' && viewMode === 'lista'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    <span>Repetidos ({duplicateCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('todos');
                    setViewMode('lista');
                  }}
                  className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${
                    filterMode === 'todos' && viewMode === 'lista'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos ({parsedContacts.length})
                </button>
              </div>

              {/* Controles derechos: Empresa global compacta + Modo vista */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Selector compacto de empresa por defecto */}
                <div className="relative" ref={empresaDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsEmpresaDropdownOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                      selectedDefaultEmpresa
                        ? 'border-indigo-300 bg-indigo-50/60 text-indigo-800'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                    title="Opcional: forzar una misma empresa del SRM para todos los contactos importados"
                  >
                    <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="max-w-[200px] truncate">
                      {selectedDefaultEmpresa
                        ? `Forzar: ${selectedDefaultEmpresa.nombre}`
                        : 'Empresa: según cada contacto'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {isEmpresaDropdownOpen && (
                    <div className="absolute right-0 z-50 mt-1 w-80 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden text-xs">
                      <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-1">
                          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <input
                            type="text"
                            value={empresaSearchQuery}
                            onChange={(e) => setEmpresaSearchQuery(e.target.value)}
                            placeholder="Buscar empresa SRM..."
                            autoFocus
                            className="w-full bg-transparent border-none outline-none text-xs font-medium text-slate-800"
                          />
                        </div>
                        {onAddEmpresaRapida && (
                          <button
                            type="button"
                            onClick={() => {
                              setTargetContactIndexForNewEmpresa(null);
                              setNewEmpresaNombre('');
                              setShowCreateEmpresaModal(true);
                            }}
                            className="text-[11px] font-bold text-indigo-600 hover:underline shrink-0 cursor-pointer"
                          >
                            + Nueva
                          </button>
                        )}
                      </div>
                      <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                        <div
                          onClick={() => {
                            setDefaultEmpresaId('');
                            setIsEmpresaDropdownOpen(false);
                          }}
                          className={`px-3 py-2 cursor-pointer flex items-center justify-between ${
                            !defaultEmpresaId
                              ? 'bg-indigo-50/70 text-indigo-700 font-bold'
                              : 'hover:bg-slate-50 text-slate-600'
                          }`}
                        >
                          <span>Automático por contacto (recomendado)</span>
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
                              emp.id === defaultEmpresaId
                                ? 'bg-indigo-50/70 text-indigo-700 font-bold'
                                : 'hover:bg-slate-50 text-slate-700'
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

                {/* Conmutador Vista Lista / Revisar uno a uno */}
                <div className="inline-flex items-center bg-white border border-slate-200 p-0.5 rounded-xl shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('lista')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      viewMode === 'lista'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Mesa de lista</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('uno_a_uno')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      viewMode === 'uno_a_uno'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Revisar uno a uno</span>
                  </button>
                </div>
              </div>
            </div>

            {/* CONTENIDO PRINCIPAL SEGÚN MODO */}
            {viewMode === 'uno_a_uno' ? (
              /* ─── MODO REVISAR UNO A UNO (Pantalla partida a altura completa) ─── */
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-slate-50/40">
                {/* Columna izquierda: Cola de revisión */}
                <div className="hidden lg:flex lg:col-span-4 xl:col-span-3 border-r border-slate-200 bg-white flex-col min-h-0">
                  <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                    <span className="text-xs font-extrabold text-slate-800">
                      Cola de contactos ({reviewQueueIndices.length})
                    </span>
                    <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setReviewOnlyPending(true)}
                        className={`px-2 py-0.5 rounded-md cursor-pointer ${
                          reviewOnlyPending ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Pendientes ({pendingCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewOnlyPending(false)}
                        className={`px-2 py-0.5 rounded-md cursor-pointer ${
                          !reviewOnlyPending ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Todos ({parsedContacts.length})
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
                    {reviewQueueIndices.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 space-y-2">
                        <p className="font-bold text-slate-600">¡No quedan contactos pendientes!</p>
                        <p>Todos los contactos han sido clasificados para subir o descartados.</p>
                        {reviewOnlyPending && (
                          <button
                            type="button"
                            onClick={() => setReviewOnlyPending(false)}
                            className="mt-2 px-3 py-1.5 bg-indigo-50 text-indigo-700 font-bold rounded-lg cursor-pointer"
                          >
                            Ver todos ({parsedContacts.length})
                          </button>
                        )}
                      </div>
                    ) : (
                      reviewQueueIndices.map((origIdx) => {
                        const item = parsedContacts[origIdx];
                        const isActive = origIdx === activeReviewOriginalIndex;
                        return (
                          <button
                            key={origIdx}
                            type="button"
                            onClick={() => setReviewCursorIndex(origIdx)}
                            className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-indigo-50 border-l-4 border-indigo-600'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-bold truncate ${
                                  item.discarded
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-800'
                                }`}
                              >
                                {item.nombre || 'Sin nombre'}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {[item.cargo, item.empresaNombre].filter(Boolean).join(' · ') ||
                                  'Sin empresa / cargo'}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                                item.discarded
                                  ? 'bg-rose-100 text-rose-700'
                                  : item.selected
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {item.discarded ? '✕' : item.selected ? '✓' : '•'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Columna derecha: Ficha amplia editable + botones grandes de decisión */}
                <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 overflow-hidden">
                  {!currentReviewContact ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                        <Check className="w-6 h-6" />
                      </div>
                      <h4 className="font-extrabold text-slate-900 text-base">
                        ¡Has revisado todos los contactos pendientes!
                      </h4>
                      <p className="text-xs text-slate-500 max-w-md">
                        Tienes <strong>{activeTotalCount}</strong> contactos marcados para subir al SRM y{' '}
                        <strong>{discardedCount}</strong> descartados.
                      </p>
                      <div className="flex items-center gap-2 pt-2">
                        {reviewOnlyPending && parsedContacts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setReviewOnlyPending(false)}
                            className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Mostrar todos los contactos
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewMode('lista')}
                          className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                        >
                          Volver a la mesa de lista
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                        <div className="max-w-4xl mx-auto space-y-4">
                          {/* Cabecera de navegación y estado */}
                          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg">
                                  {currentPosInQueue + 1} de {reviewQueueIndices.length}
                                </span>
                                <span
                                  className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${
                                    currentReviewContact.discarded
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : currentReviewContact.selected
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {currentReviewContact.discarded
                                    ? '✕ Descartado (no se subirá)'
                                    : currentReviewContact.selected
                                    ? '✓ Marcado para subir al SRM'
                                    : '• Pendiente de decisión'}
                                </span>
                                {currentReviewContact.isDuplicate &&
                                  currentReviewContact.duplicateMatch && (
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                      ⚠️ Coincide con «{currentReviewContact.duplicateMatch.existingNombre}» ({currentReviewContact.duplicateMatch.reason})
                                    </span>
                                  )}
                              </div>

                              <h4 className="text-lg font-extrabold text-slate-900 pt-1">
                                {currentReviewContact.nombre || 'Sin nombre'}
                              </h4>
                              <p className="text-xs text-slate-600">
                                {[currentReviewContact.cargo, currentReviewContact.empresaNombre]
                                  .filter(Boolean)
                                  .join(' en ') || 'Sin cargo ni empresa especificados'}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {normalizeLinkedinHref(currentReviewContact.linkedin) && (
                                <a
                                  href={normalizeLinkedinHref(currentReviewContact.linkedin)!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A66C2]/10 hover:bg-[#0A66C2]/20 text-[#0A66C2] text-xs font-bold transition-colors"
                                >
                                  <Linkedin className="w-3.5 h-3.5" />
                                  <span>Ver perfil LinkedIn</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (currentPosInQueue > 0) {
                                      setReviewCursorIndex(reviewQueueIndices[currentPosInQueue - 1]);
                                    }
                                  }}
                                  disabled={currentPosInQueue <= 0}
                                  className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border ${
                                    currentPosInQueue <= 0
                                      ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer'
                                  }`}
                                >
                                  <ChevronLeft className="w-4 h-4" />
                                  <span>Anterior</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (
                                      currentPosInQueue >= 0 &&
                                      currentPosInQueue < reviewQueueIndices.length - 1
                                    ) {
                                      setReviewCursorIndex(reviewQueueIndices[currentPosInQueue + 1]);
                                    }
                                  }}
                                  disabled={currentPosInQueue >= reviewQueueIndices.length - 1}
                                  className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border ${
                                    currentPosInQueue >= reviewQueueIndices.length - 1
                                      ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer'
                                  }`}
                                >
                                  <span>Siguiente</span>
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Asignación de empresa en SRM y resolución de duplicado */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                              <Building2 className="w-4 h-4 text-indigo-600" />
                              <span>Vinculación con Empresa en el SRM:</span>
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              {currentReviewContact.discarded ? (
                                <span className="text-xs text-rose-600 font-semibold">
                                  Contacto descartado — restáuralo o márcalo para subir si quieres asignarle empresa
                                </span>
                              ) : (
                                renderCompanyAndDuplicateControls(
                                  currentReviewContact,
                                  activeReviewOriginalIndex
                                )
                              )}
                            </div>
                          </div>

                          {/* Formulario completo editable */}
                          <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                            {renderContactEditFields(
                              currentReviewContact,
                              activeReviewOriginalIndex,
                              false
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Barra inferior fija de decisión rápida */}
                      <div className="px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <span className="text-[11px] text-slate-400 hidden sm:inline">
                          Atajos rápidos: <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-600 font-mono">D</kbd> Descartar ·{' '}
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-600 font-mono">S</kbd> Subir al SRM ·{' '}
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-600 font-mono">←</kbd>{' '}
                          <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-600 font-mono">→</kbd> Navegar
                        </span>

                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={() => advanceReviewAndApply('discard')}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 font-bold text-xs rounded-xl transition-all cursor-pointer"
                          >
                            <Ban className="w-4 h-4" />
                            <span>Descartar y siguiente</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (
                                currentPosInQueue >= 0 &&
                                currentPosInQueue < reviewQueueIndices.length - 1
                              ) {
                                setReviewCursorIndex(reviewQueueIndices[currentPosInQueue + 1]);
                              }
                            }}
                            disabled={currentPosInQueue >= reviewQueueIndices.length - 1}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <span>Dejar pendiente</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => advanceReviewAndApply('include')}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Subir al SRM y siguiente</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              /* ─── MODO MESA DE LISTA A ALTURA COMPLETA (Con barra lateral de empresas y descarte masivo) ─── */
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Panel lateral izquierdo: Limpieza rápida + Empresas detectadas */}
                {showCompanySidebar && (
                  <aside className="hidden lg:flex w-72 xl:w-80 border-r border-slate-200 bg-slate-50/50 flex-col min-h-0 shrink-0">
                    {/* Reglas rápidas de descarte */}
                    <div className="p-3 border-b border-slate-200 space-y-2 shrink-0 bg-white">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                          <Filter className="w-3.5 h-3.5 text-indigo-600" />
                          Limpieza rápida
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowCompanySidebar(false)}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                          title="Ocultar panel lateral"
                        >
                          <PanelLeftClose className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {noCompanyActiveIndices.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setBulkTriageByIndices(noCompanyActiveIndices, 'discard')}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer"
                            title="Descarta todos los contactos que no tienen empresa asociada"
                          >
                            ✕ Sin empresa ({noCompanyActiveIndices.length})
                          </button>
                        )}
                        {noPositionActiveIndices.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setBulkTriageByIndices(noPositionActiveIndices, 'discard')}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer"
                            title="Descarta todos los contactos que no indican cargo/puesto"
                          >
                            ✕ Sin cargo ({noPositionActiveIndices.length})
                          </button>
                        )}
                        {duplicateActiveIndices.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setBulkTriageByIndices(duplicateActiveIndices, 'discard')}
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-colors cursor-pointer"
                            title="Descarta todos los contactos que ya existen en tu SRM"
                          >
                            ✕ Ya en SRM ({duplicateActiveIndices.length})
                          </button>
                        )}
                        {noCompanyActiveIndices.length === 0 &&
                          noPositionActiveIndices.length === 0 &&
                          duplicateActiveIndices.length === 0 && (
                            <span className="text-[11px] text-slate-400">
                              Usa las empresas de abajo para incluir o descartar bloques enteros.
                            </span>
                          )}
                      </div>
                    </div>

                    {/* Lista de empresas del CSV */}
                    <div className="p-2.5 border-b border-slate-200 bg-slate-50 shrink-0 space-y-2">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">
                          Empresas en archivo ({detectedCompanyGroups.length})
                        </span>
                        {companyFilterKey !== null && (
                          <button
                            type="button"
                            onClick={() => setCompanyFilterKey(null)}
                            className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            Ver todas
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={companySidebarSearch}
                          onChange={(e) => setCompanySidebarSearch(e.target.value)}
                          placeholder="Filtrar empresas..."
                          className="w-full pl-7 pr-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
                      {detectedCompanyGroups.map((group) => {
                        const isSelectedFilter = companyFilterKey === group.key;
                        const allGroupDiscarded = group.discarded === group.total;
                        const allGroupIncluded = group.selected === group.total;
                        const isEditingGroup = editingGroupKey === group.key;

                        return (
                          <div
                            key={group.key}
                            className={`px-3 py-2 text-xs transition-colors ${
                              isSelectedFilter
                                ? 'bg-indigo-50/90 border-l-4 border-indigo-600'
                                : allGroupDiscarded
                                ? 'bg-slate-100/60 opacity-65 hover:opacity-100'
                                : 'bg-white hover:bg-slate-50'
                            }`}
                          >
                            {isEditingGroup ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  list="srm-import-empresas-datalist"
                                  value={editingGroupValue}
                                  onChange={(e) => setEditingGroupValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleRenameCompanyGroup(group.indices, editingGroupValue);
                                    } else if (e.key === 'Escape') {
                                      setEditingGroupKey(null);
                                    }
                                  }}
                                  autoFocus
                                  placeholder="Nombre de empresa..."
                                  className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-indigo-400 rounded-lg outline-none font-semibold"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRenameCompanyGroup(group.indices, editingGroupValue)
                                  }
                                  title="Guardar nombre de empresa"
                                  className="p-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingGroupKey(null)}
                                  title="Cancelar"
                                  className="p-1 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCompanyFilterKey(isSelectedFilter ? null : group.key)
                                  }
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p
                                    className={`font-bold truncate ${
                                      allGroupDiscarded
                                        ? 'line-through text-slate-400'
                                        : 'text-slate-800'
                                    }`}
                                    title={group.label}
                                  >
                                    {group.label}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {group.total} contacto{group.total !== 1 ? 's' : ''}
                                    {group.selected > 0 ? ` · ${group.selected} subir` : ''}
                                    {group.discarded > 0 ? ` · ${group.discarded} desc.` : ''}
                                  </p>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingGroupKey(group.key);
                                      setEditingGroupValue(
                                        group.key === NO_COMPANY_FILTER_KEY ? '' : group.label
                                      );
                                    }}
                                    title={`Editar a mano el nombre de empresa para estos ${group.total} contactos`}
                                    className="p-1 rounded-md bg-white hover:bg-indigo-50 text-slate-500 hover:text-indigo-700 border border-slate-200 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  {!allGroupIncluded && (
                                    <button
                                      type="button"
                                      onClick={() => setBulkTriageByIndices(group.indices, 'include')}
                                      title={`Marcar para subir los ${group.total} contactos de ${group.label}`}
                                      className="p-1 rounded-md bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 transition-colors cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                  )}
                                  {allGroupDiscarded ? (
                                    <button
                                      type="button"
                                      onClick={() => setBulkTriageByIndices(group.indices, 'pending')}
                                      title={`Restaurar contactos de ${group.label}`}
                                      className="p-1 rounded-md bg-white hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 border border-slate-200 transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setBulkTriageByIndices(group.indices, 'discard')}
                                      title={`Descartar todos los contactos de ${group.label}`}
                                      className="p-1 rounded-md bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-200 transition-colors cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </aside>
                )}

                {/* Panel derecho principal: Buscador + Barra de selección/descarte masivo + Lista scrollable */}
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
                  {/* Buscador + Acciones masivas sobre visibles */}
                  <div className="p-3 border-b border-slate-200 space-y-2.5 shrink-0 bg-white">
                    <div className="flex flex-wrap items-center gap-2">
                      {!showCompanySidebar && (
                        <button
                          type="button"
                          onClick={() => setShowCompanySidebar(true)}
                          className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                          title="Mostrar panel de empresas y limpieza rápida"
                        >
                          <PanelLeftOpen className="w-3.5 h-3.5" />
                          <span>Empresas</span>
                        </button>
                      )}

                      <div className="relative flex-1 min-w-[220px]">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Buscar por nombre, cargo (ej. Recruiter, Estudiante, Director), empresa, email..."
                          className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                        />
                        {searchTerm && (
                          <button
                            type="button"
                            onClick={() => setSearchTerm('')}
                            className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {activeCompanyGroupLabel && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
                          <Building2 className="w-3.5 h-3.5" />
                          <span className="max-w-[180px] truncate">{activeCompanyGroupLabel}</span>
                          <button
                            type="button"
                            onClick={() => setCompanyFilterKey(null)}
                            className="hover:text-indigo-950 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                    </div>

                    {/* Barra de casilla masiva y descarte en bloque */}
                    {filteredContacts.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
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
                              setBulkTriageByIndices(
                                checkableIndices,
                                e.target.checked ? 'include' : 'pending'
                              )
                            }
                            className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                          />
                          <span className="font-bold text-slate-700">
                            Seleccionar / deseleccionar visibles ({checkableIndices.length})
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {duplicateCount > 0 && filterMode === 'duplicados' && (
                            <div className="flex items-center gap-1 mr-1">
                              <button
                                type="button"
                                onClick={() => handleApplyDuplicateActionToAll('merge')}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer"
                              >
                                Fusionar todos
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApplyDuplicateActionToAll('skip')}
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                              >
                                Omitir todos
                              </button>
                            </div>
                          )}

                          {duplicateCount > 0 && newCount > 0 && filterMode !== 'descartados' && (
                            <button
                              type="button"
                              onClick={handleSelectOnlyNew}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-bold text-slate-600 transition-colors cursor-pointer"
                            >
                              Subir solo nuevos ({newCount})
                            </button>
                          )}

                          {nonDiscardedVisibleIndices.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBulkTriageByIndices(nonDiscardedVisibleIndices, 'discard')
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 hover:border-rose-600 text-[11px] font-bold transition-colors cursor-pointer"
                              title="Descarta de golpe todos los contactos que están visibles ahora mismo con este filtro/búsqueda"
                            >
                              <Ban className="w-3 h-3" />
                              <span>Descartar visibles ({nonDiscardedVisibleIndices.length})</span>
                            </button>
                          )}

                          {discardedVisibleIndices.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBulkTriageByIndices(discardedVisibleIndices, 'pending')
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restaurar visibles ({discardedVisibleIndices.length})</span>
                            </button>
                          )}

                          {filterMode === 'descartados' && previouslyDiscardedCount > 0 && (
                            <button
                              type="button"
                              onClick={handleClearRememberedDiscards}
                              className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer"
                            >
                              Borrar memoria anterior ({previouslyDiscardedCount})
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Lista principal de contactos (ocupa todo el alto restante) */}
                  <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100">
                    {filteredContacts.length === 0 ? (
                      <div className="p-12 text-center space-y-2">
                        <p className="text-sm font-bold text-slate-700">
                          {filterMode === 'pendientes' && pendingCount === 0
                            ? '¡No quedan contactos pendientes por clasificar!'
                            : 'No hay contactos en esta vista con el filtro actual.'}
                        </p>
                        <p className="text-xs text-slate-400">
                          {filterMode === 'pendientes' && pendingCount === 0
                            ? `Tienes ${activeTotalCount} contactos listos para subir y ${discardedCount} descartados.`
                            : 'Prueba cambiando de pestaña arriba o limpiando la búsqueda.'}
                        </p>
                        {filterMode === 'pendientes' && pendingCount === 0 && activeTotalCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setFilterMode('seleccionados')}
                            className="mt-2 px-3.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Ver los {activeTotalCount} seleccionados para subir
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredContacts.map(({ contact, originalIndex }) => {
                        const isEditing = editingIndex === originalIndex;
                        const extraTels = contact.telefonosAdicionales || [];
                        const extraMails = contact.emailsAdicionales || [];
                        const linkedinHref = normalizeLinkedinHref(contact.linkedin);

                        return (
                          <div
                            key={originalIndex}
                            className={`px-4 py-3 text-xs transition-colors ${
                              contact.discarded
                                ? 'bg-rose-50/20 opacity-75'
                                : contact.selected
                                ? 'bg-emerald-50/35'
                                : 'bg-white hover:bg-slate-50/80'
                            }`}
                          >
                            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                              {/* Checkbox + Datos del contacto */}
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={!!contact.selected && !contact.discarded}
                                  onChange={() => toggleContactSelection(originalIndex)}
                                  className="w-4 h-4 mt-0.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer shrink-0"
                                  title="Marcar para subir al SRM"
                                />

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      onClick={() => toggleContactSelection(originalIndex)}
                                      className={`font-bold text-[13px] cursor-pointer ${
                                        contact.discarded
                                          ? 'line-through text-slate-400'
                                          : 'text-slate-900 hover:text-indigo-700'
                                      }`}
                                    >
                                      {contact.nombre}
                                    </span>

                                    {contact.source && (
                                      <span
                                        className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                          contact.source === 'linkedin'
                                            ? 'bg-[#0A66C2]/10 text-[#0A66C2] border-[#0A66C2]/20'
                                            : 'bg-slate-100 text-slate-500 border-slate-200'
                                        }`}
                                      >
                                        {contact.source === 'linkedin'
                                          ? 'LinkedIn'
                                          : contact.source === 'vcard'
                                          ? 'vCard'
                                          : contact.source === 'phone'
                                          ? 'Móvil'
                                          : 'CSV'}
                                      </span>
                                    )}

                                    {linkedinHref && (
                                      <a
                                        href={linkedinHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A66C2] hover:underline"
                                        title="Abrir perfil de LinkedIn en nueva pestaña"
                                      >
                                        <span>Perfil</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}

                                    {contact.previouslyDiscarded && contact.discarded && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                        Descartado anteriormente
                                      </span>
                                    )}

                                    {contact.isDuplicate && contact.duplicateMatch && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                        ⚠️ Ya en SRM: «{contact.duplicateMatch.existingNombre}» ({contact.duplicateMatch.reason})
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 flex-wrap">
                                    {contact.cargo && (
                                      <span className="flex items-center gap-1 text-slate-700 font-medium">
                                        <Briefcase className="w-3 h-3 text-slate-400 shrink-0" />
                                        {contact.cargo}
                                      </span>
                                    )}
                                    {contact.empresaNombre && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCompanyFilterKey(
                                            companyFilterKey === contact.empresaNombre!.trim().toLowerCase()
                                              ? null
                                              : contact.empresaNombre!.trim().toLowerCase()
                                          )
                                        }
                                        title="Clic para filtrar por esta empresa"
                                        className="flex items-center gap-1 text-indigo-700 hover:underline font-semibold cursor-pointer"
                                      >
                                        <Building2 className="w-3 h-3 text-indigo-400 shrink-0" />
                                        {contact.empresaNombre}
                                      </button>
                                    )}
                                    {contact.telefono && (
                                      <span className="flex items-center gap-1">
                                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                        {contact.telefono}
                                        {extraTels.length > 0 && (
                                          <span className="text-[10px] font-bold text-indigo-600">
                                            +{extraTels.length}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    {contact.email && (
                                      <span className="flex items-center gap-1 truncate max-w-[230px]">
                                        <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                        {contact.email}
                                        {extraMails.length > 0 && (
                                          <span className="text-[10px] font-bold text-indigo-600">
                                            +{extraMails.length}
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Controles de fila: Empresa/Duplicado + Editar/Revisar + Subir/Descartar */}
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 xl:pl-0">
                                {renderCompanyAndDuplicateControls(contact, originalIndex)}

                                {!contact.discarded && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingIndex(isEditing ? null : originalIndex)
                                      }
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
                                        setReviewOnlyPending(false);
                                        setReviewCursorIndex(originalIndex);
                                        setViewMode('uno_a_uno');
                                      }}
                                      title="Abrir en vista detallada uno a uno"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border bg-white text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                                    >
                                      <UserCheck className="w-3 h-3" />
                                    </button>
                                  </>
                                )}

                                {/* Botones explícitos de decisión: Subir vs Descartar / Restaurar */}
                                {contact.discarded ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setContactTriage(originalIndex, 'pending')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Restaurar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setContactTriage(originalIndex, 'include')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 transition-colors cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Subir</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setContactTriage(
                                          originalIndex,
                                          contact.selected ? 'pending' : 'include'
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                        contact.selected
                                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                          : 'bg-emerald-50/70 hover:bg-emerald-600 text-emerald-800 hover:text-white border-emerald-200'
                                      }`}
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>{contact.selected ? 'Subir ✓' : 'Subir'}</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setContactTriage(originalIndex, 'discard')}
                                      title="Descartar este contacto para no subirlo al SRM"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-rose-600 text-slate-500 hover:text-white border border-slate-200 hover:border-rose-600 transition-colors cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>Descartar</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Editor desplegable de fila */}
                            {isEditing && !contact.discarded && (
                              <div className="mt-3 ml-7 p-4 bg-white border border-indigo-200 rounded-xl shadow-xs">
                                {renderContactEditFields(contact, originalIndex, true)}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pie del modal */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {parsedContacts.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setParsedContacts([]);
                    setEditingIndex(null);
                    setCompanyFilterKey(null);
                    setViewMode('lista');
                    setReviewCursorIndex(0);
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                >
                  ← Cambiar archivo / origen
                </button>

                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberDiscards}
                    onChange={(e) => setRememberDiscards(e.target.checked)}
                    className="w-3.5 h-3.5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                  />
                  <span>
                    Recordar descartados ({discardedCount}) en futuras exportaciones de LinkedIn
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors text-xs cursor-pointer"
                >
                  Cancelar
                </button>

                {activeTotalCount === 0 && discardedCount > 0 && rememberDiscards && (
                  <button
                    type="button"
                    onClick={handleSaveOnlyDiscardsAndClose}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl transition-colors text-xs cursor-pointer"
                  >
                    Guardar {discardedCount} descartados y cerrar
                  </button>
                )}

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
                      <span>Subiendo al SRM...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>
                        Subir al SRM ({willCreateCount} nuevos
                        {willUpdateCount > 0 ? ` · ${willUpdateCount} actualizar` : ''})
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
                {isCreatingEmpresa ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Crear y Asignar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
