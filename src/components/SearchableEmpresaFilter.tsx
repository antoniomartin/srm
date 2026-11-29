/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, X, Check, Building2, MapPin } from 'lucide-react';
import { Empresa } from '../types';

export interface SearchableEmpresaFilterProps {
  empresas: Empresa[];
  selectedEmpresaId: string;
  onSelectEmpresa: (empresaId: string) => void;
  className?: string;
}

export const SearchableEmpresaFilter: React.FC<SearchableEmpresaFilterProps> = ({
  empresas,
  selectedEmpresaId,
  onSelectEmpresa,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close dropdown on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  const selectedEmpresa = selectedEmpresaId !== 'todos'
    ? empresas.find((e) => e.id === selectedEmpresaId)
    : null;

  // Filter companies by search query (name, type, city, province)
  const filteredEmpresas = empresas.filter((emp) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const nameMatch = (emp.nombre || '').toLowerCase().includes(q);
    const tipoMatch = (emp.tipo || '').toLowerCase().includes(q);
    const ciudadMatch = (emp.ciudad || '').toLowerCase().includes(q);
    const provMatch = (emp.provincia || '').toLowerCase().includes(q);
    const tagsMatch = (emp.tags || []).some((t) => t.toLowerCase().includes(q));
    return nameMatch || tipoMatch || ciudadMatch || provMatch || tagsMatch;
  });

  const handleSelect = (id: string) => {
    onSelectEmpresa(id);
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectEmpresa('todos');
    setSearchQuery('');
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Botón selector principal */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className={`flex items-center gap-1.5 py-1 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-2xs border select-none max-w-[220px] sm:max-w-[280px] ${
          selectedEmpresa
            ? 'bg-indigo-50/80 border-indigo-300 text-indigo-800 hover:bg-indigo-100/70 hover:border-indigo-400'
            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
        }`}
        title={selectedEmpresa ? `Empresa: ${selectedEmpresa.nombre}` : 'Filtrar por empresa'}
      >
        <span className="shrink-0 text-xs">🏢</span>
        <span className="truncate flex-1">
          {selectedEmpresa ? selectedEmpresa.nombre : 'Todas las empresas'}
        </span>

        {selectedEmpresa ? (
          <button
            type="button"
            onClick={handleClear}
            className="p-0.5 hover:bg-indigo-200/60 rounded text-indigo-500 hover:text-indigo-800 transition-colors ml-0.5 shrink-0"
            title="Quitar filtro de empresa"
          >
            <X className="w-3 h-3" />
          </button>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-indigo-600' : ''
            }`}
          />
        )}
      </div>

      {/* Popover desplegable con buscador */}
      {isOpen && (
        <div className="fixed inset-x-3 sm:inset-x-auto sm:left-0 sm:absolute z-50 mt-1 sm:w-80 max-w-[calc(100vw-1.5rem)] max-h-80 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-fade-in">
          {/* Cabecera con campo de búsqueda */}
          <div className="p-2 bg-slate-50 border-b border-slate-150 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre, ciudad, tipo..."
              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 placeholder-slate-400 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-600 rounded text-xs shrink-0"
                title="Limpiar búsqueda"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-slate-600 text-xs px-1 font-bold shrink-0 sm:hidden"
              title="Cerrar"
            >
              ✕
            </button>
          </div>

          {/* Opción 'Todas las empresas' */}
          <button
            type="button"
            onClick={() => handleSelect('todos')}
            className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center justify-between border-b border-slate-100 transition-colors cursor-pointer ${
              selectedEmpresaId === 'todos'
                ? 'bg-indigo-50/80 text-indigo-700 font-bold'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <span>🏢</span>
              <span>Todas las empresas ({empresas.length})</span>
            </span>
            {selectedEmpresaId === 'todos' && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
          </button>

          {/* Listado de empresas filtradas */}
          <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
            {filteredEmpresas.length === 0 ? (
              <div className="py-6 px-3 text-center">
                <p className="text-xs text-slate-500">
                  No se encontraron empresas para "{searchQuery}"
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-1.5 text-[11px] text-indigo-600 hover:underline font-bold"
                >
                  Ver todas las empresas
                </button>
              </div>
            ) : (
              filteredEmpresas.map((emp) => {
                const isSelected = emp.id === selectedEmpresaId;
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => handleSelect(emp.id!)}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/90 text-indigo-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 mr-2">
                      <p className="truncate font-semibold">{emp.nombre}</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400 mt-0.5">
                        <span className="capitalize">
                          {emp.tipo === 'fabricante' ? '🏭 Fabricante' : '🚚 Distribuidor'}
                        </span>
                        {(emp.ciudad || emp.provincia) && (
                          <span className="flex items-center gap-0.5 text-slate-400">
                            • {emp.ciudad || emp.provincia}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {/* Pie de contador */}
          <div className="p-1.5 bg-slate-50 border-t border-slate-150 flex items-center justify-between text-[10px] font-medium text-slate-400 px-3">
            <span>
              {filteredEmpresas.length} {filteredEmpresas.length === 1 ? 'empresa' : 'empresas'}
            </span>
            {selectedEmpresa && (
              <button
                type="button"
                onClick={() => handleSelect('todos')}
                className="text-indigo-600 hover:underline font-bold cursor-pointer"
              >
                Limpiar filtro
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
