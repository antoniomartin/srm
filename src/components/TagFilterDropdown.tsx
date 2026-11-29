import React, { useState, useRef, useEffect } from 'react';
import { Tag, ChevronDown, Check, X, Search } from 'lucide-react';

interface TagFilterDropdownProps {
  availableTags: { name: string; count: number }[];
  selectedTags: string[];
  onChangeTags: (tags: string[]) => void;
  matchMode: 'AND' | 'OR';
  onChangeMatchMode: (mode: 'AND' | 'OR') => void;
}

export const TagFilterDropdown: React.FC<TagFilterDropdownProps> = ({
  availableTags,
  selectedTags,
  onChangeTags,
  matchMode,
  onChangeMatchMode,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = availableTags.filter((t) =>
    t.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  const toggleTag = (tagName: string) => {
    if (selectedTags.includes(tagName)) {
      onChangeTags(selectedTags.filter((t) => t !== tagName));
    } else {
      onChangeTags([...selectedTags, tagName]);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
          selectedTags.length > 0
            ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
            : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
        }`}
        title="Filtrar por etiquetas"
      >
        <Tag className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">
          {selectedTags.length === 0
            ? 'Etiquetas'
            : `${selectedTags.length} etiq.`}
        </span>
        {selectedTags.length > 0 && (
          <span className="sm:hidden font-bold">{selectedTags.length}</span>
        )}
        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
      </button>

      {isOpen && (
        <div className="fixed inset-x-3 sm:inset-x-auto sm:right-0 sm:absolute top-auto mt-1.5 sm:w-72 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-slate-100 space-y-2">
            <div className="flex items-center justify-between sm:hidden pb-1 border-b border-slate-100">
              <span className="text-[11px] font-bold text-slate-700 uppercase">Filtrar por Etiquetas</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-xs p-1"
              >
                ✕ Cerrar
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar etiqueta..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 pl-8 pr-2.5 text-xs outline-none focus:bg-white focus:border-indigo-500"
              />
            </div>

            {selectedTags.length > 1 && (
              <div className="flex items-center justify-between text-[11px] bg-slate-50 p-1 rounded-lg border border-slate-100">
                <span className="text-slate-500 font-semibold px-1.5">Coincidencia:</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeMatchMode('OR')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                      matchMode === 'OR'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Cualquiera (O)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMatchMode('AND')}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                      matchMode === 'AND'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Todas (Y)
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-400 italic text-center py-4">
                {availableTags.length === 0
                  ? 'No hay etiquetas en esta vista'
                  : 'Sin coincidencias'}
              </p>
            ) : (
              filtered.map((tag) => {
                const isSelected = selectedTags.includes(tag.name);
                return (
                  <button
                    key={tag.name}
                    type="button"
                    onClick={() => toggleTag(tag.name)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 text-indigo-800 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                      <span className="truncate">{tag.name}</span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 ml-2 shrink-0">
                      {tag.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {selectedTags.length > 0 && (
            <div className="p-2 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
              <span className="text-[11px] text-slate-500 font-medium">
                {selectedTags.length} seleccionada(s)
              </span>
              <button
                type="button"
                onClick={() => onChangeTags([])}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" /> Limpiar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
