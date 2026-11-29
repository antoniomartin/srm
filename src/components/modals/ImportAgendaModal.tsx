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
  User, 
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
  Truck
} from 'lucide-react';
import { Contacto, Empresa } from '../../types';
import { 
  isContactPickerSupported, 
  pickContactsFromPhone, 
  parseVCard, 
  checkContactDuplicate, 
  ParsedPhoneContact 
} from '../../utils/phoneAgenda';

interface ImportAgendaModalProps {
  isOpen: boolean;
  onClose: () => void;
  empresas: Empresa[];
  existingContactos: Contacto[];
  onImport: (newContactos: Omit<Contacto, 'id'>[]) => Promise<void>;
  onAddEmpresaRapida?: (nombre: string, tipo: 'fabricante' | 'distribuidor') => Promise<string | undefined>;
}

export const ImportAgendaModal: React.FC<ImportAgendaModalProps> = ({
  isOpen,
  onClose,
  empresas: initialEmpresas,
  existingContactos,
  onImport,
  onAddEmpresaRapida,
}) => {
  // Lista de empresas local (permite reflejar inmediatamente las creadas al vuelo)
  const [localEmpresas, setLocalEmpresas] = useState<Empresa[]>(initialEmpresas);
  useEffect(() => {
    setLocalEmpresas(initialEmpresas);
  }, [initialEmpresas]);

  const [parsedContacts, setParsedContacts] = useState<ParsedPhoneContact[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Empresa general/por defecto seleccionada
  const [defaultEmpresaId, setDefaultEmpresaId] = useState<string>('');
  
  // Estado para el buscador de empresa general
  const [isEmpresaDropdownOpen, setIsEmpresaDropdownOpen] = useState(false);
  const [empresaSearchQuery, setEmpresaSearchQuery] = useState('');
  const empresaDropdownRef = useRef<HTMLDivElement>(null);

  // Modal/formulario para creación rápida de empresa nueva
  const [showCreateEmpresaModal, setShowCreateEmpresaModal] = useState(false);
  const [newEmpresaNombre, setNewEmpresaNombre] = useState('');
  const [newEmpresaTipo, setNewEmpresaTipo] = useState<'fabricante' | 'distribuidor'>('distribuidor');
  const [isCreatingEmpresa, setIsCreatingEmpresa] = useState(false);
  const [targetContactIndexForNewEmpresa, setTargetContactIndexForNewEmpresa] = useState<number | null>(null);

  // Filtros de la lista de contactos
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'todos' | 'nuevos' | 'seleccionados'>('todos');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasContactPicker = useMemo(() => isContactPickerSupported(), []);

  // Cerrar el dropdown de empresa al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (empresaDropdownRef.current && !empresaDropdownRef.current.contains(e.target as Node)) {
        setIsEmpresaDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isOpen) return null;

  // Procesar contactos cargados para marcar duplicados y buscar coincidencias de empresa
  const processLoadedContacts = (contacts: ParsedPhoneContact[]) => {
    const withDupFlags = contacts.map(c => {
      const isDup = checkContactDuplicate(c, existingContactos);
      
      // Buscar si el contacto tiene una empresa en su agenda que ya exista en el SRM
      let matchedEmpresaId: string | undefined = undefined;
      if (c.empresaNombre) {
        const cleanEmp = c.empresaNombre.trim().toLowerCase();
        const found = localEmpresas.find(e => e.nombre.trim().toLowerCase() === cleanEmp);
        if (found?.id) {
          matchedEmpresaId = found.id;
        }
      }

      return {
        ...c,
        isDuplicate: isDup,
        assignedEmpresaId: matchedEmpresaId,
        // Por defecto, solo seleccionamos los que NO sean duplicados
        selected: !isDup,
      };
    });
    setParsedContacts(withDupFlags);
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

  // 2. Carga de archivo vCard (.vcf)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setIsLoading(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const contacts = parseVCard(text);
        if (contacts.length === 0) {
          setErrorMsg('No se encontraron contactos válidos en el archivo .vcf.');
        } else {
          processLoadedContacts(contacts);
        }
      } catch (err: any) {
        setErrorMsg('Error al leer el archivo vCard: ' + (err.message || 'Formato no reconocido.'));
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

  // Alternar selección de un contacto
  const toggleContactSelection = (index: number) => {
    setParsedContacts(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], selected: !updated[index].selected };
      return updated;
    });
  };

  // Asignar empresa individual a un contacto específico
  const setContactEmpresa = (index: number, empresaId: string) => {
    setParsedContacts(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], assignedEmpresaId: empresaId };
      return updated;
    });
  };

  // Seleccionar o deseleccionar todos
  const handleSelectAll = (select: boolean) => {
    setParsedContacts(prev => prev.map(c => ({ ...c, selected: select })));
  };

  // Creación rápida de empresa nueva
  const handleCreateNewEmpresa = async (nombreToCreate?: string, tipoToCreate?: 'fabricante' | 'distribuidor') => {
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
          tipo: tipo,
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
          notas: 'Creada durante importación de agenda.',
          tags: ['Agenda'],
          esTambien: [],
          fecha_creacion: new Date().toISOString(),
        };

        // Agregar a la lista local
        setLocalEmpresas(prev => [...prev, createdEmpresa]);

        // Si se estaba creando para un contacto específico
        if (targetContactIndexForNewEmpresa !== null) {
          setContactEmpresa(targetContactIndexForNewEmpresa, newId);
          setTargetContactIndexForNewEmpresa(null);
        } else {
          // Asignar como empresa por defecto global
          setDefaultEmpresaId(newId);
        }

        // Limpiar estado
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

  // Filtrado de opciones de empresa en el buscador
  const filteredEmpresas = useMemo(() => {
    const q = empresaSearchQuery.toLowerCase().trim();
    if (!q) return localEmpresas;
    return localEmpresas.filter(e => 
      e.nombre.toLowerCase().includes(q) || 
      (e.tipo && e.tipo.toLowerCase().includes(q))
    );
  }, [localEmpresas, empresaSearchQuery]);

  const selectedDefaultEmpresa = localEmpresas.find(e => e.id === defaultEmpresaId);

  // Filtrado de la lista de contactos importados para la visualización
  const filteredContacts = parsedContacts.map((contact, index) => ({ contact, originalIndex: index }))
    .filter(({ contact }) => {
      if (filterMode === 'nuevos' && contact.isDuplicate) return false;
      if (filterMode === 'seleccionados' && !contact.selected) return false;
      if (!searchTerm.trim()) return true;

      const q = searchTerm.toLowerCase();
      return (
        contact.nombre.toLowerCase().includes(q) ||
        (contact.telefono && contact.telefono.toLowerCase().includes(q)) ||
        (contact.email && contact.email.toLowerCase().includes(q)) ||
        (contact.empresaNombre && contact.empresaNombre.toLowerCase().includes(q))
      );
    });

  const selectedCount = parsedContacts.filter(c => c.selected).length;

  // Confirmar e importar al SRM
  const handleConfirmImport = async () => {
    const toImport = parsedContacts.filter(c => c.selected);
    if (toImport.length === 0) return;

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const newContactos: Omit<Contacto, 'id'>[] = toImport.map(item => {
        // Prioridad de asignación de empresa:
        // 1. Asignada específicamente al contacto en la tabla
        // 2. Empresa seleccionada globalmente en la barra superior
        // 3. Coincidencia por nombre detectado en la agenda
        // 4. Primera empresa disponible del SRM
        let empresaIdToUse = item.assignedEmpresaId || defaultEmpresaId;

        if (!empresaIdToUse && item.empresaNombre) {
          const cleanName = item.empresaNombre.trim().toLowerCase();
          const matched = localEmpresas.find(e => e.nombre.trim().toLowerCase() === cleanName);
          if (matched?.id) {
            empresaIdToUse = matched.id;
          }
        }

        if (!empresaIdToUse && localEmpresas.length > 0) {
          empresaIdToUse = localEmpresas[0].id!;
        }

        return {
          nombre: item.nombre || 'Contacto Agenda',
          empresaId: empresaIdToUse || 'sin_empresa',
          cargo: item.cargo || '',
          reportaA: null,
          telefono: item.telefono || '',
          email: item.email || '',
          linkedin: item.linkedin || '',
          foto: '',
          notas: item.notas || (item.empresaNombre ? `Empresa en agenda: ${item.empresaNombre}` : 'Importado desde la agenda telefónica.'),
          notasHistorial: [],
          tags: ['Agenda'],
          estado: 'activo' as const,
        };
      });

      await onImport(newContactos);
      onClose();
    } catch (err: any) {
      setErrorMsg('Error al guardar los contactos importados: ' + (err.message || ''));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Importar desde la Agenda del Teléfono</h3>
              <p className="text-xs text-slate-500">
                {parsedContacts.length > 0 
                  ? `${parsedContacts.length} contactos detectados` 
                  : 'Sincroniza contactos directamente desde tu móvil o archivo vCard'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mensaje de error si ocurre */}
        {errorMsg && (
          <div className="mx-5 mt-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">{errorMsg}</div>
          </div>
        )}

        {/* Cuerpo del modal */}
        <div className="p-5 flex-1 min-h-0 overflow-y-auto space-y-4">
          {/* PASO 1: Selección del origen si aún no se han cargado contactos */}
          {parsedContacts.length === 0 ? (
            <div className="py-6 space-y-6 max-w-xl mx-auto">
              {/* Opción A: Selector Nativo del Teléfono (si está disponible) */}
              {hasContactPicker ? (
                <div className="p-5 bg-gradient-to-br from-indigo-50/60 to-purple-50/60 border border-indigo-100 rounded-2xl text-center space-y-3">
                  <div className="w-12 h-12 mx-auto bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-md shadow-indigo-200">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Abrir Agenda de este Teléfono</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Tu navegador móvil soporta acceso directo a tus contactos. Pulsa para elegir los contactos que deseas añadir al SRM.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenPhonePicker}
                    disabled={isLoading}
                    className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-100 transition-all cursor-pointer flex items-center justify-center gap-2 mx-auto"
                  >
                    {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                    <span>{isLoading ? 'Abriendo agenda...' : 'Seleccionar Contactos del Móvil'}</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-700">Acceso nativo desde navegador móvil</p>
                    <p className="text-slate-500 mt-0.5">
                      Para abrir la agenda directamente desde la web, accede desde el navegador Chrome en Android. En iPhone (iOS) y ordenadores, utiliza la opción inferior mediante archivo <strong>.vcf (vCard)</strong>.
                    </p>
                  </div>
                </div>
              )}

              {/* Opción B: Subida de archivo vCard (.vcf) */}
              <div className="p-6 border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-2xl text-center space-y-3 transition-colors bg-slate-50/50">
                <div className="w-12 h-12 mx-auto bg-slate-100 text-slate-600 rounded-2xl flex items-center justify-center">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">Subir archivo de contactos (.vcf / vCard)</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Exporta tus contactos desde la app Contactos de iPhone/Android o Google Contacts y sube el archivo aquí.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>Seleccionar archivo .vcf</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".vcf, .vcard, text/vcard"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          ) : (
            /* PASO 2: Lista de contactos detectados para revisar y asignar empresa */
            <div className="space-y-4">
              {/* Barra superior de configuración con BUSCADOR DE EMPRESA Y CREACIÓN RÁPIDA */}
              <div className="p-4 bg-gradient-to-r from-slate-50 to-indigo-50/30 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Selector y buscador de empresa general */}
                  <div className="flex-1 relative" ref={empresaDropdownRef}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Empresa asignada a la importación:</span>
                      </label>
                      {onAddEmpresaRapida && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetContactIndexForNewEmpresa(null);
                            setNewEmpresaNombre('');
                            setShowCreateEmpresaModal(true);
                          }}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Añadir nueva empresa</span>
                        </button>
                      )}
                    </div>

                    {/* Botón trigger del buscador de empresas */}
                    <div 
                      onClick={() => setIsEmpresaDropdownOpen(prev => !prev)}
                      className={`flex items-center justify-between px-3 py-2 bg-white border rounded-xl text-xs font-semibold cursor-pointer shadow-2xs transition-all ${
                        isEmpresaDropdownOpen ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {selectedDefaultEmpresa ? (
                          <>
                            {selectedDefaultEmpresa.tipo === 'fabricante' ? (
                              <Factory className="w-4 h-4 text-indigo-500 shrink-0" />
                            ) : (
                              <Truck className="w-4 h-4 text-emerald-500 shrink-0" />
                            )}
                            <span className="text-slate-900 font-bold truncate">
                              {selectedDefaultEmpresa.nombre}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 capitalize shrink-0">
                              {selectedDefaultEmpresa.tipo}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">
                            🔍 Detectada en agenda o primera disponible (Pulsa para buscar/elegir)
                          </span>
                        )}
                      </div>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isEmpresaDropdownOpen ? 'rotate-180' : ''}`} />
                    </div>

                    {/* Menú desplegable con BUSCADOR Y BOTÓN DE NUEVA EMPRESA */}
                    {isEmpresaDropdownOpen && (
                      <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-fadeIn text-xs">
                        {/* Input del buscador */}
                        <div className="p-2.5 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2">
                          <Search className="w-4 h-4 text-slate-400 shrink-0" />
                          <input
                            type="text"
                            value={empresaSearchQuery}
                            onChange={(e) => setEmpresaSearchQuery(e.target.value)}
                            placeholder="Buscar empresa por nombre o tipo..."
                            autoFocus
                            className="w-full bg-transparent border-none outline-none text-xs font-medium text-slate-800 placeholder-slate-400"
                          />
                          {empresaSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setEmpresaSearchQuery('')}
                              className="text-slate-400 hover:text-slate-600 text-xs font-bold"
                            >
                              ✕
                            </button>
                          )}
                        </div>

                        {/* Lista de empresas encontradas */}
                        <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                          {/* Opción para limpiar selección / usar la detectada */}
                          <div
                            onClick={() => {
                              setDefaultEmpresaId('');
                              setIsEmpresaDropdownOpen(false);
                            }}
                            className={`px-3 py-2 cursor-pointer transition-colors flex items-center justify-between ${
                              !defaultEmpresaId ? 'bg-indigo-50/70 text-indigo-700 font-bold' : 'hover:bg-slate-50 text-slate-600'
                            }`}
                          >
                            <span>Detectada en la agenda de cada contacto (o primera disponible)</span>
                            {!defaultEmpresaId && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                          </div>

                          {filteredEmpresas.map(emp => {
                            const isSelected = emp.id === defaultEmpresaId;
                            return (
                              <div
                                key={emp.id}
                                onClick={() => {
                                  setDefaultEmpresaId(emp.id!);
                                  setIsEmpresaDropdownOpen(false);
                                  setEmpresaSearchQuery('');
                                }}
                                className={`px-3 py-2 cursor-pointer transition-colors flex items-center justify-between ${
                                  isSelected ? 'bg-indigo-50/70 text-indigo-700 font-bold' : 'hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-2 truncate">
                                  {emp.tipo === 'fabricante' ? (
                                    <Factory className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                  ) : (
                                    <Truck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                  )}
                                  <span className="truncate">{emp.nombre}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 capitalize">
                                    {emp.tipo}
                                  </span>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />}
                                </div>
                              </div>
                            );
                          })}

                          {filteredEmpresas.length === 0 && (
                            <div className="p-4 text-center text-slate-500">
                              <p>No se encontraron empresas con "{empresaSearchQuery}"</p>
                            </div>
                          )}
                        </div>

                        {/* Pie del desplegable: Opción para crear empresa directamente con el texto buscado */}
                        {onAddEmpresaRapida && empresaSearchQuery.trim() && (
                          <div className="p-2.5 bg-indigo-50/60 border-t border-indigo-100 flex items-center justify-between gap-2">
                            <span className="text-indigo-900 font-semibold truncate text-[11px]">
                              ¿No existe? Crear <strong>"{empresaSearchQuery.trim()}"</strong>
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleCreateNewEmpresa(empresaSearchQuery, 'fabricante')}
                                disabled={isCreatingEmpresa}
                                className="px-2 py-1 bg-white hover:bg-indigo-600 hover:text-white border border-indigo-200 text-indigo-700 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Factory className="w-3 h-3" />
                                <span>Fabricante</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCreateNewEmpresa(empresaSearchQuery, 'distribuidor')}
                                disabled={isCreatingEmpresa}
                                className="px-2 py-1 bg-white hover:bg-emerald-600 hover:text-white border border-emerald-200 text-emerald-700 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Truck className="w-3 h-3" />
                                <span>Distribuidor</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Acciones de selección masiva */}
                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                    <button
                      type="button"
                      onClick={() => handleSelectAll(selectedCount !== parsedContacts.length)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer text-xs shadow-2xs"
                    >
                      {selectedCount === parsedContacts.length ? (
                        <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{selectedCount === parsedContacts.length ? 'Desmarcar todos' : 'Seleccionar todos'}</span>
                    </button>
                    <span className="text-xs font-bold text-slate-600 bg-white px-2.5 py-2 border border-slate-200 rounded-xl">
                      {selectedCount} / {parsedContacts.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Filtros rápidos y buscador en los contactos */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filtrar por nombre, teléfono, email o empresa..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                  />
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                  {(['todos', 'nuevos', 'seleccionados'] as const).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFilterMode(mode)}
                      className={`px-2 py-1 rounded-md capitalize transition-all cursor-pointer ${
                        filterMode === mode ? 'bg-white text-indigo-600 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lista interactiva de contactos detectados */}
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {filteredContacts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No hay contactos que coincidan con el filtro.
                  </div>
                ) : (
                  filteredContacts.map(({ contact, originalIndex }) => {
                    const assignedEmp = localEmpresas.find(e => e.id === contact.assignedEmpresaId) || selectedDefaultEmpresa;

                    return (
                      <div
                        key={originalIndex}
                        className={`p-3 flex items-center justify-between gap-3 text-xs transition-colors ${
                          contact.selected ? 'bg-indigo-50/30' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div 
                          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                          onClick={() => toggleContactSelection(originalIndex)}
                        >
                          <input
                            type="checkbox"
                            checked={!!contact.selected}
                            onChange={() => {}} // Manejado por contenedor
                            className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 truncate">
                                {contact.nombre}
                              </span>
                              {contact.isDuplicate && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                                  ⚠️ Ya existe en SRM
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
                              {contact.telefono && (
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-slate-400" />
                                  {contact.telefono}
                                </span>
                              )}
                              {contact.email && (
                                <span className="flex items-center gap-1 truncate max-w-[180px]">
                                  <Mail className="w-3 h-3 text-slate-400" />
                                  {contact.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Asignación de empresa para este contacto específico */}
                        <div className="shrink-0 flex items-center gap-2">
                          {/* Si el contacto traía una empresa en la agenda que no existe en el SRM, dar botón para crearla */}
                          {contact.empresaNombre && !localEmpresas.some(e => e.nombre.toLowerCase().trim() === contact.empresaNombre?.toLowerCase().trim()) && onAddEmpresaRapida && (
                            <button
                              type="button"
                              onClick={() => {
                                setNewEmpresaNombre(contact.empresaNombre || '');
                                setTargetContactIndexForNewEmpresa(originalIndex);
                                setShowCreateEmpresaModal(true);
                              }}
                              title={`Crear la empresa "${contact.empresaNombre}" detectada en la agenda`}
                              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Crear "{contact.empresaNombre}"</span>
                            </button>
                          )}

                          {/* Selector compacto de empresa para afinar individualmente */}
                          <select
                            value={contact.assignedEmpresaId || defaultEmpresaId || ''}
                            onChange={(e) => setContactEmpresa(originalIndex, e.target.value)}
                            className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer max-w-[150px] truncate"
                          >
                            <option value="">
                              {defaultEmpresaId 
                                ? `Global: ${selectedDefaultEmpresa?.nombre || 'Empresa'}` 
                                : 'Detectada o primera'}
                            </option>
                            {localEmpresas.map(emp => (
                              <option key={emp.id} value={emp.id}>
                                {emp.nombre} ({emp.tipo})
                              </option>
                            ))}
                          </select>

                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            contact.selected ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-400'
                          }`}>
                            {contact.selected ? 'Incluir' : 'Omitir'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pie del modal con acciones */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3">
          {parsedContacts.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setParsedContacts([])}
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
                  disabled={selectedCount === 0 || isSaving}
                  className={`px-5 py-2 font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer ${
                    selectedCount === 0 || isSaving
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-100'
                  }`}
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Guardando contactos...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Importar {selectedCount} contactos</span>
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
                  <button
                    type="button"
                    onClick={() => setNewEmpresaTipo('fabricante')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      newEmpresaTipo === 'fabricante'
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-700 ring-2 ring-indigo-200'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Factory className="w-3.5 h-3.5" />
                    <span>Fabricante</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewEmpresaTipo('distribuidor')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      newEmpresaTipo === 'distribuidor'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700 ring-2 ring-emerald-200'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Distribuidor</span>
                  </button>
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
