import React, { useState, useRef, useEffect } from 'react';
import { Tag, Plus, X } from 'lucide-react';

interface TagInputProps {
  tags: string[];
  suggestions?: string[];
  onAddTag: (tag: string) => void | Promise<void>;
  onRemoveTag: (tag: string) => void | Promise<void>;
  placeholder?: string;
}

export const TagInput: React.FC<TagInputProps> = ({
  tags,
  suggestions = [],
  onAddTag,
  onRemoveTag,
  placeholder = 'Añadir etiqueta...',
}) => {
  const [inputValue, setInputValue] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredSuggestions = suggestions.filter(
    (s) =>
      s.toLowerCase().includes(inputValue.toLowerCase()) &&
      !tags.some((t) => t.toLowerCase() === s.toLowerCase())
  );

  const handleAdd = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    if (!tags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      onAddTag(trimmed);
    }
    setInputValue('');
    setShowSuggestions(false);
  };

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {tags.length === 0 ? (
          <span className="text-xs text-slate-400 italic">Sin etiquetas asignadas</span>
        ) : (
          tags.map((tag, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full text-xs font-semibold border border-indigo-200"
            >
              <Tag className="w-3 h-3 text-indigo-500" />
              <span>{tag}</span>
              <button
                type="button"
                onClick={() => onRemoveTag(tag)}
                className="text-indigo-400 hover:text-indigo-900 ml-0.5 cursor-pointer"
                title="Quitar etiqueta"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        )}
      </div>

      <div className="relative">
        <div className="flex gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd(inputValue);
              }
            }}
            placeholder={placeholder}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-3 text-xs focus:bg-white focus:border-indigo-500 outline-none transition-all"
          />
          <button
            type="button"
            onClick={() => handleAdd(inputValue)}
            disabled={!inputValue.trim()}
            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-lg text-xs cursor-pointer border border-indigo-200 transition-colors shrink-0 disabled:opacity-50 inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Añadir
          </button>
        </div>

        {showSuggestions && filteredSuggestions.length > 0 && (
          <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 max-h-40 overflow-y-auto">
            <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase">
              Etiquetas existentes:
            </div>
            {filteredSuggestions.slice(0, 12).map((tag) => (
              <button
                key={tag}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleAdd(tag);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 rounded-lg cursor-pointer flex items-center justify-between"
              >
                <span>{tag}</span>
                <span className="text-[10px] text-slate-400 font-medium">+ Añadir</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
