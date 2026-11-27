import React, { useState, useMemo } from 'react';
import {
  Tag, Pencil, Trash2, AlertCircle, Check, X, ChevronDown, ChevronUp,
  Search, HelpCircle, GitMerge, Plus, ExternalLink, Sparkles
} from 'lucide-react';
import { Empresa, Contacto, Interaccion } from '../types';

type TagScope = 'todos' | 'empresas' | 'contactos' | 'interacciones';
type TagSort = 'count_desc' | 'count_asc' | 'name_asc' | 'name_desc';

interface TagManagerProps {
  empresas: Empresa[];
  contactos: Contacto[];
  interacciones: Interaccion[];
  onUpdateEmpresa: (empresa: Empresa) => Promise<void>;
  onUpdateContacto: (contacto: Contacto) => Promise<void>;
  onUpdateInteraccion: (interaccion: Interaccion) => Promise<void>;
  onOpenEmpresa: (id: string) => void;
  onOpenContacto: (id: string) => void;
  onOpenInteraccion: (id: string) => void;
  onFilterByTag?: (scope: 'empresas' | 'contactos' | 'interacciones', tag: string) => void;
}

interface TagEntry {
  name: string;
  empresas: Empresa[];
  contactos: Contacto[];
  interacciones: Interaccion[];
  totalCount: number;
}

const normalizeForDuplicate = (str: string) =>
  str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export const TagManager: React.FC<TagManagerProps> = ({
  empresas,
  contactos,
  interacciones,
  onUpdateEmpresa,
  onUpdateContacto,
  onUpdateInteraccion,
  onOpenEmpresa,
  onOpenContacto,
  onOpenInteraccion,
  onFilterByTag,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<TagScope>('todos');
  const [sortBy, setSortBy] = useState<TagSort>('count_desc');

  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [newTagName, setNewTagName] = useState('');
  const [mergingTag, setMergingTag] = useState<string | null>(null);
  const [mergeTargetTag, setMergeTargetTag] = useState('');
  const [expandedTag, setExpandedTag] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Bulk assign modal/panel state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignTagName, setAssignTagName] = useState('');
  const [assignEntityScope, setAssignEntityScope] = useState<'empresas' | 'contactos' | 'interacciones'>('empresas');
  const [assignSearch, setAssignSearch] = useState('');
  const [assignSelectedIds, setAssignSelectedIds] = useState<string[]>([]);

  const [customConfirm, setCustomConfirm] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const askConfirmation = (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    isDestructive: boolean = true,
    confirmLabel: string = 'Eliminar',
    cancelLabel: string = 'Cancelar'
  ) => {
    setCustomConfirm({
      isOpen: true,
      title,
      message,
      confirmLabel,
      cancelLabel,
      isDestructive,
      onConfirm: async () => {
        await onConfirm();
        setCustomConfirm((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // Group and count tags across Empresas, Contactos and Interacciones
  const tagList: TagEntry[] = useMemo(() => {
    const map: Record<string, TagEntry> = {};

    const ensureEntry = (raw: string) => {
      const t = raw.trim();
      if (!t) return null;
      if (!map[t]) {
        map[t] = {
          name: t,
          empresas: [],
          contactos: [],
          interacciones: [],
          totalCount: 0,
        };
      }
      return map[t];
    };

    empresas.forEach((emp) => {
      (emp.tags || []).forEach((tag) => {
        const entry = ensureEntry(tag);
        if (entry && !entry.empresas.some((e) => e.id === emp.id)) {
          entry.empresas.push(emp);
        }
      });
    });

    contactos.forEach((cont) => {
      (cont.tags || []).forEach((tag) => {
        const entry = ensureEntry(tag);
        if (entry && !entry.contactos.some((c) => c.id === cont.id)) {
          entry.contactos.push(cont);
        }
      });
    });

    interacciones.forEach((inter) => {
      (inter.tags || []).forEach((tag) => {
        const entry = ensureEntry(tag);
        if (entry && !entry.interacciones.some((i) => i.id === inter.id)) {
          entry.interacciones.push(inter);
        }
      });
    });

    return Object.values(map).map((entry) => ({
      ...entry,
      totalCount: entry.empresas.length + entry.contactos.length + entry.interacciones.length,
    }));
  }, [empresas, contactos, interacciones]);

  // Detect duplicate / similar tags (same normalized name, e.g. "Tornillería" vs "tornilleria")
  const duplicateGroups = useMemo(() => {
    const groups: Record<string, TagEntry[]> = {};
    tagList.forEach((entry) => {
      const key = normalizeForDuplicate(entry.name);
      if (!groups[key]) groups[key] = [];
      groups[key].push(entry);
    });
    return Object.values(groups)
      .filter((g) => g.length > 1)
      .map((g) => g.sort((a, b) => b.totalCount - a.totalCount));
  }, [tagList]);

  // Filter and sort tags
  const filteredTags = useMemo(() => {
    let list = [...tagList];

    if (scopeFilter === 'empresas') {
      list = list.filter((t) => t.empresas.length > 0);
    } else if (scopeFilter === 'contactos') {
      list = list.filter((t) => t.contactos.length > 0);
    } else if (scopeFilter === 'interacciones') {
      list = list.filter((t) => t.interacciones.length > 0);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((t) => t.name.toLowerCase().includes(q));
    }

    const getCountForScope = (t: TagEntry) => {
      if (scopeFilter === 'empresas') return t.empresas.length;
      if (scopeFilter === 'contactos') return t.contactos.length;
      if (scopeFilter === 'interacciones') return t.interacciones.length;
      return t.totalCount;
    };

    list.sort((a, b) => {
      if (sortBy === 'count_desc') return getCountForScope(b) - getCountForScope(a) || a.name.localeCompare(b.name);
      if (sortBy === 'count_asc') return getCountForScope(a) - getCountForScope(b) || a.name.localeCompare(b.name);
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
      return 0;
    });

    return list;
  }, [tagList, scopeFilter, searchQuery, sortBy]);

  // Helper to replace or remove a tag globally in parallel
  const replaceTagGlobally = async (sourceNames: string[], targetName: string | null) => {
    setIsSaving(true);
    try {
      const sourceSet = new Set(sourceNames);
      const promises: Promise<void>[] = [];

      empresas.forEach((emp) => {
        if (emp.tags?.some((t) => sourceSet.has(t.trim()))) {
          const updated = emp.tags
            .map((t) => (sourceSet.has(t.trim()) ? targetName : t))
            .filter((t): t is string => Boolean(t && t.trim()));
          promises.push(onUpdateEmpresa({ ...emp, tags: Array.from(new Set(updated)) }));
        }
      });

      contactos.forEach((cont) => {
        if (cont.tags?.some((t) => sourceSet.has(t.trim()))) {
          const updated = cont.tags
            .map((t) => (sourceSet.has(t.trim()) ? targetName : t))
            .filter((t): t is string => Boolean(t && t.trim()));
          promises.push(onUpdateContacto({ ...cont, tags: Array.from(new Set(updated)) }));
        }
      });

      interacciones.forEach((inter) => {
        if (inter.tags?.some((t) => sourceSet.has(t.trim()))) {
          const updated = inter.tags
            .map((t) => (sourceSet.has(t.trim()) ? targetName : t))
            .filter((t): t is string => Boolean(t && t.trim()));
          promises.push(onUpdateInteraccion({ ...inter, tags: Array.from(new Set(updated)) }));
        }
      });

      await Promise.all(promises);
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartRename = (name: string) => {
    setMergingTag(null);
    setEditingTag(name);
    setNewTagName(name);
  };

  const handleCancelRename = () => {
    setEditingTag(null);
    setNewTagName('');
  };

  const handleRenameTag = async (oldName: string) => {
    const trimmedNew = newTagName.trim();
    if (!trimmedNew || trimmedNew === oldName) {
      handleCancelRename();
      return;
    }
    try {
      await replaceTagGlobally([oldName], trimmedNew);
      if (expandedTag === oldName) setExpandedTag(trimmedNew);
      handleCancelRename();
    } catch (err) {
      console.error('Error al renombrar etiqueta:', err);
    }
  };

  const handleStartMerge = (name: string) => {
    setEditingTag(null);
    setMergingTag(name);
    const firstOther = tagList.find((t) => t.name !== name)?.name || '';
    setMergeTargetTag(firstOther);
  };

  const handleConfirmMerge = async (sourceName: string) => {
    const target = mergeTargetTag.trim();
    if (!target || target === sourceName) {
      setMergingTag(null);
      return;
    }
    try {
      await replaceTagGlobally([sourceName], target);
      if (expandedTag === sourceName) setExpandedTag(target);
      setMergingTag(null);
    } catch (err) {
      console.error('Error al fusionar etiqueta:', err);
    }
  };

  const handleDeleteTag = (entry: TagEntry) => {
    askConfirmation(
      '¿Eliminar Etiqueta Globalmente?',
      `¿Estás seguro de que deseas eliminar la etiqueta "${entry.name}" de todos los registros asociados (${entry.empresas.length} empresas, ${entry.contactos.length} contactos, ${entry.interacciones.length} interacciones)?`,
      async () => {
        try {
          await replaceTagGlobally([entry.name], null);
          if (expandedTag === entry.name) setExpandedTag(null);
        } catch (err) {
          console.error('Error al eliminar etiqueta:', err);
        }
      }
    );
  };

  const handleUnifyDuplicates = async (group: TagEntry[]) => {
    const canonical = group[0].name;
    const others = group.slice(1).map((g) => g.name);
    await replaceTagGlobally(others, canonical);
  };

  const handleRemoveFromSingle = async (
    scope: 'empresas' | 'contactos' | 'interacciones',
    item: Empresa | Contacto | Interaccion,
    tagName: string
  ) => {
    setIsSaving(true);
    try {
      const updatedTags = (item.tags || []).filter((t) => t.trim() !== tagName);
      if (scope === 'empresas') {
        await onUpdateEmpresa({ ...(item as Empresa), tags: updatedTags });
      } else if (scope === 'contactos') {
        await onUpdateContacto({ ...(item as Contacto), tags: updatedTags });
      } else {
        await onUpdateInteraccion({ ...(item as Interaccion), tags: updatedTags });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const openAssignForTag = (tagName = '', defaultScope: 'empresas' | 'contactos' | 'interacciones' = 'empresas') => {
    setAssignTagName(tagName);
    setAssignEntityScope(defaultScope);
    setAssignSearch('');
    setAssignSelectedIds([]);
    setShowAssignModal(true);
  };

  const handleExecuteBulkAssign = async () => {
    const tag = assignTagName.trim();
    if (!tag || assignSelectedIds.length === 0) return;

    setIsSaving(true);
    try {
      const idSet = new Set(assignSelectedIds);
      const promises: Promise<void>[] = [];

      if (assignEntityScope === 'empresas') {
        empresas.forEach((emp) => {
          if (emp.id && idSet.has(emp.id)) {
            const current = emp.tags || [];
            if (!current.some((t) => t.toLowerCase() === tag.toLowerCase())) {
              promises.push(onUpdateEmpresa({ ...emp, tags: [...current, tag] }));
            }
          }
        });
      } else if (assignEntityScope === 'contactos') {
        contactos.forEach((cont) => {
          if (cont.id && idSet.has(cont.id)) {
            const current = cont.tags || [];
            if (!current.some((t) => t.toLowerCase() === tag.toLowerCase())) {
              promises.push(onUpdateContacto({ ...cont, tags: [...current, tag] }));
            }
          }
        });
      } else {
        interacciones.forEach((inter) => {
          if (inter.id && idSet.has(inter.id)) {
            const current = inter.tags || [];
            if (!current.some((t) => t.toLowerCase() === tag.toLowerCase())) {
              promises.push(onUpdateInteraccion({ ...inter, tags: [...current, tag] }));
            }
          }
        });
      }

      await Promise.all(promises);
      setShowAssignModal(false);
    } finally {
      setIsSaving(false);
    }
  };

  const assignCandidates = useMemo(() => {
    const q = assignSearch.toLowerCase().trim();
    const tagLower = assignTagName.trim().toLowerCase();

    if (assignEntityScope === 'empresas') {
      return empresas
        .filter((e) => e.id && (!q || e.nombre.toLowerCase().includes(q) || (e.ciudad || '').toLowerCase().includes(q)))
        .map((e) => ({
          id: e.id!,
          label: e.nombre,
          sublabel: `${e.tipo} · ${e.ciudad || 'Sin ciudad'}`,
          alreadyHas: tagLower ? (e.tags || []).some((t) => t.toLowerCase() === tagLower) : false,
        }));
    }
    if (assignEntityScope === 'contactos') {
      return contactos
        .filter((c) => c.id && (!q || c.nombre.toLowerCase().includes(q) || (c.cargo || '').toLowerCase().includes(q)))
        .map((c) => {
          const empName = empresas.find((e) => e.id === c.empresaId)?.nombre || 'Sin empresa';
          return {
            id: c.id!,
            label: c.nombre,
            sublabel: `${c.cargo || 'Sin cargo'} · ${empName}`,
            alreadyHas: tagLower ? (c.tags || []).some((t) => t.toLowerCase() === tagLower) : false,
          };
        });
    }
    return interacciones
      .filter((i) => i.id && (!q || i.asunto.toLowerCase().includes(q)))
      .map((i) => ({
        id: i.id!,
        label: i.asunto,
        sublabel: `${i.tipo} · ${i.fecha}`,
        alreadyHas: tagLower ? (i.tags || []).some((t) => t.toLowerCase() === tagLower) : false,
      }));
  }, [assignEntityScope, assignSearch, assignTagName, empresas, contactos, interacciones]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <Tag className="w-4 h-4 text-indigo-500" />
            Gestión Global de Etiquetas (Empresas, Contactos e Interacciones)
          </h4>
          <p className="text-slate-500 text-[11px] mt-1">
            Renombra, fusiona duplicados, asigna en lote o filtra etiquetas en todo tu SRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAssignForTag('', scopeFilter === 'todos' ? 'empresas' : scopeFilter)}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Nueva / Asignar en lote
          </button>
        </div>
      </div>

      {/* Filters & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Scope pills */}
        <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
          {([
            { id: 'todos', label: 'Todas' },
            { id: 'empresas', label: '🏢 Empresas' },
            { id: 'contactos', label: '👤 Contactos' },
            { id: 'interacciones', label: '💬 Interacciones' },
          ] as { id: TagScope; label: string }[]).map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setScopeFilter(sc.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                scopeFilter === sc.id
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar etiqueta..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 pl-8 pr-3 text-xs outline-none focus:bg-white focus:border-indigo-500 transition-all"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TagSort)}
            className="bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs font-semibold text-slate-600 outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="count_desc">Más usadas</option>
            <option value="count_asc">Menos usadas</option>
            <option value="name_asc">Nombre (A-Z)</option>
            <option value="name_desc">Nombre (Z-A)</option>
          </select>
        </div>
      </div>

      {/* Duplicate Detection Banner */}
      {duplicateGroups.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>Se detectaron {duplicateGroups.length} grupo(s) de etiquetas similares (mayúsculas o tildes):</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {duplicateGroups.map((group, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs"
              >
                <span className="text-slate-700 font-medium">
                  {group.map((g) => `"${g.name}" (${g.totalCount})`).join(' + ')}
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleUnifyDuplicates(group)}
                  className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded text-[11px] font-bold cursor-pointer transition-colors"
                >
                  Unificar en "{group[0].name}"
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {isSaving && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-700 flex items-center gap-2 animate-pulse">
          <HelpCircle className="w-4 h-4 animate-spin" />
          <span>Sincronizando cambios en paralelo con la base de datos...</span>
        </div>
      )}

      {/* Main List of Tags */}
      <div className="space-y-2">
        {filteredTags.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs italic">
            {searchQuery
              ? 'No se encontraron etiquetas que coincidan con la búsqueda.'
              : 'No hay etiquetas registradas en este ámbito.'}
          </div>
        ) : (
          filteredTags.map((tag) => {
            const isEditing = editingTag === tag.name;
            const isMerging = mergingTag === tag.name;
            const isExpanded = expandedTag === tag.name;

            return (
              <div
                key={tag.name}
                className={`border rounded-xl transition-all overflow-hidden ${
                  isExpanded ? 'border-indigo-200 bg-indigo-50/10' : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                {/* Header Row */}
                <div className="p-3.5 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => setExpandedTag(isExpanded ? null : tag.name)}
                      className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>

                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1 max-w-md">
                        <input
                          type="text"
                          value={newTagName}
                          onChange={(e) => setNewTagName(e.target.value)}
                          className="bg-white border border-indigo-500 rounded-lg py-1 px-2.5 text-xs outline-none focus:ring-1 focus:ring-indigo-500 flex-1 font-medium text-slate-800"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameTag(tag.name);
                            if (e.key === 'Escape') handleCancelRename();
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameTag(tag.name)}
                          disabled={isSaving || !newTagName.trim()}
                          className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer disabled:bg-slate-200"
                          title="Guardar nombre"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelRename}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-lg transition-colors cursor-pointer"
                          title="Cancelar"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : isMerging ? (
                      <div className="flex flex-wrap items-center gap-1.5 flex-1">
                        <span className="text-xs font-bold text-slate-600">Fusionar "{tag.name}" en:</span>
                        <select
                          value={mergeTargetTag}
                          onChange={(e) => setMergeTargetTag(e.target.value)}
                          className="bg-white border border-indigo-400 rounded-lg py-1 px-2 text-xs font-semibold text-slate-800 outline-none"
                        >
                          {tagList
                            .filter((t) => t.name !== tag.name)
                            .map((t) => (
                              <option key={t.name} value={t.name}>
                                {t.name} ({t.totalCount})
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleConfirmMerge(tag.name)}
                          disabled={isSaving || !mergeTargetTag}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Fusionar
                        </button>
                        <button
                          type="button"
                          onClick={() => setMergingTag(null)}
                          className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-lg cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                          🏷️ {tag.name}
                        </span>
                        {tag.empresas.length > 0 && (
                          <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                            {tag.empresas.length} {tag.empresas.length === 1 ? 'empresa' : 'empresas'}
                          </span>
                        )}
                        {tag.contactos.length > 0 && (
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full">
                            {tag.contactos.length} {tag.contactos.length === 1 ? 'contacto' : 'contactos'}
                          </span>
                        )}
                        {tag.interacciones.length > 0 && (
                          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full">
                            {tag.interacciones.length} {tag.interacciones.length === 1 ? 'interacción' : 'interacciones'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1">
                    {!isEditing && !isMerging && (
                      <>
                        <button
                          type="button"
                          onClick={() => openAssignForTag(tag.name, scopeFilter === 'todos' ? 'empresas' : scopeFilter)}
                          disabled={isSaving}
                          className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                          title="Asignar esta etiqueta a más registros"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartRename(tag.name)}
                          disabled={isSaving}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                          title="Renombrar etiqueta globalmente"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {tagList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleStartMerge(tag.name)}
                            disabled={isSaving}
                            className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                            title="Fusionar con otra etiqueta"
                          >
                            <GitMerge className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteTag(tag)}
                      disabled={isSaving}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      title="Eliminar etiqueta globalmente"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/40 p-3.5 space-y-4">
                    {/* Empresas */}
                    {tag.empresas.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            🏢 Empresas ({tag.empresas.length})
                          </p>
                          {onFilterByTag && (
                            <button
                              type="button"
                              onClick={() => onFilterByTag('empresas', tag.name)}
                              className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              Ver en Empresas <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                          {tag.empresas.map((emp) => (
                            <div
                              key={emp.id}
                              onClick={() => onOpenEmpresa(emp.id!)}
                              className="p-2.5 bg-white border border-slate-200 rounded-lg hover:border-indigo-400 transition-all cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-800 truncate">{emp.nombre}</p>
                                <p className="text-[9px] font-mono text-slate-400 uppercase mt-0.5 truncate">
                                  {emp.tipo} · {emp.ciudad || 'Sin ciudad'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFromSingle('empresas', emp, tag.name);
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                                title="Quitar etiqueta de esta empresa"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Contactos */}
                    {tag.contactos.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            👤 Contactos ({tag.contactos.length})
                          </p>
                          {onFilterByTag && (
                            <button
                              type="button"
                              onClick={() => onFilterByTag('contactos', tag.name)}
                              className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              Ver en Contactos <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                          {tag.contactos.map((cont) => (
                            <div
                              key={cont.id}
                              onClick={() => onOpenContacto(cont.id!)}
                              className="p-2.5 bg-white border border-slate-200 rounded-lg hover:border-emerald-400 transition-all cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-800 truncate">{cont.nombre}</p>
                                <p className="text-[9px] font-mono text-slate-400 uppercase mt-0.5 truncate">
                                  {cont.cargo || 'Sin cargo'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFromSingle('contactos', cont, tag.name);
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                                title="Quitar etiqueta de este contacto"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Interacciones */}
                    {tag.interacciones.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            💬 Interacciones ({tag.interacciones.length})
                          </p>
                          {onFilterByTag && (
                            <button
                              type="button"
                              onClick={() => onFilterByTag('interacciones', tag.name)}
                              className="text-[11px] font-bold text-amber-600 hover:text-amber-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              Ver en Interacciones <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                          {tag.interacciones.map((inter) => (
                            <div
                              key={inter.id}
                              onClick={() => onOpenInteraccion(inter.id!)}
                              className="p-2.5 bg-white border border-slate-200 rounded-lg hover:border-amber-400 transition-all cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-800 truncate">{inter.asunto}</p>
                                <p className="text-[9px] font-mono text-slate-400 uppercase mt-0.5 truncate">
                                  {inter.tipo} · {inter.fecha}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFromSingle('interacciones', inter, tag.name);
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer shrink-0"
                                title="Quitar etiqueta de esta interacción"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bulk Assign Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[95] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Tag className="w-4 h-4 text-indigo-600" /> Asignar etiqueta en lote
              </h3>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                  Nombre de la etiqueta
                </label>
                <input
                  type="text"
                  value={assignTagName}
                  onChange={(e) => setAssignTagName(e.target.value)}
                  placeholder="Ej. ISO 9001, VIP, Urgente..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-xs font-semibold outline-none focus:bg-white focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">
                  ¿A qué registros aplicar?
                </label>
                <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                  {([
                    { id: 'empresas', label: '🏢 Empresas' },
                    { id: 'contactos', label: '👤 Contactos' },
                    { id: 'interacciones', label: '💬 Interacciones' },
                  ] as const).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setAssignEntityScope(sc.id);
                        setAssignSelectedIds([]);
                      }}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                        assignEntityScope === sc.id
                          ? 'bg-white text-indigo-600 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={assignSearch}
                    onChange={(e) => setAssignSearch(e.target.value)}
                    placeholder="Buscar registros..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 pl-8 pr-3 text-xs outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div className="border border-slate-200 rounded-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {assignCandidates.map((cand) => {
                    const checked = assignSelectedIds.includes(cand.id);
                    return (
                      <label
                        key={cand.id}
                        className={`flex items-center justify-between p-2.5 text-xs cursor-pointer hover:bg-slate-50 ${
                          cand.alreadyHas ? 'opacity-60 bg-slate-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            disabled={cand.alreadyHas}
                            checked={checked || cand.alreadyHas}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setAssignSelectedIds((prev) => [...prev, cand.id]);
                              } else {
                                setAssignSelectedIds((prev) => prev.filter((id) => id !== cand.id));
                              }
                            }}
                            className="rounded text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{cand.label}</p>
                            <p className="text-[10px] text-slate-400 truncate">{cand.sublabel}</p>
                          </div>
                        </div>
                        {cand.alreadyHas && (
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full shrink-0">
                            Ya asignada
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-semibold">
                {assignSelectedIds.length} seleccionado(s)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!assignTagName.trim() || assignSelectedIds.length === 0 || isSaving}
                  onClick={handleExecuteBulkAssign}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  Aplicar Etiqueta
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Confirmation Modal */}
      {customConfirm.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4 transition-all duration-300 animate-fadeIn text-left font-sans">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden transform scale-100 transition-all">
            <div className="p-6">
              <div className="flex items-start gap-4">
                <div
                  className={`p-3 rounded-xl shrink-0 ${
                    customConfirm.isDestructive
                      ? 'bg-rose-50 text-rose-600 border border-rose-100'
                      : 'bg-indigo-50 text-indigo-600 border border-indigo-100'
                  }`}
                >
                  <AlertCircle className="w-6 h-6 animate-bounce" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-950">{customConfirm.title}</h3>
                  <p className="text-sm text-slate-500 mt-2 leading-relaxed">{customConfirm.message}</p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCustomConfirm((prev) => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-sm cursor-pointer"
              >
                {customConfirm.cancelLabel || 'Cancelar'}
              </button>
              <button
                type="button"
                onClick={() => customConfirm.onConfirm()}
                className={`px-4 py-2 text-sm font-bold text-white rounded-xl shadow-sm transition-all cursor-pointer ${
                  customConfirm.isDestructive
                    ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-100'
                    : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-100'
                }`}
              >
                {customConfirm.confirmLabel || 'Aceptar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
