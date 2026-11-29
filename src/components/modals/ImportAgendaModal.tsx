/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo } from 'react';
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
  FileText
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
}

export const ImportAgendaModal: React.FC<ImportAgendaModalProps> = ({
  isOpen,
  onClose,
  empresas,
  existingContactos,
  onImport,
}) => {
  const [parsedContacts, setParsedContacts] = useState<ParsedPhoneContact[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [defaultEmpresaId, setDefaultEmpresaId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'todos' | 'nuevos' | 'seleccionados'>('todos');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasContactPicker = useMemo(() => isContactPickerSupported(), []);

  if (!isOpen) return null;

  // Procesar contactos cargados para marcar duplicados
  const processLoadedContacts = (contacts: ParsedPhoneContact[]) => {
    const withDupFlags = contacts.map(c => {
      const isDup = checkContactDuplicate(c, existingContactos);
      return {
        ...c,
        isDuplicate: isDup,
        // Por defecto, solo seleccionamos los que NO sean duplicados
        selected: !isDup,
      };
    });
    setParsedContacts(withDupFlags);
  };

  // 1. Manejador para Contact Picker API nativa (Móvil)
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

  // 2. Manejador para carga de archivo vCard (.vcf)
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

  // Seleccionar o deseleccionar todos
  const handleSelectAll = (select: boolean) => {
    setParsedContacts(prev => prev.map(c => ({ ...c, selected: select })));
  };

  // Filtrado de la lista para búsqueda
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
      // Normalizar cada contacto al formato de Contacto de Firestore
      const newContactos: Omit<Contacto, 'id'>[] = toImport.map(item => {
        // Buscar si existe una empresa con el nombre detectado
        let empresaIdToUse = defaultEmpresaId;
        if (!empresaIdToUse && item.empresaNombre) {
          const matchedEmpresa = empresas.find(e => 
            e.nombre.toLowerCase().trim() === item.empresaNombre?.toLowerCase().trim()
          );
          if (matchedEmpresa?.id) {
            empresaIdToUse = matchedEmpresa.id;
          }
        }

        // Si no hay empresa asignada, asignamos la primera empresa disponible o una genérica
        if (!empresaIdToUse && empresas.length > 0) {
          empresaIdToUse = empresas[0].id!;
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
          notas: item.notas || 'Importado desde la agenda telefónica.',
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
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 animate-scaleUp"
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
            /* PASO 2: Lista de contactos detectados para revisar y seleccionar */
            <div className="space-y-3">
              {/* Barra de control superior */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectAll(selectedCount !== parsedContacts.length)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    {selectedCount === parsedContacts.length ? (
                      <CheckSquare className="w-3.5 h-3.5 text-indigo-600" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{selectedCount === parsedContacts.length ? 'Desmarcar todos' : 'Seleccionar todos'}</span>
                  </button>

                  <span className="font-semibold text-slate-600">
                    {selectedCount} de {parsedContacts.length} seleccionados
                  </span>
                </div>

                {/* Asignación de empresa por defecto */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 shrink-0 font-medium">Asignar a empresa:</span>
                  <select
                    value={defaultEmpresaId}
                    onChange={(e) => setDefaultEmpresaId(e.target.value)}
                    className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">Detectada o primera disponible</option>
                    {empresas.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Filtros rápidos y buscador */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar en contactos detectados..."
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
                  filteredContacts.map(({ contact, originalIndex }) => (
                    <div
                      key={originalIndex}
                      onClick={() => toggleContactSelection(originalIndex)}
                      className={`p-3 flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer ${
                        contact.selected ? 'bg-indigo-50/30' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={!!contact.selected}
                          onChange={() => {}} // Manejado por el onClick del contenedor
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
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

                          <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                            {contact.cargo && (
                              <span className="flex items-center gap-1">
                                <Briefcase className="w-3 h-3 text-slate-400" />
                                {contact.cargo}
                              </span>
                            )}
                            {contact.empresaNombre && (
                              <span className="flex items-center gap-1 text-slate-600 font-medium">
                                <Building2 className="w-3 h-3 text-slate-400" />
                                {contact.empresaNombre}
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

                      <div className="shrink-0 text-right">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          contact.selected ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-400'
                        }`}>
                          {contact.selected ? 'Incluir' : 'Omitir'}
                        </span>
                      </div>
                    </div>
                  ))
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
    </div>
  );
};
