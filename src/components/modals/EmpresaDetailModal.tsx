/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  X, Save, Trash2, Tag, Plus, File, MapPin, Check, Sparkles, AlertCircle, AlertTriangle,
  Search, Phone, Mail, ExternalLink, Calendar, Upload, FileText, Clock, ShieldCheck,
  Building2, Loader2, DollarSign, Users, Landmark, CreditCard, Building, CheckCircle2, ChevronDown, ArrowLeft, Pencil
} from 'lucide-react';
import { 
  Empresa, Contacto, Interaccion, Documento, Relacion, EmpresaTipo, EmpresaEstado,
  UNSPSC_OPTIONS, UnspscCode, NotaItem, DireccionSecundaria 
} from '../../types';
import { UNSPSC_SEGMENTS, searchUnspscCatalog } from '../../data/unspscData';
import { OrganigramaTree } from './OrganigramaTree';
import { NotasManager, NotasDraftHandle } from '../NotasManager';
import { checkVatVies } from '../../services/viesService';
import { searchUnspscOnDemand, getUnspscSegmentsOnDemand } from '../../services/unspscService';
import { AiAutofillBox, ExtractedEmpresaData } from '../AiAutofillBox';
import type { ActiveFichaGuard } from '../FichasModales';
import { getFormerContactosForEmpresa, getIncomingContactosForEmpresa, isContactLeftByCompanyChange } from '../../utils/companyLinks';
import { findDuplicateEmpresa } from '../../utils/companyDuplicates';

const PAISES = [
  "España", "Portugal", "Francia", "Alemania", "Italia", "Reino Unido", 
  "Estados Unidos", "México", "Colombia", "Argentina", "Perú", "Chile", 
  "Ecuador", "Venezuela", "Bélgica", "Países Bajos", "Suiza", "Austria", 
  "Suecia", "Noruega", "Dinamarca", "Finlandia", "Irlanda", "Polonia", 
  "Rumanía", "Grecia", "Turquía", "Marruecos", "Andorra", "Canadá", 
  "Brasil", "Uruguay", "Bolivia", "Paraguay", "Panamá", "Costa Rica", 
  "Guatemala", "Honduras", "El Salvador", "Nicaragua", "Cuba", 
  "República Dominicana", "Puerto Rico", "China", "Japón", "Corea del Sur", 
  "India", "Australia", "Nueva Zelanda", "Sudáfrica"
];

interface RelacionAutocompleteProps {
  empresas: Empresa[];
  tipoEsperado: 'fabricante' | 'distribuidor';
  onSelectExisting: (id: string) => Promise<void>;
  onCreateAndSelect: (nombre: string) => Promise<void>;
  alreadyLinkedIds: string[];
  currentEmpresaId: string;
  placeholder: string;
}

const RelacionAutocomplete: React.FC<RelacionAutocompleteProps> = ({
  empresas,
  tipoEsperado,
  onSelectExisting,
  onCreateAndSelect,
  alreadyLinkedIds,
  currentEmpresaId,
  placeholder,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = empresas.filter((e) => {
    const isOfTipo = e.tipo === tipoEsperado || (e.esTambien || []).includes(tipoEsperado);
    if (!isOfTipo) return false;
    if (e.id === currentEmpresaId) return false;
    if (alreadyLinkedIds.includes(e.id || '')) return false;
    if (!query.trim()) return true;

    const cleanQuery = query.toLowerCase().trim();
    return (
      e.nombre.toLowerCase().includes(cleanQuery) ||
      (e.nit && e.nit.toLowerCase().includes(cleanQuery)) ||
      (e.unspscCodes || []).some(
        (u) =>
          u.code.toLowerCase().includes(cleanQuery) ||
          u.name.toLowerCase().includes(cleanQuery) ||
          (u.segment && u.segment.toLowerCase().includes(cleanQuery))
      )
    );
  });

  const handleSelect = async (id: string) => {
    await onSelectExisting(id);
    setQuery('');
    setIsOpen(false);
  };

  const handleCreate = async (name: string) => {
    if (!name.trim() || isCreating) return;
    setIsCreating(true);
    try {
      await onCreateAndSelect(name.trim());
      setQuery('');
      setIsOpen(false);
    } catch (err) {
      console.error(err);
    } finally {
      setIsCreating(false);
    }
  };

  const exactMatch = query.trim()
    ? empresas.some((e) => e.nombre.toLowerCase() === query.toLowerCase().trim())
    : false;

  return (
    <div ref={containerRef} className="relative flex-1">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className="w-full bg-white border border-slate-200 rounded-lg py-2 pl-3 pr-8 text-xs focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto py-1 text-slate-800">
          {filtered.length > 0 ? (
            <div className="py-1">
              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50">
                Sugerencias ({filtered.length})
              </div>
              {filtered.map((emp) => (
                <div
                  key={emp.id}
                  onClick={() => handleSelect(emp.id!)}
                  className="px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer flex items-center justify-between transition-colors"
                >
                  <div>
                    <p className="font-semibold text-slate-700">{emp.nombre}</p>
                    <p className="text-[10px] text-slate-400">
                      {emp.ciudad || 'Sin ciudad'} {emp.pais ? `· ${emp.pais}` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] font-medium text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-150">
                    Vincular
                  </span>
                </div>
              ))}
            </div>
          ) : (
            query.trim() && (
              <div className="px-3 py-2 text-xs text-slate-400 italic">
                No hay empresas existentes que coincidan.
              </div>
            )
          )}

          {query.trim() && !exactMatch && (
            <div className="border-t border-slate-100 mt-1 pt-1">
              <div
                onClick={() => handleCreate(query)}
                className="px-3 py-2.5 text-xs bg-indigo-50/50 hover:bg-indigo-50 text-indigo-700 font-semibold cursor-pointer flex items-center gap-2 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="truncate">
                    Crear nueva empresa: <span className="font-bold underline">"{query.trim()}"</span>
                  </p>
                  <p className="text-[10px] text-indigo-500 font-normal">
                    Se creará como tipo "{tipoEsperado === 'distribuidor' ? '🚚 distribuidor' : '🏭 fabricante'}" y se vinculará automáticamente.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export interface EmpresaDetailModalProps {
  guardRef?: React.MutableRefObject<ActiveFichaGuard | null>;
  selectedEmpresa: Empresa | null;
  isCreating?: boolean;
  onCreateEmpresa?: (emp: Omit<Empresa, 'id'>) => Promise<string | undefined>;
  onClose: () => void;
  empresas: Empresa[];
  contactos: Contacto[];
  interacciones: Interaccion[];
  documentos: Documento[];
  relaciones: Relacion[];
  scores: { [id: string]: { nivel: string; label: string; dias: number | null } };
  onUpdateEmpresa: (emp: Empresa) => Promise<void>;
  onDeleteEmpresa: (id: string) => Promise<void>;
  onOpenContacto?: (id: string) => void;
  onOpenCreateContacto?: (empresaId: string) => void;
  onOpenInteraccion?: (id: string) => void;
  onOpenEmpresa?: (id: string) => void;
  onAddRelacion: (fabId: string, distId: string, pref: 'si' | 'no') => Promise<void>;
  onAddEmpresaRapida: (nombre: string, tipo: EmpresaTipo) => Promise<string | undefined>;
  onUpdateRelacion: (rel: Relacion) => Promise<void>;
  onDeleteRelacion: (id: string) => Promise<void>;
  onAddDocumento: (empId: string, nombre: string, url: string, caducidad: string | null) => Promise<void>;
  onDeleteDocumento: (id: string) => Promise<void>;
  onGeocodeManual: (empId: string) => void;
  onGeneratePDF: (emp: Empresa) => void | Promise<void>;
  onUpdateContacto: (cont: Contacto) => Promise<void>;
  onUpdateInteraccion: (inter: Interaccion) => Promise<void>;
  hasHistory?: boolean;
  askConfirmation: (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
}
 
const mapCountryToCode = (countryName: string): string => {
  const norm = (countryName || '').trim().toLowerCase();
  if (norm.includes('portugal')) return 'PT';
  if (norm.includes('francia') || norm.includes('france')) return 'FR';
  if (norm.includes('alemania') || norm.includes('germany') || norm.includes('deutschland')) return 'DE';
  if (norm.includes('italia') || norm.includes('italy')) return 'IT';
  if (norm.includes('países bajos') || norm.includes('holanda') || norm.includes('netherlands')) return 'NL';
  if (norm.includes('bélgica') || norm.includes('belgium')) return 'BE';
  if (norm.includes('austria')) return 'AT';
  if (norm.includes('irlanda') || norm.includes('ireland')) return 'IE';
  if (norm.includes('polonia') || norm.includes('poland')) return 'PL';
  if (norm.includes('suecia') || norm.includes('sweden')) return 'SE';
  if (norm.includes('dinamarca') || norm.includes('denmark')) return 'DK';
  if (norm.includes('finlandia') || norm.includes('finland')) return 'FI';
  if (norm.includes('grecia') || norm.includes('greece')) return 'EL';
  if (norm.includes('república checa') || norm.includes('czech')) return 'CZ';
  if (norm.includes('rumanía') || norm.includes('romania')) return 'RO';
  if (norm.includes('hungría') || norm.includes('hungary')) return 'HU';
  return 'ES';
};

const isNameSimilar = (name1: string, name2: string): boolean => {
  const norm1 = (name1 || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(s\.?l\.?u?|s\.?a\.?|sociedad limitada|sociedad anonima|gmbh|sas|srl|b\.?v\.?|ltd|corp|inc)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();

  const norm2 = (name2 || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(s\.?l\.?u?|s\.?a\.?|sociedad limitada|sociedad anonima|gmbh|sas|srl|b\.?v\.?|ltd|corp|inc)\b/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();

  if (!norm1 || !norm2) return false;
  return norm1 === norm2 || norm1.includes(norm2) || norm2.includes(norm1);
};

export const EmpresaDetailModal: React.FC<EmpresaDetailModalProps> = ({
  guardRef,
  selectedEmpresa,
  isCreating = false,
  onCreateEmpresa,
  onClose,
  empresas,
  contactos,
  interacciones,
  documentos,
  relaciones,
  scores,
  onUpdateEmpresa,
  onDeleteEmpresa,
  onOpenContacto,
  onOpenCreateContacto,
  onOpenInteraccion,
  onOpenEmpresa,
  onAddRelacion,
  onAddEmpresaRapida,
  onUpdateRelacion,
  onDeleteRelacion,
  onAddDocumento,
  onDeleteDocumento,
  onGeocodeManual,
  onGeneratePDF,
  onUpdateContacto,
  onUpdateInteraccion,
  hasHistory = false,
  askConfirmation,
}) => {
  // Local state for all fields (supports immediate creation & smooth editing)
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [localNombre, setLocalNombre] = useState(selectedEmpresa?.nombre || '');
  const [localTipo, setLocalTipo] = useState<EmpresaTipo>(selectedEmpresa?.tipo || 'fabricante');
  const [localEsTambien, setLocalEsTambien] = useState<EmpresaTipo[]>(selectedEmpresa?.esTambien || []);
  const [localEstado, setLocalEstado] = useState<EmpresaEstado>(selectedEmpresa?.estado || 'prospecto');
  const [estadoSeleccionado, setEstadoSeleccionado] = useState<string>(selectedEmpresa?.estado || 'prospecto');
  const [localNit, setLocalNit] = useState(selectedEmpresa?.nit || '');
  const [localDuns, setLocalDuns] = useState(selectedEmpresa?.duns || '');
  const [localGrupo, setLocalGrupo] = useState(selectedEmpresa?.grupo || '');
  const [localDireccion, setLocalDireccion] = useState(selectedEmpresa?.direccion || '');
  const [localCp, setLocalCp] = useState(selectedEmpresa?.cp || '');
  const [localCiudad, setLocalCiudad] = useState(selectedEmpresa?.ciudad || '');
  const [localProvincia, setLocalProvincia] = useState(selectedEmpresa?.provincia || '');
  const [localPais, setLocalPais] = useState(selectedEmpresa?.pais || 'España');
  const [localTelefono, setLocalTelefono] = useState(selectedEmpresa?.telefono || '');
  const [localEmail, setLocalEmail] = useState(selectedEmpresa?.email || '');
  const [localWeb, setLocalWeb] = useState(selectedEmpresa?.web || '');
  const [localNotas, setLocalNotas] = useState(selectedEmpresa?.notas || '');
  const [localNotasHistorial, setLocalNotasHistorial] = useState<NotaItem[]>(
    selectedEmpresa?.notasHistorial || []
  );
  const [localTags, setLocalTags] = useState<string[]>(selectedEmpresa?.tags || []);
  const [localUnspscCodes, setLocalUnspscCodes] = useState<UnspscCode[]>(selectedEmpresa?.unspscCodes || []);

  // Campos corporativos y financieros
  const [localFacturacion, setLocalFacturacion] = useState(selectedEmpresa?.facturacion || '');
  const [localEmpleados, setLocalEmpleados] = useState(selectedEmpresa?.empleados || '');
  const [localAnoFundacion, setLocalAnoFundacion] = useState(selectedEmpresa?.anoFundacion || '');
  const [localFormaJuridica, setLocalFormaJuridica] = useState(selectedEmpresa?.formaJuridica || '');
  const [localCnae, setLocalCnae] = useState(selectedEmpresa?.cnae || '');
  const [localCapitalSocial, setLocalCapitalSocial] = useState(selectedEmpresa?.capitalSocial || '');

  // Condiciones comerciales y de pago
  const [localPlazoPago, setLocalPlazoPago] = useState(selectedEmpresa?.plazoPago || '');
  const [localMetodoPago, setLocalMetodoPago] = useState(selectedEmpresa?.metodoPago || '');
  const [localIban, setLocalIban] = useState(selectedEmpresa?.iban || '');

  // Sedes adicionales y almacenes
  const [localOtrasDirecciones, setLocalOtrasDirecciones] = useState<DireccionSecundaria[]>(
    selectedEmpresa?.otrasDirecciones || []
  );
  const [showAddDireccionModal, setShowAddDireccionModal] = useState(false);
  const [editingSedeId, setEditingSedeId] = useState<string | null>(null);
  const [newSedeNombre, setNewSedeNombre] = useState('');
  const [newSedeDireccion, setNewSedeDireccion] = useState('');
  const [newSedeCp, setNewSedeCp] = useState('');
  const [newSedeCiudad, setNewSedeCiudad] = useState('');
  const [newSedeProvincia, setNewSedeProvincia] = useState('');
  const [newSedeTelefono, setNewSedeTelefono] = useState('');
  const [newSedeNotas, setNewSedeNotas] = useState('');

  // VIES verification state
  const [isCheckingVies, setIsCheckingVies] = useState(false);
  const [viesResult, setViesResult] = useState<{
    valid: boolean;
    message: string;
    name?: string;
    address?: string;
    requestDate?: string;
  } | null>(() => {
    if (selectedEmpresa?.viesValido !== undefined) {
      return {
        valid: selectedEmpresa.viesValido,
        message: selectedEmpresa.viesValido
          ? '✓ NIF Operador Intracomunitario activo en VIES (Comisión Europea)'
          : '⚠️ NIF no registrado en el censo VIES de la Unión Europea',
        name: selectedEmpresa.viesNombreOficial,
        address: selectedEmpresa.viesDireccionOficial,
        requestDate: selectedEmpresa.viesFechaConsulta,
      };
    }
    return null;
  });

  // Performance evaluation state
  const [evalPlazos, setEvalPlazos] = useState(0);
  const [evalCalidad, setEvalCalidad] = useState(0);
  const [evalFlexibilidad, setEvalFlexibilidad] = useState(0);
  const [evalComentarios, setEvalComentarios] = useState('');
  const [isSavingEval, setIsSavingEval] = useState(false);
  const [evalSaveSuccess, setEvalSaveSuccess] = useState(false);

  // Country suggestions
  const [showCountrySuggestions, setShowCountrySuggestions] = useState(false);

  // Tags state
  const [newTagInput, setNewTagInput] = useState('');
  const [showTagSuggestions, setShowTagSuggestions] = useState(false);

  // UNSPSC search, segment filter and manual
  const [unspscSearch, setUnspscSearch] = useState('');
  const [selectedUnspscSegment, setSelectedUnspscSegment] = useState('');
  const [unspscShowDropdown, setUnspscShowDropdown] = useState(false);
  const [showManualUnspsc, setShowManualUnspsc] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [manualName, setManualName] = useState('');
  const [dynamicUnspscOptions, setDynamicUnspscOptions] = useState<UnspscCode[]>([]);
  const [officialSegments, setOfficialSegments] = useState<{ segmentCode: string; name: string }[]>([]);
  const [isSearchingUnspsc, setIsSearchingUnspsc] = useState(false);
  const unspscDropdownRef = useRef<HTMLDivElement>(null);
  const notasDraftRef = useRef<NotasDraftHandle | null>(null);

  // Creation feedback
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSavingNew, setIsSavingNew] = useState(false);

  // Document upload state
  const [showAddDocForm, setShowAddDocForm] = useState(false);
  const [docNombre, setDocNombre] = useState('');
  const [docCaducidad, setDocCaducidad] = useState('');
  const [docUrl, setDocUrl] = useState('');

  // Inline interaction forms
  const [showAddInterFormEmp, setShowAddInterFormEmp] = useState(false);
  const [newInterFormEmp, setNewInterFormEmp] = useState({
    asunto: '',
    tipo: 'reunion' as 'reunion' | 'llamada' | 'email' | 'feria',
    fecha: new Date().toISOString().slice(0, 10),
    contactoId: '',
    descripcion: '',
    estado: 'pendiente' as 'pendiente' | 'completada',
  });

  // Sync state when selectedEmpresa changes or creation mode is entered
  useEffect(() => {
    setCreateError(null);
    setLocalNombre(selectedEmpresa?.nombre || '');
    setLocalTipo(selectedEmpresa?.tipo || 'fabricante');
    setLocalEsTambien(selectedEmpresa?.esTambien || []);
    setLocalEstado(selectedEmpresa?.estado || 'prospecto');
    setEstadoSeleccionado(selectedEmpresa?.estado || 'prospecto');
    setLocalNit(selectedEmpresa?.nit || '');
    setLocalGrupo(selectedEmpresa?.grupo || '');
    setLocalDireccion(selectedEmpresa?.direccion || '');
    setLocalCp(selectedEmpresa?.cp || '');
    setLocalCiudad(selectedEmpresa?.ciudad || '');
    setLocalProvincia(selectedEmpresa?.provincia || '');
    setLocalPais(selectedEmpresa?.pais || 'España');
    setLocalTelefono(selectedEmpresa?.telefono || '');
    setLocalEmail(selectedEmpresa?.email || '');
    setLocalWeb(selectedEmpresa?.web || '');
    setLocalNotas(selectedEmpresa?.notas || '');
    setLocalNotasHistorial(selectedEmpresa?.notasHistorial || []);
    setLocalTags(selectedEmpresa?.tags || []);
    setLocalUnspscCodes(selectedEmpresa?.unspscCodes || []);

    setLocalFacturacion(selectedEmpresa?.facturacion || '');
    setLocalEmpleados(selectedEmpresa?.empleados || '');
    setLocalAnoFundacion(selectedEmpresa?.anoFundacion || '');
    setLocalFormaJuridica(selectedEmpresa?.formaJuridica || '');
    setLocalCnae(selectedEmpresa?.cnae || '');
    setLocalCapitalSocial(selectedEmpresa?.capitalSocial || '');
    setLocalPlazoPago(selectedEmpresa?.plazoPago || '');
    setLocalMetodoPago(selectedEmpresa?.metodoPago || '');
    setLocalIban(selectedEmpresa?.iban || '');
    setLocalOtrasDirecciones(selectedEmpresa?.otrasDirecciones || []);
    setViesResult(
      selectedEmpresa?.viesValido !== undefined
        ? {
            valid: selectedEmpresa.viesValido,
            message: selectedEmpresa.viesValido
              ? '✓ NIF Operador Intracomunitario activo en VIES (Comisión Europea)'
              : '⚠️ NIF no registrado en el censo VIES de la Unión Europea',
            name: selectedEmpresa.viesNombreOficial,
            address: selectedEmpresa.viesDireccionOficial,
            requestDate: selectedEmpresa.viesFechaConsulta,
          }
        : null
    );

    setEvalPlazos(selectedEmpresa?.evaluacion?.plazos || 0);
    setEvalCalidad(selectedEmpresa?.evaluacion?.calidad || 0);
    setEvalFlexibilidad(selectedEmpresa?.evaluacion?.flexibilidad || 0);
    setEvalComentarios(selectedEmpresa?.evaluacion?.comentarios || '');
    setEvalSaveSuccess(false);
    setShowAddInterFormEmp(false);
    setShowAddDocForm(false);
    setLocalDuns(selectedEmpresa?.duns || '');
  }, [selectedEmpresa, isCreating]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (unspscDropdownRef.current && !unspscDropdownRef.current.contains(event.target as Node)) {
        setUnspscShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    getUnspscSegmentsOnDemand().then((segs) => {
      if (segs.length > 0) setOfficialSegments(segs);
    });
  }, []);

  useEffect(() => {
    const delayDebounce = setTimeout(async () => {
      setIsSearchingUnspsc(true);
      try {
        const codes = await searchUnspscOnDemand(unspscSearch, selectedUnspscSegment);
        setDynamicUnspscOptions(codes);
      } catch (err) {
        console.error('Error searching UNSPSC:', err);
      } finally {
        setIsSearchingUnspsc(false);
      }
    }, unspscSearch.trim() ? 300 : 0);

    return () => clearTimeout(delayDebounce);
  }, [unspscSearch, selectedUnspscSegment]);

  // Duplicate supplier detection in creation mode
  const duplicateMatch = useMemo(() => {
    if (!isCreating) return null;
    return findDuplicateEmpresa(
      {
        nombre: localNombre,
        nit: localNit,
        duns: localDuns,
        email: localEmail,
        web: localWeb,
      },
      empresas,
      selectedEmpresa?.id
    );
  }, [isCreating, localNombre, localNit, localDuns, localEmail, localWeb, empresas, selectedEmpresa?.id]);
  const duplicateEmpresa = duplicateMatch?.empresa || null;

  const allExistingTags = useMemo(() => {
    const tagsSet = new Set<string>();
    empresas.forEach((emp) => {
      if (emp.tags && Array.isArray(emp.tags)) {
        emp.tags.forEach((tag) => {
          if (tag && tag.trim()) tagsSet.add(tag.trim());
        });
      }
    });
    return Array.from(tagsSet).sort();
  }, [empresas]);

  const filteredUnspscOptions = useMemo(() => {
    return dynamicUnspscOptions;
  }, [dynamicUnspscOptions]);

  const handleInlineSave = async (field: string, value: any) => {
    if (field === 'nombre') setLocalNombre(value);
    if (field === 'tipo') setLocalTipo(value);
    if (field === 'esTambien') setLocalEsTambien(value);
    if (field === 'estado') {
      setLocalEstado(value);
      setEstadoSeleccionado(value);
    }
    if (field === 'nit') setLocalNit(value);
    if (field === 'duns') setLocalDuns(value);
    if (field === 'grupo') setLocalGrupo(value);
    if (field === 'direccion') setLocalDireccion(value);
    if (field === 'cp') setLocalCp(value);
    if (field === 'ciudad') setLocalCiudad(value);
    if (field === 'provincia') setLocalProvincia(value);
    if (field === 'pais') setLocalPais(value);
    if (field === 'telefono') setLocalTelefono(value);
    if (field === 'email') setLocalEmail(value);
    if (field === 'web') setLocalWeb(value);
    if (field === 'notas') setLocalNotas(value);
    if (field === 'tags') setLocalTags(value);
    if (field === 'unspscCodes') setLocalUnspscCodes(value);

    // Nuevos campos corporativos, comerciales y de sedes
    if (field === 'facturacion') setLocalFacturacion(value);
    if (field === 'empleados') setLocalEmpleados(value);
    if (field === 'anoFundacion') setLocalAnoFundacion(value);
    if (field === 'formaJuridica') setLocalFormaJuridica(value);
    if (field === 'cnae') setLocalCnae(value);
    if (field === 'capitalSocial') setLocalCapitalSocial(value);
    if (field === 'plazoPago') setLocalPlazoPago(value);
    if (field === 'metodoPago') setLocalMetodoPago(value);
    if (field === 'iban') setLocalIban(value);
    if (field === 'otrasDirecciones') setLocalOtrasDirecciones(value);

    // If creating a new empresa, we only update local state until Save button is clicked
    if (isCreating || !selectedEmpresa?.id) return;

    const updated = { ...selectedEmpresa, [field]: value };
    await onUpdateEmpresa(updated);
  };

  const handleCheckVies = async () => {
    if (!localNit.trim()) return;
    setIsCheckingVies(true);
    try {
      const countryCode = mapCountryToCode(localPais);
      const res = await checkVatVies(localNit, countryCode);
      setViesResult(res);
      if (!isCreating && selectedEmpresa?.id) {
        await onUpdateEmpresa({
          ...selectedEmpresa,
          viesValido: res.valid,
          viesFechaConsulta: res.requestDate,
          viesNombreOficial: res.name || undefined,
          viesDireccionOficial: res.address || undefined,
        });
      }
    } finally {
      setIsCheckingVies(false);
    }
  };

  const handleApplyViesField = async (field: 'nombre' | 'direccion', val: string) => {
    if (field === 'nombre') {
      setLocalNombre(val);
      if (!isCreating && selectedEmpresa?.id) {
        await handleInlineSave('nombre', val);
      }
    } else if (field === 'direccion') {
      setLocalDireccion(val);
      if (!isCreating && selectedEmpresa?.id) {
        await handleInlineSave('direccion', val);
      }
    }
  };

  const handleApplyAllVies = async () => {
    if (!viesResult) return;
    const updates: Partial<Empresa> = {};
    if (viesResult.name && viesResult.name !== '---') {
      setLocalNombre(viesResult.name);
      updates.nombre = viesResult.name;
    }
    if (viesResult.address && viesResult.address !== '---') {
      const cleanAddr = viesResult.address.replace(/\n+/g, ', ').trim();
      setLocalDireccion(cleanAddr);
      updates.direccion = cleanAddr;
    }
    if (!isCreating && selectedEmpresa?.id && Object.keys(updates).length > 0) {
      await onUpdateEmpresa({
        ...selectedEmpresa,
        ...updates,
      });
    }
  };

  const resetSedeForm = () => {
    setEditingSedeId(null);
    setNewSedeNombre('');
    setNewSedeDireccion('');
    setNewSedeCp('');
    setNewSedeCiudad('');
    setNewSedeProvincia('');
    setNewSedeTelefono('');
    setNewSedeNotas('');
    setShowAddDireccionModal(false);
  };

  const handleStartEditSede = (sede: DireccionSecundaria) => {
    setEditingSedeId(sede.id);
    setNewSedeNombre(sede.nombre || '');
    setNewSedeDireccion(sede.direccion || '');
    setNewSedeCp(sede.cp || '');
    setNewSedeCiudad(sede.ciudad || '');
    setNewSedeProvincia(sede.provincia || '');
    setNewSedeTelefono(sede.telefono || '');
    setNewSedeNotas(sede.notas || '');
    setShowAddDireccionModal(true);
  };

  const handleAddSede = async () => {
    if (!newSedeNombre.trim() || !newSedeDireccion.trim()) {
      alert('Por favor indica al menos el nombre de la sede y la dirección.');
      return;
    }

    let updated: DireccionSecundaria[];
    if (editingSedeId) {
      updated = localOtrasDirecciones.map((s) =>
        s.id === editingSedeId
          ? {
              ...s,
              nombre: newSedeNombre.trim(),
              direccion: newSedeDireccion.trim(),
              cp: newSedeCp.trim() || undefined,
              ciudad: newSedeCiudad.trim(),
              provincia: newSedeProvincia.trim(),
              pais: s.pais || localPais || 'España',
              telefono: newSedeTelefono.trim() || undefined,
              notas: newSedeNotas.trim() || undefined,
            }
          : s
      );
    } else {
      const newSede: DireccionSecundaria = {
        id: `sede-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nombre: newSedeNombre.trim(),
        direccion: newSedeDireccion.trim(),
        cp: newSedeCp.trim() || undefined,
        ciudad: newSedeCiudad.trim() || localCiudad || '',
        provincia: newSedeProvincia.trim() || localProvincia || '',
        pais: localPais || 'España',
        telefono: newSedeTelefono.trim() || undefined,
        notas: newSedeNotas.trim() || undefined,
      };
      updated = [...localOtrasDirecciones, newSede];
    }

    setLocalOtrasDirecciones(updated);
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({
        ...selectedEmpresa,
        otrasDirecciones: updated,
      });
    }

    resetSedeForm();
  };

  const handleRemoveSede = async (sedeId: string) => {
    const updated = localOtrasDirecciones.filter((s) => s.id !== sedeId);
    setLocalOtrasDirecciones(updated);
    if (editingSedeId === sedeId) {
      resetSedeForm();
    }
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({
        ...selectedEmpresa,
        otrasDirecciones: updated,
      });
    }
  };

  const handleNotasChange = async (historial: NotaItem[], serialized: string) => {
    setLocalNotas(serialized);
    setLocalNotasHistorial(historial);
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({
        ...selectedEmpresa,
        notas: serialized,
        notasHistorial: historial,
      });
    }
  };

  const handleBlurSave = useCallback((field: string, value: string) => {
    if (isCreating || !selectedEmpresa?.id) return;
    if ((selectedEmpresa as any)[field] !== value) {
      handleInlineSave(field, value);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmpresa, isCreating]);

  const handleAddTag = async (tag: string) => {
    const trimmed = tag.trim();
    if (!trimmed) return;
    if (localTags.map((t) => t.toLowerCase()).includes(trimmed.toLowerCase())) return;
    const updated = [...localTags, trimmed];
    setLocalTags(updated);
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({ ...selectedEmpresa, tags: updated });
    }
    setNewTagInput('');
    setShowTagSuggestions(false);
  };

  const handleRemoveTag = async (tag: string) => {
    const updated = localTags.filter((t) => t !== tag);
    setLocalTags(updated);
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({ ...selectedEmpresa, tags: updated });
    }
  };

  const handleAddUnspsc = async (item: UnspscCode) => {
    const current = localUnspscCodes || [];
    if (current.some((u) => u.code === item.code)) return;
    const updated = [...current, item];
    setLocalUnspscCodes(updated);
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({ ...selectedEmpresa, unspscCodes: updated });
    }
    setUnspscSearch('');
    setUnspscShowDropdown(false);
  };

  const handleRemoveUnspsc = async (code: string) => {
    const updated = (localUnspscCodes || []).filter((u) => u.code !== code);
    setLocalUnspscCodes(updated);
    if (!isCreating && selectedEmpresa?.id) {
      await onUpdateEmpresa({ ...selectedEmpresa, unspscCodes: updated });
    }
  };

  const handleSaveNewEmpresa = async (notasOverride?: { historial: NotaItem[]; serialized: string } | null): Promise<boolean> => {
    if (!localNombre.trim()) {
      setCreateError('El nombre o razón social del proveedor es obligatorio.');
      return false;
    }
    if (duplicateEmpresa) {
      setCreateError(`Ya existe un proveedor registrado con estos datos: "${duplicateEmpresa.nombre}".`);
      return false;
    }

    setCreateError(null);
    setIsSavingNew(true);
    try {
      const committedNotas = notasOverride || notasDraftRef.current?.commitDraft() || null;
      const finalNotas = committedNotas ? committedNotas.serialized : localNotas.trim();
      const finalNotasHistorial = committedNotas ? committedNotas.historial : localNotasHistorial;

      const isEvalFilled = evalPlazos > 0 || evalCalidad > 0 || evalFlexibilidad > 0 || evalComentarios.trim();
      const newEmpresaData: Omit<Empresa, 'id'> = {
        nombre: localNombre.trim(),
        tipo: localTipo,
        esTambien: localEsTambien,
        estado: (estadoSeleccionado || localEstado) as EmpresaEstado,
        nit: localNit.trim(),
        grupo: localGrupo.trim(),
        direccion: localDireccion.trim(),
        cp: localCp.trim(),
        ciudad: localCiudad.trim(),
        provincia: localProvincia.trim(),
        pais: localPais.trim() || 'España',
        telefono: localTelefono.trim(),
        email: localEmail.trim(),
        web: localWeb.trim(),
        notas: finalNotas,
        notasHistorial: finalNotasHistorial,
        tags: localTags,
        unspscCodes: localUnspscCodes,
        facturacion: localFacturacion.trim() || undefined,
        empleados: localEmpleados.trim() || undefined,
        anoFundacion: localAnoFundacion.trim() || undefined,
        formaJuridica: localFormaJuridica.trim() || undefined,
        cnae: localCnae.trim() || undefined,
        capitalSocial: localCapitalSocial.trim() || undefined,
        plazoPago: localPlazoPago.trim() || undefined,
        metodoPago: localMetodoPago.trim() || undefined,
        iban: localIban.trim() || undefined,
        otrasDirecciones: localOtrasDirecciones.length > 0 ? localOtrasDirecciones : undefined,
        viesValido: viesResult?.valid,
        viesFechaConsulta: viesResult?.valid !== undefined ? new Date().toISOString() : undefined,
        viesNombreOficial: viesResult?.name || undefined,
        viesDireccionOficial: viesResult?.address || undefined,
        duns: localDuns.trim() || undefined,
        ...(isEvalFilled
          ? {
              evaluacion: {
                plazos: evalPlazos,
                calidad: evalCalidad,
                flexibilidad: evalFlexibilidad,
                comentarios: evalComentarios.trim(),
                ultimaActualizacion: new Date().toISOString(),
              },
            }
          : {}),
        fecha_creacion: new Date().toISOString(),
      };

      if (guardRef) guardRef.current = null;
      if (onCreateEmpresa) {
        await onCreateEmpresa(newEmpresaData);
      }
      return true;
    } catch (err: any) {
      setCreateError(err.message || 'Error al guardar el proveedor.');
      return false;
    } finally {
      setIsSavingNew(false);
    }
  };

  // Registrar protección contra pérdida de datos sin guardar
  useEffect(() => {
    if (!guardRef) return;
    if (!selectedEmpresa && !isCreating) {
      guardRef.current = null;
      return;
    }

    const hasUnsavedChanges = (): boolean => {
      if (notasDraftRef.current?.hasDraft()) return true;

      if (isCreating) {
        const initTipo = selectedEmpresa?.tipo || 'fabricante';
        const initEstado = selectedEmpresa?.estado || 'prospecto';
        const initPais = selectedEmpresa?.pais || 'España';
        return Boolean(
          localNombre.trim() ||
          localNit.trim() ||
          localDuns.trim() ||
          localGrupo.trim() ||
          localDireccion.trim() ||
          localCp.trim() ||
          localCiudad.trim() ||
          localProvincia.trim() ||
          localTelefono.trim() ||
          localEmail.trim() ||
          localWeb.trim() ||
          localNotas.trim() ||
          localNotasHistorial.length > 0 ||
          localTags.length > 0 ||
          localUnspscCodes.length > 0 ||
          localEsTambien.length > 0 ||
          localFacturacion.trim() ||
          localEmpleados.trim() ||
          localAnoFundacion.trim() ||
          localFormaJuridica.trim() ||
          localCnae.trim() ||
          localCapitalSocial.trim() ||
          localPlazoPago.trim() ||
          localMetodoPago.trim() ||
          localIban.trim() ||
          localOtrasDirecciones.length > 0 ||
          evalPlazos > 0 ||
          evalCalidad > 0 ||
          evalFlexibilidad > 0 ||
          evalComentarios.trim() ||
          localTipo !== initTipo ||
          (estadoSeleccionado || localEstado) !== initEstado ||
          (localPais.trim() || 'España') !== initPais ||
          newSedeNombre.trim() ||
          newSedeDireccion.trim()
        );
      }

      if (!selectedEmpresa) return false;

      const textFieldsChanged =
        localNombre !== (selectedEmpresa.nombre || '') ||
        localNit !== (selectedEmpresa.nit || '') ||
        localDuns !== (selectedEmpresa.duns || '') ||
        localGrupo !== (selectedEmpresa.grupo || '') ||
        localDireccion !== (selectedEmpresa.direccion || '') ||
        localCp !== (selectedEmpresa.cp || '') ||
        localCiudad !== (selectedEmpresa.ciudad || '') ||
        localProvincia !== (selectedEmpresa.provincia || '') ||
        localPais !== (selectedEmpresa.pais || 'España') ||
        localTelefono !== (selectedEmpresa.telefono || '') ||
        localEmail !== (selectedEmpresa.email || '') ||
        localWeb !== (selectedEmpresa.web || '') ||
        localFacturacion !== (selectedEmpresa.facturacion || '') ||
        localEmpleados !== (selectedEmpresa.empleados || '') ||
        localAnoFundacion !== (selectedEmpresa.anoFundacion || '') ||
        localFormaJuridica !== (selectedEmpresa.formaJuridica || '') ||
        localCnae !== (selectedEmpresa.cnae || '') ||
        localCapitalSocial !== (selectedEmpresa.capitalSocial || '') ||
        localPlazoPago !== (selectedEmpresa.plazoPago || '') ||
        localMetodoPago !== (selectedEmpresa.metodoPago || '') ||
        localIban !== (selectedEmpresa.iban || '');

      const evalChanged =
        evalPlazos !== (selectedEmpresa.evaluacion?.plazos || 0) ||
        evalCalidad !== (selectedEmpresa.evaluacion?.calidad || 0) ||
        evalFlexibilidad !== (selectedEmpresa.evaluacion?.flexibilidad || 0) ||
        evalComentarios !== (selectedEmpresa.evaluacion?.comentarios || '');

      const inlineFormChanged = Boolean(
        (showAddDocForm && (docNombre.trim() || docUrl.trim())) ||
        (showAddInterFormEmp && (newInterFormEmp.asunto.trim() || newInterFormEmp.descripcion.trim())) ||
        (showAddDireccionModal && (newSedeNombre.trim() || newSedeDireccion.trim()))
      );

      return textFieldsChanged || evalChanged || inlineFormChanged;
    };

    const saveChanges = async (): Promise<boolean> => {
      if (isCreating) {
        return handleSaveNewEmpresa();
      }
      if (!selectedEmpresa?.id) return true;

      const committedNotas = notasDraftRef.current?.commitDraft();
      const evalChanged =
        evalPlazos !== (selectedEmpresa.evaluacion?.plazos || 0) ||
        evalCalidad !== (selectedEmpresa.evaluacion?.calidad || 0) ||
        evalFlexibilidad !== (selectedEmpresa.evaluacion?.flexibilidad || 0) ||
        evalComentarios !== (selectedEmpresa.evaluacion?.comentarios || '');

      const updated: Empresa = {
        ...selectedEmpresa,
        nombre: localNombre,
        nit: localNit,
        duns: localDuns.trim() || undefined,
        grupo: localGrupo,
        direccion: localDireccion,
        cp: localCp,
        ciudad: localCiudad,
        provincia: localProvincia,
        pais: localPais,
        telefono: localTelefono,
        email: localEmail,
        web: localWeb,
        facturacion: localFacturacion,
        empleados: localEmpleados,
        anoFundacion: localAnoFundacion,
        formaJuridica: localFormaJuridica,
        cnae: localCnae,
        capitalSocial: localCapitalSocial,
        plazoPago: localPlazoPago,
        metodoPago: localMetodoPago,
        iban: localIban,
        ...(committedNotas
          ? { notas: committedNotas.serialized, notasHistorial: committedNotas.historial }
          : {}),
        ...(evalChanged
          ? {
              evaluacion: {
                plazos: evalPlazos,
                calidad: evalCalidad,
                flexibilidad: evalFlexibilidad,
                comentarios: evalComentarios.trim(),
                ultimaActualizacion: new Date().toISOString(),
              },
            }
          : {}),
      };

      await onUpdateEmpresa(updated);

      if (showAddDocForm && docNombre.trim()) {
        await onAddDocumento(selectedEmpresa.id, docNombre.trim(), docUrl.trim(), docCaducidad || null);
        setDocNombre('');
        setDocUrl('');
        setDocCaducidad('');
        setShowAddDocForm(false);
      }

      if (showAddDireccionModal && newSedeNombre.trim() && newSedeDireccion.trim()) {
        await handleAddSede();
      }

      return true;
    };

    guardRef.current = {
      hasUnsavedChanges,
      saveChanges,
      entityLabel: isCreating ? 'el nuevo proveedor' : `el proveedor "${localNombre || selectedEmpresa?.nombre || ''}"`,
    };

    return () => {
      if (guardRef) guardRef.current = null;
    };
  });

  const renderStars = (currentVal: number, setVal: (v: number) => void) => (
    <div className="flex items-center gap-1.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => setVal(star)}
          className="text-2xl transition-all hover:scale-125 focus:outline-none cursor-pointer"
          title={`Valorar ${star} de 5`}
        >
          {star <= currentVal ? (
            <span className="text-amber-400">★</span>
          ) : (
            <span className="text-slate-200 hover:text-amber-300">★</span>
          )}
        </button>
      ))}
      {currentVal > 0 && (
        <span className="text-xs font-bold text-slate-500 ml-1">
          {currentVal}/5
        </span>
      )}
    </div>
  );

  const formerContactosEmpresa = useMemo(
    () => (!isCreating && selectedEmpresa?.id ? getFormerContactosForEmpresa(selectedEmpresa, contactos) : []),
    [isCreating, selectedEmpresa, contactos]
  );

  const incomingContactosEmpresa = useMemo(
    () => (!isCreating && selectedEmpresa?.id ? getIncomingContactosForEmpresa(selectedEmpresa, contactos) : []),
    [isCreating, selectedEmpresa, contactos]
  );

  if (!selectedEmpresa && !isCreating) return null;

  const isFabricante =
    localTipo === 'fabricante' || localEsTambien.includes('fabricante');
  const isDistribuidor =
    localTipo === 'distribuidor' || localEsTambien.includes('distribuidor');

  const contactosEmpresa = !isCreating && selectedEmpresa?.id ? contactos.filter(
    (c) =>
      (c.empresaId === selectedEmpresa.id || c.empresaIds?.includes(selectedEmpresa.id!)) &&
      !isContactLeftByCompanyChange(c)
  ) : [];

  const docsEmpresa = !isCreating && selectedEmpresa?.id ? documentos.filter((d) => d.empresaId === selectedEmpresa.id) : [];

  const handleAiExtractedEmpresa = (data: ExtractedEmpresaData): number => {
    let filledCount = 0;
    const updates: Partial<Empresa> = {};

    const applyIfEmpty = (
      current: string,
      incoming: string | undefined,
      setter: (v: string) => void,
      key: keyof Empresa
    ) => {
      const val = (incoming || '').trim();
      if (!current.trim() && val) {
        setter(val);
        (updates as any)[key] = val;
        filledCount++;
      }
    };

    applyIfEmpty(localNombre, data.nombre, setLocalNombre, 'nombre');
    applyIfEmpty(localNit, data.nit, setLocalNit, 'nit');
    applyIfEmpty(localFormaJuridica, data.formaJuridica, setLocalFormaJuridica, 'formaJuridica');
    applyIfEmpty(localDireccion, data.direccion, setLocalDireccion, 'direccion');
    applyIfEmpty(localCp, data.cp, setLocalCp, 'cp');
    applyIfEmpty(localCiudad, data.ciudad, setLocalCiudad, 'ciudad');
    applyIfEmpty(localProvincia, data.provincia, setLocalProvincia, 'provincia');
    applyIfEmpty(localTelefono, data.telefono, setLocalTelefono, 'telefono');
    applyIfEmpty(localEmail, data.email, setLocalEmail, 'email');
    applyIfEmpty(localWeb, data.web, setLocalWeb, 'web');
    applyIfEmpty(localCnae, data.cnae, setLocalCnae, 'cnae');
    applyIfEmpty(localIban, data.iban, setLocalIban, 'iban');
    applyIfEmpty(localPlazoPago, data.plazoPago, setLocalPlazoPago, 'plazoPago');

    if (data.pais && data.pais.trim() && (!localPais.trim() || (localPais === 'España' && data.pais.trim() !== 'España'))) {
      const p = data.pais.trim();
      setLocalPais(p);
      updates.pais = p;
      filledCount++;
    }

    const validTipos: EmpresaTipo[] = ['fabricante', 'distribuidor', 'servicios', 'otros'];
    if (isCreating && data.tipo && validTipos.includes(data.tipo as EmpresaTipo)) {
      const t = data.tipo as EmpresaTipo;
      if (t !== localTipo) {
        setLocalTipo(t);
        updates.tipo = t;
        filledCount++;
      }
    }

    if (Array.isArray(data.suggestedTags) && data.suggestedTags.length > 0) {
      const existingLower = new Set(localTags.map((t) => t.toLowerCase()));
      const newTags = data.suggestedTags
        .map((t) => String(t).trim())
        .filter((t) => t && !existingLower.has(t.toLowerCase()));
      if (newTags.length > 0) {
        const merged = [...localTags, ...newTags];
        setLocalTags(merged);
        updates.tags = merged;
        filledCount++;
      }
    }

    if (!isCreating && selectedEmpresa && Object.keys(updates).length > 0) {
      onUpdateEmpresa({ ...selectedEmpresa, ...updates });
    }

    return filledCount;
  };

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
        <div className="px-5 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h2 className="text-xl font-bold text-slate-50 truncate">
              {isCreating ? (localNombre.trim() || 'Nuevo Proveedor') : (localNombre || selectedEmpresa?.nombre)}
            </h2>

            <div className="flex flex-wrap items-center gap-1.5">
              {isCreating ? (
                <>
                  <span className="text-[10px] font-bold text-indigo-200 bg-indigo-500/20 px-2 py-0.5 rounded border border-indigo-400/20 uppercase tracking-wider">
                    ✨ Alta de Proveedor
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
                    ✨ Ficha Proveedor
                  </span>
                </>
              ) : (
                <>
                  {[localTipo, ...localEsTambien]
                    .filter((val, index, self) => val && self.indexOf(val) === index)
                    .map((role) => (
                      <span
                        key={role}
                        className="text-[10px] font-bold text-indigo-200 bg-indigo-500/20 px-2 py-0.5 rounded border border-indigo-400/20 uppercase tracking-wider"
                      >
                        {role === 'fabricante'
                          ? '🏭 fabricante'
                          : role === 'distribuidor'
                          ? '🚚 distribuidor'
                          : role === 'servicios'
                          ? '🛠️ servicios'
                          : '📦 ' + role}
                      </span>
                    ))}

                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide border ${
                      selectedEmpresa?.estado === 'homologado' || selectedEmpresa?.estado === 'validado'
                        ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                        : selectedEmpresa?.estado === 'en_proceso'
                        ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                        : selectedEmpresa?.estado === 'en_cuarentena'
                        ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                        : selectedEmpresa?.estado === 'no_apto'
                        ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                        : selectedEmpresa?.estado === 'inactivo'
                        ? 'bg-slate-500/20 text-slate-400 border-slate-500/30'
                        : 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                    }`}
                  >
                    {selectedEmpresa?.estado === 'homologado' || selectedEmpresa?.estado === 'validado'
                      ? 'Homologado'
                      : selectedEmpresa?.estado === 'en_proceso'
                      ? 'En proceso'
                      : selectedEmpresa?.estado === 'en_cuarentena'
                      ? 'En quarantine'
                      : selectedEmpresa?.estado === 'no_apto'
                      ? 'No apto'
                      : selectedEmpresa?.estado === 'inactivo'
                      ? 'Inactivo'
                      : 'Prospecto'}
                  </span>

                  {selectedEmpresa?.evaluacion &&
                    selectedEmpresa.evaluacion.plazos > 0 &&
                    selectedEmpresa.evaluacion.calidad > 0 &&
                    selectedEmpresa.evaluacion.flexibilidad > 0 &&
                    (() => {
                      const avg =
                        (selectedEmpresa.evaluacion.plazos +
                          selectedEmpresa.evaluacion.calidad +
                          selectedEmpresa.evaluacion.flexibilidad) /
                        3;
                      return (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold border ${
                            avg >= 4.0
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                              : avg >= 2.5
                              ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                              : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                          }`}
                          title={`Última evaluación de desempeño: ${avg.toFixed(1)}/5.0`}
                        >
                          <span>⭐ KPI: {avg.toFixed(1)}/5</span>
                        </span>
                      );
                    })()}
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasHistory && (
              <button
                type="button"
                onClick={onClose}
                title="Volver a la ficha anterior"
                className="px-2.5 py-1 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 bg-slate-800/60 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold border border-slate-700"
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
          {/* Action Toolbar for existing companies */}
          {!isCreating && selectedEmpresa?.id && (
            <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-slate-100">
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={async () => {
                  setIsExportingPdf(true);
                  try {
                    await onGeneratePDF({
                      ...selectedEmpresa,
                      nombre: localNombre || selectedEmpresa.nombre,
                      tipo: localTipo,
                      esTambien: localEsTambien,
                      estado: localEstado,
                      nit: localNit,
                      duns: localDuns,
                      grupo: localGrupo,
                      direccion: localDireccion,
                      cp: localCp,
                      ciudad: localCiudad,
                      provincia: localProvincia,
                      pais: localPais,
                      telefono: localTelefono,
                      email: localEmail,
                      web: localWeb,
                      notas: localNotas,
                    });
                  } finally {
                    setIsExportingPdf(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-all cursor-pointer disabled:opacity-60"
              >
                <File className="w-3.5 h-3.5" /> {isExportingPdf ? 'Generando PDF...' : 'Exportar PDF'}
              </button>
              <button
                onClick={() => onGeocodeManual(selectedEmpresa.id!)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-all cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" /> Fijar ubicación
              </button>
              {selectedEmpresa._lat && selectedEmpresa._lon && (
                <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg font-mono font-medium">
                  📍 {selectedEmpresa._lat.toFixed(5)}, {selectedEmpresa._lon.toFixed(5)}
                </span>
              )}
              <button
                onClick={() => {
                  askConfirmation(
                    "¿Eliminar Proveedor?",
                    `¿Estás seguro de que deseas eliminar permanentemente a "${selectedEmpresa.nombre}"? Esta acción borrará el proveedor y no se podrá deshacer.`,
                    () => {
                      if (guardRef) guardRef.current = null;
                      onDeleteEmpresa(selectedEmpresa.id!);
                      onClose();
                    }
                  );
                }}
                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-50 text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-all cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Eliminar
              </button>
            </div>
          )}

          {/* Duplicate Supplier Banner */}
          {duplicateEmpresa && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-amber-900">
                    Proveedor duplicado detectado ({duplicateMatch?.reason})
                  </h4>
                  <p className="text-xs text-amber-700 mt-0.5">
                    No se puede crear porque ya existe <strong>"{duplicateEmpresa.nombre}"</strong>
                    {duplicateEmpresa.nit ? ` · CIF/NIT "${duplicateEmpresa.nit}"` : ''}
                    {duplicateEmpresa.duns ? ` · D-U-N-S "${duplicateEmpresa.duns}"` : ''}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onOpenEmpresa && duplicateEmpresa.id) {
                    onClose();
                    onOpenEmpresa(duplicateEmpresa.id);
                  }
                }}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg transition-colors shrink-0 cursor-pointer shadow-xs"
              >
                Ver Ficha
              </button>
            </div>
          )}

          {/* AI Autofill Box */}
          <AiAutofillBox
            entityType="empresa"
            existingTags={allExistingTags}
            onExtracted={handleAiExtractedEmpresa}
          />

          {/* Creation Error Banner */}
          {createError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          {/* Nombre de la Empresa / Razón Social + Grupo Empresarial (Bloque Superior Destacado) */}
          <div className="p-3 bg-indigo-50/40 border border-indigo-100 rounded-xl grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-indigo-950 uppercase flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                  Nombre de la Empresa / Razón Social *
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {isCreating ? 'Obligatorio' : 'Guardado auto'}
                </span>
              </label>
              <input
                type="text"
                required
                value={localNombre}
                onChange={(e) => {
                  setLocalNombre(e.target.value);
                  setCreateError(null);
                  if (!isCreating) handleInlineSave('nombre', e.target.value);
                }}
                onBlur={() => !isCreating && handleBlurSave('nombre', localNombre)}
                placeholder="Ej. Suministros Industriales Ibérica S.L."
                className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-sm font-bold text-slate-800 focus:border-indigo-500 outline-none transition-all shadow-2xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-indigo-950 uppercase flex items-center justify-between mb-1">
                <span>Grupo Empresarial / Consorcio</span>
              </label>
              <input
                type="text"
                value={localGrupo}
                onChange={(e) => {
                  setLocalGrupo(e.target.value);
                  if (!isCreating) handleInlineSave('grupo', e.target.value);
                }}
                onBlur={() => !isCreating && handleBlurSave('grupo', localGrupo)}
                placeholder="Ej. Grupo Mondragón, Holding..."
                className="w-full bg-white border border-slate-200 rounded-lg py-1.5 px-3 text-sm text-slate-800 focus:border-indigo-500 outline-none transition-all shadow-2xs"
              />
            </div>
          </div>

          {/* Direct contact shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase">Teléfono central</label>
              <div className="flex items-center gap-1 mt-0.5">
                <input
                  type="text"
                  value={localTelefono}
                  onChange={(e) => {
                    setLocalTelefono(e.target.value);
                    if (!isCreating) handleInlineSave('telefono', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('telefono', localTelefono)}
                  placeholder="Ej. +34 912 345 678"
                  className="bg-transparent border-b border-dashed border-slate-300 text-xs font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 w-full py-0.5"
                />
                {localTelefono && (
                  <a
                    href={`tel:${localTelefono}`}
                    className="p-1 text-indigo-600 hover:bg-indigo-50 rounded"
                    title="Llamar"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase">Email comercial</label>
              <div className="flex items-center gap-1 mt-0.5">
                <input
                  type="text"
                  value={localEmail}
                  onChange={(e) => {
                    setLocalEmail(e.target.value);
                    if (!isCreating) handleInlineSave('email', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('email', localEmail)}
                  placeholder="Ej. contacto@empresa.com"
                  className="bg-transparent border-b border-dashed border-slate-300 text-xs font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 w-full py-0.5"
                />
                {localEmail && (
                  <a
                    href={`mailto:${localEmail}`}
                    className="p-1 text-indigo-600 hover:bg-indigo-50 rounded"
                    title="Escribir correo"
                  >
                    <Mail className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase">Sitio Web</label>
              <div className="flex items-center gap-1 mt-0.5">
                <input
                  type="text"
                  value={localWeb}
                  onChange={(e) => {
                    setLocalWeb(e.target.value);
                    if (!isCreating) handleInlineSave('web', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('web', localWeb)}
                  placeholder="Ej. www.empresa.com"
                  className="bg-transparent border-b border-dashed border-slate-300 text-xs font-semibold text-slate-700 focus:outline-none focus:border-indigo-500 w-full py-0.5"
                />
                {localWeb && (
                  <a
                    href={
                      localWeb.startsWith('http')
                        ? localWeb
                        : `https://${localWeb}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1 text-indigo-600 hover:bg-indigo-50 rounded"
                    title="Abrir web"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Identification and Address Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Dirección</label>
                <input
                  type="text"
                  value={localDireccion}
                  onChange={(e) => {
                    setLocalDireccion(e.target.value);
                    if (!isCreating) handleInlineSave('direccion', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('direccion', localDireccion)}
                  placeholder="Ej. Polígono Industrial Las Avenidas, Nave 4"
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase">Código Postal</label>
                  <input
                    type="text"
                    value={localCp}
                    onChange={(e) => {
                      setLocalCp(e.target.value);
                      if (!isCreating) handleInlineSave('cp', e.target.value);
                    }}
                    onBlur={() => !isCreating && handleBlurSave('cp', localCp)}
                    placeholder="28001"
                    className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase">Ciudad</label>
                  <input
                    type="text"
                    value={localCiudad}
                    onChange={(e) => {
                      setLocalCiudad(e.target.value);
                      if (!isCreating) handleInlineSave('ciudad', e.target.value);
                    }}
                    onBlur={() => !isCreating && handleBlurSave('ciudad', localCiudad)}
                    placeholder="Madrid"
                    className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Provincia</label>
                <input
                  type="text"
                  value={localProvincia}
                  onChange={(e) => {
                    setLocalProvincia(e.target.value);
                    if (!isCreating) handleInlineSave('provincia', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('provincia', localProvincia)}
                  placeholder="Madrid"
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                />
              </div>
              <div className="relative">
                <label className="block text-xs font-bold text-slate-500 uppercase">País</label>
                <input
                  type="text"
                  value={localPais}
                  onFocus={() => setShowCountrySuggestions(true)}
                  onBlur={() => {
                    setTimeout(() => setShowCountrySuggestions(false), 200);
                    if (!isCreating) handleBlurSave('pais', localPais);
                  }}
                  onChange={(e) => {
                    setLocalPais(e.target.value);
                    if (!isCreating) handleInlineSave('pais', e.target.value);
                  }}
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                  placeholder="Escribe para buscar país..."
                />
                {showCountrySuggestions && (
                  <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1 divide-y divide-slate-50">
                    {PAISES.filter((p) => p.toLowerCase().includes((localPais || '').toLowerCase())).map(
                      (p, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onMouseDown={() => {
                            setLocalPais(p);
                            if (!isCreating) handleInlineSave('pais', p);
                            setShowCountrySuggestions(false);
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                        >
                          {p}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase">
                NIT / CIF (Identificación Fiscal)
              </label>
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="text"
                  value={localNit}
                  onChange={(e) => {
                    setLocalNit(e.target.value);
                    setCreateError(null);
                    setViesResult(null);
                    if (!isCreating) handleInlineSave('nit', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('nit', localNit)}
                  placeholder="Ej. B12345678"
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={handleCheckVies}
                  disabled={isCheckingVies || !localNit.trim()}
                  title="Verificar NIF intracomunitario en el registro VIES de la Comisión Europea"
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 cursor-pointer transition-all"
                >
                  {isCheckingVies ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  VIES
                </button>
              </div>
              {viesResult && (
                <div className={`mt-1.5 text-[11px] font-semibold flex items-center gap-1.5 ${viesResult.valid ? 'text-emerald-600' : 'text-amber-600'}`}>
                  <span>{viesResult.valid ? '✓ Operador Intracomunitario VIES activo' : `⚠️ ${viesResult.message || 'No figura como operador VIES activo'}`}</span>
                  {viesResult.name && viesResult.name !== '---' && (
                    <span className="text-slate-500 font-normal truncate">({viesResult.name})</span>
                  )}
                </div>
              )}
            </div>

            {/* Número D-U-N-S */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase">
                Número D-U-N-S
              </label>
              <input
                type="text"
                value={localDuns}
                onChange={(e) => {
                  setLocalDuns(e.target.value);
                  setCreateError(null);
                  if (!isCreating) handleInlineSave('duns', e.target.value);
                }}
                onBlur={() => !isCreating && handleBlurSave('duns', localDuns)}
                placeholder="Ej. 46-123-4567"
                className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm font-mono focus:bg-white focus:border-indigo-500 outline-none transition-all"
              />
            </div>

            {/* Panel de Cotejo y Validación VIES */}
            {viesResult && (
              <div className="md:col-span-2">
                <div
                  className={`rounded-2xl p-4 border transition-all shadow-xs space-y-3 ${
                    viesResult.valid
                      ? 'bg-gradient-to-br from-emerald-50/80 via-blue-50/40 to-slate-50 border-emerald-200/90 text-slate-800'
                      : 'bg-amber-50/80 border-amber-200 text-amber-900'
                  }`}
                >
                  {/* Cabecera del Panel */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 border-slate-200/60">
                    <div className="flex items-center gap-2 font-bold text-xs">
                      {viesResult.valid ? (
                        <>
                          <span className="p-1 bg-emerald-100 text-emerald-700 rounded-lg">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                          <span className="text-emerald-950 font-extrabold text-sm">
                            Operador Intracomunitario VIES Activo
                          </span>
                          <span className="bg-emerald-100/80 text-emerald-800 text-[10px] px-2 py-0.5 rounded-full font-bold border border-emerald-300/60">
                            Comisión Europea
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="p-1 bg-amber-100 text-amber-700 rounded-lg">
                            <AlertTriangle className="w-4 h-4" />
                          </span>
                          <span className="text-amber-950 font-extrabold text-sm">
                            NIF no registrado en VIES
                          </span>
                          <span className="bg-amber-100 text-amber-800 text-[10px] px-2 py-0.5 rounded-full font-bold border border-amber-300">
                            Censo Intracomunitario
                          </span>
                        </>
                      )}
                    </div>
                    {viesResult.requestDate && (
                      <span className="text-[11px] text-slate-500 font-medium">
                        Fecha consulta: {new Date(viesResult.requestDate).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>

                  {!viesResult.valid ? (
                    <p className="text-xs text-amber-800 leading-relaxed">
                      {viesResult.message || 'El NIF consultado no figura en el censo oficial de Operadores Intracomunitarios (ROI/VIES) de la Unión Europea.'}
                    </p>
                  ) : (
                    <>
                      {/* Grid de Cotejo de Datos */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {/* 1. Razón Social */}
                        <div className="bg-white/90 rounded-xl p-3 border border-slate-200/80 shadow-2xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Razón Social
                            </span>
                            {viesResult.name && viesResult.name !== '---' && localNombre.trim().toLowerCase() !== viesResult.name.trim().toLowerCase() && (
                              <button
                                type="button"
                                onClick={() => handleApplyViesField('nombre', viesResult.name!)}
                                className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                title="Actualizar nombre en el SRM con la razón social oficial"
                              >
                                <Sparkles className="w-3 h-3 text-indigo-600" />
                                <span>Adoptar oficial</span>
                              </button>
                            )}
                          </div>

                          <div className="space-y-1">
                            <div>
                              <span className="text-[10px] text-slate-400 font-semibold block">Oficial VIES (UE):</span>
                              <p className="text-xs font-bold text-slate-900 leading-snug">
                                {viesResult.name && viesResult.name !== '---' ? viesResult.name : '(No facilitada por el país)'}
                              </p>
                            </div>
                            <div className="pt-1 border-t border-slate-100">
                              <span className="text-[10px] text-slate-400 font-semibold block">Registrado en SRM:</span>
                              <p className="text-xs font-medium text-slate-700">
                                {localNombre || '(Sin nombre)'}
                              </p>
                            </div>
                          </div>

                          {/* Comparador de coincidencia */}
                          {viesResult.name && viesResult.name !== '---' && (
                            <div className="pt-1.5 border-t border-slate-100 text-[11px] font-semibold">
                              {localNombre.trim().toLowerCase() === viesResult.name.trim().toLowerCase() ? (
                                <span className="text-emerald-700 flex items-center gap-1">
                                  ✓ Coincide exactamente con la razón social oficial.
                                </span>
                              ) : isNameSimilar(localNombre, viesResult.name) ? (
                                <span className="text-blue-700 flex items-center gap-1">
                                  ℹ️ Nombre comercial similar a la razón social oficial.
                                </span>
                              ) : (
                                <span className="text-amber-700 font-bold flex items-center gap-1">
                                  ⚠️ Discrepancia: El nombre registrado difiere del oficial.
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 2. Domicilio Fiscal */}
                        <div className="bg-white/90 rounded-xl p-3 border border-slate-200/80 shadow-2xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Domicilio Fiscal
                            </span>
                            {viesResult.address && viesResult.address !== '---' && localDireccion.trim().toLowerCase() !== viesResult.address.replace(/\n+/g, ', ').trim().toLowerCase() && (
                              <button
                                type="button"
                                onClick={() => handleApplyViesField('direccion', viesResult.address!.replace(/\n+/g, ', '))}
                                className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                                title="Copiar domicilio fiscal a la dirección en el SRM"
                              >
                                <MapPin className="w-3 h-3 text-indigo-600" />
                                <span>Copiar dirección</span>
                              </button>
                            )}
                          </div>

                          <div className="space-y-1">
                            <div>
                              <span className="text-[10px] text-slate-400 font-semibold block">Domicilio VIES:</span>
                              <p className="text-xs font-semibold text-slate-900 leading-snug">
                                {viesResult.address && viesResult.address !== '---' ? viesResult.address.replace(/\n+/g, ', ') : '(No facilitado por el país)'}
                              </p>
                            </div>
                            <div className="pt-1 border-t border-slate-100">
                              <span className="text-[10px] text-slate-400 font-semibold block">Dirección en SRM:</span>
                              <p className="text-xs font-medium text-slate-700">
                                {localDireccion || '(Sin dirección indicada)'}
                              </p>
                            </div>
                          </div>

                          {/* Comparador de coincidencia de dirección */}
                          {viesResult.address && viesResult.address !== '---' && (
                            <div className="pt-1.5 border-t border-slate-100 text-[11px] font-semibold">
                              {localDireccion.trim().toLowerCase() === viesResult.address.replace(/\n+/g, ', ').trim().toLowerCase() ? (
                                <span className="text-emerald-700 flex items-center gap-1">
                                  ✓ El domicilio coincide con el registro oficial.
                                </span>
                              ) : !localDireccion.trim() ? (
                                <span className="text-slate-500 font-normal">
                                  ℹ️ Puedes autocompletar la dirección con el domicilio de VIES.
                                </span>
                              ) : (
                                <span className="text-amber-700 flex items-center gap-1">
                                  ⚠️ La dirección del sistema difiere del domicilio fiscal en VIES.
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Botón de acción global para actualizar todo */}
                      {((viesResult.name && viesResult.name !== '---' && localNombre.trim().toLowerCase() !== viesResult.name.trim().toLowerCase()) ||
                        (viesResult.address && viesResult.address !== '---' && localDireccion.trim().toLowerCase() !== viesResult.address.replace(/\n+/g, ', ').trim().toLowerCase())) && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={handleApplyAllVies}
                            className="w-full sm:w-auto py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4 text-emerald-200" />
                            <span>Actualizar Razón Social y Domicilio desde VIES</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Datos Corporativos y Societarios */}
          <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
            <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-2">
              <Landmark className="w-4 h-4 text-indigo-600" /> Datos Corporativos y Societarios
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Forma Jurídica</label>
                <select
                  value={localFormaJuridica}
                  onChange={(e) => {
                    setLocalFormaJuridica(e.target.value);
                    if (!isCreating) handleInlineSave('formaJuridica', e.target.value);
                  }}
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                >
                  <option value="">Seleccionar...</option>
                  <option value="S.L.">S.L. (Sociedad Limitada)</option>
                  <option value="S.A.">S.A. (Sociedad Anónima)</option>
                  <option value="S.L.U.">S.L.U.</option>
                  <option value="Autónomo">Autónomo</option>
                  <option value="Cooperativa">Cooperativa</option>
                  <option value="S.C.">S.C. (Sociedad Civil)</option>
                  <option value="Extranjera">Empresa Extranjera</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Año Fundación</label>
                <input
                  type="text"
                  value={localAnoFundacion}
                  onChange={(e) => {
                    setLocalAnoFundacion(e.target.value);
                    if (!isCreating) handleInlineSave('anoFundacion', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('anoFundacion', localAnoFundacion)}
                  placeholder="Ej. 1998"
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">CNAE</label>
                <input
                  type="text"
                  value={localCnae}
                  onChange={(e) => {
                    setLocalCnae(e.target.value);
                    if (!isCreating) handleInlineSave('cnae', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('cnae', localCnae)}
                  placeholder="Ej. 2562 - Mecanizado"
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Facturación Anual</label>
                <select
                  value={localFacturacion}
                  onChange={(e) => {
                    setLocalFacturacion(e.target.value);
                    if (!isCreating) handleInlineSave('facturacion', e.target.value);
                  }}
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                >
                  <option value="">Sin especificar</option>
                  <option value="< 1 M€">&lt; 1 M€</option>
                  <option value="1 - 5 M€">1 - 5 M€</option>
                  <option value="5 - 20 M€">5 - 20 M€</option>
                  <option value="20 - 50 M€">20 - 50 M€</option>
                  <option value="> 50 M€">&gt; 50 M€</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Empleados</label>
                <select
                  value={localEmpleados}
                  onChange={(e) => {
                    setLocalEmpleados(e.target.value);
                    if (!isCreating) handleInlineSave('empleados', e.target.value);
                  }}
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                >
                  <option value="">Sin especificar</option>
                  <option value="1 - 10">1 - 10</option>
                  <option value="11 - 50">11 - 50</option>
                  <option value="51 - 250">51 - 250</option>
                  <option value="> 250">&gt; 250</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Capital Social</label>
                <input
                  type="text"
                  value={localCapitalSocial}
                  onChange={(e) => {
                    setLocalCapitalSocial(e.target.value);
                    if (!isCreating) handleInlineSave('capitalSocial', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('capitalSocial', localCapitalSocial)}
                  placeholder="Ej. 60.000 €"
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all"
                />
              </div>
            </div>
          </div>

          {/* Condiciones Comerciales y Pago */}
          <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
            <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600" /> Condiciones Comerciales y de Pago
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Plazo de Pago</label>
                <select
                  value={localPlazoPago}
                  onChange={(e) => {
                    setLocalPlazoPago(e.target.value);
                    if (!isCreating) handleInlineSave('plazoPago', e.target.value);
                  }}
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                >
                  <option value="">Sin especificar</option>
                  <option value="Contado / Anticipado">Contado / Anticipado</option>
                  <option value="30 días fecha factura">30 días fecha factura</option>
                  <option value="60 días fecha factura">60 días fecha factura</option>
                  <option value="Confirming 60 días">Confirming 60 días</option>
                  <option value="Confirming 90 días">Confirming 90 días</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">Método de Pago</label>
                <select
                  value={localMetodoPago}
                  onChange={(e) => {
                    setLocalMetodoPago(e.target.value);
                    if (!isCreating) handleInlineSave('metodoPago', e.target.value);
                  }}
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-medium"
                >
                  <option value="">Sin especificar</option>
                  <option value="Transferencia bancaria">Transferencia bancaria</option>
                  <option value="Confirming">Confirming</option>
                  <option value="Domiciliación SEPA">Domiciliación SEPA</option>
                  <option value="Pagaré">Pagaré</option>
                  <option value="Tarjeta / Otro">Tarjeta / Otro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase">IBAN</label>
                <input
                  type="text"
                  value={localIban}
                  onChange={(e) => {
                    setLocalIban(e.target.value);
                    if (!isCreating) handleInlineSave('iban', e.target.value);
                  }}
                  onBlur={() => !isCreating && handleBlurSave('iban', localIban)}
                  placeholder="Ej. ES91 2100 0418 4502..."
                  className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-lg py-2 px-3 text-sm focus:bg-white focus:border-indigo-500 outline-none transition-all font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Otras Sedes y Almacenes */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Building className="w-4 h-4 text-amber-600" /> Otras Sedes, Plantas y Almacenes
              </h4>
              <button
                type="button"
                onClick={() => {
                  if (showAddDireccionModal) {
                    resetSedeForm();
                  } else {
                    setEditingSedeId(null);
                    setShowAddDireccionModal(true);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddDireccionModal ? 'Cancelar' : 'Añadir sede'}
              </button>
            </div>

            {showAddDireccionModal && (
              <div className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-xl space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Nombre / Tipo de Sede *</label>
                    <input
                      type="text"
                      value={newSedeNombre}
                      onChange={(e) => setNewSedeNombre(e.target.value)}
                      placeholder="Ej. Almacén Levante, Planta Bilbao..."
                      className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Dirección *</label>
                    <input
                      type="text"
                      value={newSedeDireccion}
                      onChange={(e) => setNewSedeDireccion(e.target.value)}
                      placeholder="Calle, Polígono, Nave..."
                      className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">CP</label>
                      <input
                        type="text"
                        value={newSedeCp}
                        onChange={(e) => setNewSedeCp(e.target.value)}
                        placeholder="46001"
                        className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Ciudad</label>
                      <input
                        type="text"
                        value={newSedeCiudad}
                        onChange={(e) => setNewSedeCiudad(e.target.value)}
                        placeholder="Valencia"
                        className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Provincia</label>
                      <input
                        type="text"
                        value={newSedeProvincia}
                        onChange={(e) => setNewSedeProvincia(e.target.value)}
                        placeholder="Valencia"
                        className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Teléfono</label>
                      <input
                        type="text"
                        value={newSedeTelefono}
                        onChange={(e) => setNewSedeTelefono(e.target.value)}
                        placeholder="+34 96..."
                        className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase">Notas de la sede</label>
                  <input
                    type="text"
                    value={newSedeNotas}
                    onChange={(e) => setNewSedeNotas(e.target.value)}
                    placeholder="Horario de descargas, muelle..."
                    className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-800">
                    {editingSedeId ? 'Editando sede seleccionada' : 'Nueva sede o almacén'}
                  </span>
                  <button
                    type="button"
                    onClick={handleAddSede}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                  >
                    {editingSedeId ? 'Guardar Cambios' : 'Guardar Sede'}
                  </button>
                </div>
              </div>
            )}

            {localOtrasDirecciones.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No hay sedes secundarias ni almacenes registrados.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {localOtrasDirecciones.map((sede) => (
                  <div
                    key={sede.id}
                    className={`p-3 border rounded-xl flex items-start justify-between gap-2 transition-colors ${
                      editingSedeId === sede.id
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        {sede.nombre}
                      </p>
                      <p className="text-[11px] text-slate-600 truncate">{sede.direccion}</p>
                      <p className="text-[10px] text-slate-500">
                        {[sede.cp, sede.ciudad, sede.provincia].filter(Boolean).join(', ')}
                      </p>
                      {sede.telefono && (
                        <p className="text-[10px] text-indigo-600 font-medium flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {sede.telefono}
                        </p>
                      )}
                      {sede.notas && <p className="text-[10px] text-slate-400 italic">{sede.notas}</p>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditSede(sede)}
                        className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                        title="Editar sede"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSede(sede.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                        title="Eliminar sede"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tipología del Proveedor */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
              Tipología del Proveedor
            </label>
            <div className="flex flex-wrap gap-4 p-3.5 border border-slate-200 rounded-xl bg-slate-50/50">
              {(['fabricante', 'distribuidor', 'servicios', 'otros'] as EmpresaTipo[]).map((tipoOption) => {
                const labelMap = {
                  fabricante: '🏭 Fabricante',
                  distribuidor: '🚚 Distribuidor',
                  servicios: '🛠️ Servicios',
                  otros: '📦 Otros',
                };
                const isChecked =
                  localTipo === tipoOption ||
                  localEsTambien.includes(tipoOption);

                return (
                  <label
                    key={tipoOption}
                    className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={async (e) => {
                        const checked = e.target.checked;
                        let newTipo = localTipo;
                        let newEsTambien = [...localEsTambien];

                        if (checked) {
                          if (newTipo !== tipoOption) {
                            if (!newEsTambien.includes(tipoOption)) {
                              newEsTambien.push(tipoOption);
                            }
                          }
                        } else {
                          if (newTipo === tipoOption) {
                            if (newEsTambien.length > 0) {
                              newTipo = newEsTambien[0];
                              newEsTambien = newEsTambien.filter((t) => t !== newTipo);
                            } else {
                              newTipo = 'otros';
                            }
                          } else {
                            newEsTambien = newEsTambien.filter((t) => t !== tipoOption);
                          }
                        }
                        setLocalTipo(newTipo);
                        setLocalEsTambien(newEsTambien);
                        if (!isCreating && selectedEmpresa?.id) {
                          await onUpdateEmpresa({
                            ...selectedEmpresa,
                            tipo: newTipo,
                            esTambien: newEsTambien,
                          });
                        }
                      }}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                    />
                    <span>{labelMap[tipoOption]}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Categorización UNSPSC */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                <span>📋 Categorización UNSPSC Oficial (Estándar Global)</span>
                <span className="text-[10px] text-indigo-600 bg-indigo-50 border border-indigo-150 px-1.5 py-0.2 rounded font-normal">
                  55 Segmentos y Familias
                </span>
              </label>
              <span className="text-[10px] text-slate-400">
                {localUnspscCodes.length} {localUnspscCodes.length === 1 ? 'código asignado' : 'códigos asignados'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 mb-3">
              {localUnspscCodes.length === 0 ? (
                <span className="text-xs text-slate-400 italic">
                  No se han asignado códigos UNSPSC a esta empresa.
                </span>
              ) : (
                localUnspscCodes.map((item) => (
                  <span
                    key={item.code}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-150 text-indigo-700 text-xs font-bold shadow-2xs"
                  >
                    <span className="font-mono text-[10px] bg-indigo-100 text-indigo-800 px-1 rounded">
                      {item.code}
                    </span>
                    <span>{item.name}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveUnspsc(item.code)}
                      className="hover:bg-indigo-100 rounded p-0.5 text-indigo-500 hover:text-rose-600 transition-colors ml-1 cursor-pointer font-bold"
                    >
                      ✕
                    </button>
                  </span>
                ))
              )}
            </div>

            {/* Selector de Segmento oficial + Barra de búsqueda */}
            <div className="relative space-y-2" ref={unspscDropdownRef}>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
                {/* Desplegable de 55 Segmentos Oficiales */}
                <div className="md:col-span-5">
                  <select
                    value={selectedUnspscSegment}
                    onChange={(e) => {
                      setSelectedUnspscSegment(e.target.value);
                      setUnspscShowDropdown(true);
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="">🌐 All Segments ({officialSegments.length || 58} Official)</option>
                    {(officialSegments.length > 0 ? officialSegments : UNSPSC_SEGMENTS).map((seg) => (
                      <option key={seg.segmentCode} value={seg.segmentCode}>
                        {seg.segmentCode} - {seg.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Input de búsqueda por texto o código */}
                <div className="md:col-span-4 relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar código o palabra (ej: tornillos, acero, 3116)..."
                    value={unspscSearch}
                    onChange={(e) => {
                      setUnspscSearch(e.target.value);
                      setUnspscShowDropdown(true);
                    }}
                    onFocus={() => setUnspscShowDropdown(true)}
                    className="pl-8 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                  {unspscSearch && (
                    <button
                      type="button"
                      onClick={() => setUnspscSearch('')}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="md:col-span-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUnspscShowDropdown(!unspscShowDropdown)}
                    className="flex-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-xs rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>Explorar ({filteredUnspscOptions.length})</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManualUnspsc(true)}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 font-bold text-xs rounded-lg flex items-center gap-1 cursor-pointer shrink-0"
                    title="Añadir código manual o específico"
                  >
                    <Plus className="w-3 h-3" />
                    <span className="hidden sm:inline">Manual</span>
                  </button>
                </div>
              </div>

              {unspscShowDropdown && (
                <div className="absolute z-30 left-0 right-0 mt-1 max-h-72 bg-white border border-slate-200 rounded-xl shadow-xl overflow-y-auto divide-y divide-slate-100">
                  <div className="p-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-500 font-medium">
                    <span>
                      {selectedUnspscSegment
                        ? `Mostrando categorías del segmento ${selectedUnspscSegment}`
                        : 'Catálogo oficial de productos y servicios UNSPSC'}
                    </span>
                    <span className="font-bold text-indigo-600">{filteredUnspscOptions.length} resultados</span>
                  </div>

                  {isSearchingUnspsc && (
                    <div className="p-3 text-xs text-slate-500 text-center flex items-center justify-center gap-2 bg-slate-50/50">
                      <span className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                      <span>Buscando en catálogo global UNSPSC...</span>
                    </div>
                  )}

                  {!isSearchingUnspsc && filteredUnspscOptions.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 text-center space-y-1">
                      <p>No se encontraron códigos para la búsqueda.</p>
                      <button
                        type="button"
                        onClick={() => setShowManualUnspsc(true)}
                        className="text-indigo-600 hover:text-indigo-800 font-bold underline cursor-pointer"
                      >
                        Crear como Código Personalizado
                      </button>
                    </div>
                  ) : (
                    filteredUnspscOptions.map((item) => {
                      const isAlreadySelected = localUnspscCodes.some(
                        (u) => u.code === item.code
                      );
                      return (
                        <button
                          key={item.code}
                          type="button"
                          disabled={isAlreadySelected}
                          onClick={() => handleAddUnspsc(item)}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 transition-colors flex items-center justify-between text-xs cursor-pointer disabled:opacity-50"
                        >
                          <div className="truncate pr-3 flex items-center flex-1 min-w-0">
                            <span className="font-mono text-[10px] font-bold bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded mr-2 border border-slate-250 shrink-0">
                              {item.code}
                            </span>
                            <span className="text-slate-800 font-semibold truncate mr-2">{item.name}</span>
                            {item.segment && (
                              <span className="text-[10px] text-indigo-600 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded shrink-0 hidden sm:inline truncate max-w-[200px]">
                                {item.segment}
                              </span>
                            )}
                          </div>
                          {isAlreadySelected ? (
                            <span className="text-emerald-600 font-bold text-[10px] shrink-0">✓ Asignado</span>
                          ) : (
                            <span className="text-indigo-600 text-[10px] font-bold shrink-0 hover:underline">+ Asignar</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Custom Manual UNSPSC Form */}
            {showManualUnspsc && (
              <div className="mt-3 p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-3">
                <div className="flex items-center justify-between border-b border-indigo-100/60 pb-1.5">
                  <h5 className="text-[11px] font-bold text-indigo-900 uppercase">
                    Añadir Código UNSPSC Manual
                  </h5>
                  <button
                    type="button"
                    onClick={() => {
                      setShowManualUnspsc(false);
                      setManualCode('');
                      setManualName('');
                    }}
                    className="text-slate-400 hover:text-slate-600 text-[11px] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-1">
                    <label className="block text-[9px] font-bold text-indigo-700 uppercase">
                      Código (8 dígitos)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: 31161501"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-xs focus:outline-none focus:border-indigo-500 font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[9px] font-bold text-indigo-700 uppercase">
                      Descripción o Nombre
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: Tornillos Allen de Acero"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      className="mt-1 w-full bg-white border border-slate-200 rounded-lg py-1.5 px-2 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowManualUnspsc(false);
                      setManualCode('');
                      setManualName('');
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-slate-50 text-slate-600 font-bold text-[10px] rounded border border-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (manualCode.length !== 8) {
                        alert('El código UNSPSC debe tener exactamente 8 dígitos numéricos.');
                        return;
                      }
                      if (!manualName.trim()) {
                        alert('Por favor introduce un nombre o descripción.');
                        return;
                      }
                      const prefix2 = manualCode.substring(0, 2);
                      const matchedSeg = UNSPSC_SEGMENTS.find((s) => s.segmentCode === prefix2);
                      const newItem = { 
                        code: manualCode, 
                        name: manualName.trim(), 
                        segment: matchedSeg ? matchedSeg.name : 'Personalizado' 
                      };
                      await handleAddUnspsc(newItem);
                      setShowManualUnspsc(false);
                      setManualCode('');
                      setManualName('');
                    }}
                    className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] rounded cursor-pointer"
                  >
                    Guardar Código
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Tags / Materiales */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
              Materiales / Categorías de Suministro (Tags)
            </label>
            <div className="flex flex-wrap gap-1.5 p-3 border border-slate-200 rounded-xl bg-slate-50">
              {localTags.map((tag, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full text-xs font-semibold shadow-sm hover:border-slate-300"
                >
                  <Tag className="w-3 h-3 text-indigo-500" />
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="text-slate-400 hover:text-rose-600 font-bold ml-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </span>
              ))}
              <div className="relative flex items-center gap-1">
                <input
                  type="text"
                  placeholder="Escribir tag..."
                  value={newTagInput}
                  onChange={(e) => {
                    setNewTagInput(e.target.value);
                    setShowTagSuggestions(true);
                  }}
                  onFocus={() => setShowTagSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowTagSuggestions(false), 200)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (newTagInput.trim()) {
                        handleAddTag(newTagInput.trim());
                      }
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-full px-3 py-1 text-xs outline-none focus:border-indigo-500 transition-all w-32 font-medium"
                />
                {showTagSuggestions && newTagInput.trim() && (
                  <div className="absolute left-0 bottom-full mb-1 min-w-[200px] bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1 divide-y divide-slate-50 overflow-hidden max-h-48 overflow-y-auto">
                    {!allExistingTags.some((t) => t.toLowerCase() === newTagInput.trim().toLowerCase()) && (
                      <button
                        type="button"
                        onMouseDown={() => {
                          handleAddTag(newTagInput.trim());
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs font-bold text-indigo-600 hover:bg-indigo-50 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Crear nuevo: "{newTagInput.trim()}"</span>
                      </button>
                    )}
                    {allExistingTags
                      .filter(
                        (tag) =>
                          tag.toLowerCase().includes(newTagInput.trim().toLowerCase()) &&
                          !localTags.includes(tag)
                      )
                      .map((tag, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onMouseDown={() => {
                            handleAddTag(tag);
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Tag className="w-3 h-3 text-indigo-500" />
                          <span>{tag}</span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Organigrama y Contactos */}
          <div className="border-t border-slate-150 pt-5">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <span>🌳 Organigrama / Jerarquía de Contactos</span>
                </h4>
                <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                  {isCreating
                    ? 'Podrás añadir y estructurar el equipo de contactos una vez creado el proveedor.'
                    : 'Haz clic sobre cualquier contacto para abrir su ficha y modificar a quién reporta.'}
                </p>
              </div>
              {!isCreating && selectedEmpresa?.id && (
                <button
                  type="button"
                  onClick={() => onOpenCreateContacto?.(selectedEmpresa.id!)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg border border-indigo-150 transition-all cursor-pointer shrink-0 shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" /> + Nuevo Contacto
                </button>
              )}
            </div>

            {isCreating ? (
              <div className="p-6 bg-slate-50/60 rounded-xl border border-slate-200/80 text-center">
                <p className="text-xs text-slate-500 font-medium">
                  👥 Podrás añadir y organizar los contactos de la empresa una vez guardado el proveedor.
                </p>
              </div>
            ) : (
              <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-150">
                <OrganigramaTree
                  contactosEmpresa={contactosEmpresa}
                  todosContactos={contactos}
                  onSelectContacto={onOpenContacto}
                />
              </div>
            )}
          </div>

          {!isCreating && formerContactosEmpresa.length > 0 && (
            <div className="border-t border-slate-150 pt-5">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                    <span>🕰️ Trabajaron aquí anteriormente</span>
                    <span className="text-[11px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {formerContactosEmpresa.length}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                    Contactos del SRM que tienen registrada esta empresa en su trayectoria profesional previa.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {formerContactosEmpresa.map((fc) => {
                  const currentEmp = empresas.find((e) => e.id === fc.empresaId);
                  const leftHere = isContactLeftByCompanyChange(fc);
                  const destinoEmp = fc.empresaDestinoId ? empresas.find((e) => e.id === fc.empresaDestinoId) : undefined;
                  const destinoLabel = destinoEmp?.nombre || fc.empresaDestinoNombre || '';
                  return (
                    <button
                      key={fc.id}
                      type="button"
                      onClick={() => fc.id && onOpenContacto?.(fc.id)}
                      className="flex items-center justify-between gap-3 p-3 bg-slate-50/70 hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-300 rounded-xl text-left transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {(fc.nombre || '?').trim().charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 group-hover:text-indigo-700 truncate flex items-center gap-1.5">
                            <span className="truncate">{fc.nombre}</span>
                            {fc.estado === 'inactivo' && (
                              <span className="text-[9px] px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded font-semibold shrink-0">
                                {leftHere ? 'Cambio de empresa' : 'Inactivo'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {fc.cargo ? `${fc.cargo} · ` : ''}
                            <span className="font-medium text-slate-600">
                              {leftHere
                                ? (destinoLabel ? `Pasó a: ${destinoLabel}` : 'Cambio de empresa')
                                : (currentEmp?.nombre || 'Sin empresa actual')}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!isCreating && incomingContactosEmpresa.length > 0 && (
            <div className="border-t border-slate-150 pt-5">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                    <span>🔀 Registrados por cambio de empresa hacia aquí</span>
                    <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                      {incomingContactosEmpresa.length}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                    Contactos inactivos en otro proveedor que pasaron a esta empresa.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {incomingContactosEmpresa.map((ic) => {
                  const prevEmp = empresas.find((e) => e.id === ic.empresaId);
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => ic.id && onOpenContacto?.(ic.id)}
                      className="flex items-center justify-between gap-3 p-3 bg-amber-50/50 hover:bg-amber-50 border border-amber-200 hover:border-amber-300 rounded-xl text-left transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center shrink-0">
                          {(ic.nombre || '?').trim().charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 group-hover:text-amber-900 truncate flex items-center gap-1.5">
                            <span className="truncate">{ic.nombre}</span>
                            <span className="text-[9px] px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded font-semibold shrink-0">
                              Cambio de empresa
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {ic.cargo ? `${ic.cargo} · ` : ''}
                            <span className="font-medium text-slate-600">
                              Procede de: {prevEmp?.nombre || 'Sin empresa'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Relaciones Fabricante / Distribuidor */}
          {(isFabricante || isDistribuidor) && (
            <div className="border-t border-slate-200 pt-5 space-y-6">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <span>🔗 Red de Distribución y Alianzas</span>
              </h4>

              {isCreating ? (
                <div className="p-6 bg-slate-50/60 rounded-xl border border-slate-200/80 text-center">
                  <p className="text-xs text-slate-500 font-medium">
                    🔗 Las alianzas comerciales y la red de distribución podrán gestionarse una vez guardado el proveedor.
                  </p>
                </div>
              ) : (
                <>
                  {isFabricante && (
                    <div className="bg-slate-50/50 rounded-2xl border border-slate-200 p-4 space-y-4">
                      <div>
                        <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          🚚 Distribuidores Autorizados de sus Productos
                        </h5>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Empresas que distribuyen los productos fabricados por esta empresa.
                        </p>
                      </div>

                      {(() => {
                        const distRels = relaciones.filter((r) => r.fabricanteId === selectedEmpresa?.id);
                        if (distRels.length === 0) {
                          return <p className="text-xs text-slate-400 italic">No hay distribuidores asignados aún.</p>;
                        }
                        return (
                          <div className="space-y-2">
                            {distRels.map((rel) => {
                              const dist = empresas.find((e) => e.id === rel.distribuidorId);
                              if (!dist) return null;
                              return (
                                <div
                                  key={rel.id}
                                  className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl"
                                >
                                  <div className="flex items-center gap-3">
                                    <span className="text-lg">🚚</span>
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => onOpenEmpresa?.(dist.id!)}
                                        className="font-bold text-xs text-slate-800 hover:text-indigo-600"
                                      >
                                        {dist.nombre}
                                      </button>
                                      <p className="text-[10px] text-slate-400">
                                        {dist.ciudad || 'Sin ciudad'} {dist.pais ? `· ${dist.pais}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const nextPref = rel.preferente === 'si' ? 'no' : 'si';
                                        await onUpdateRelacion({ ...rel, preferente: nextPref });
                                      }}
                                      className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-all cursor-pointer ${
                                        rel.preferente === 'si'
                                          ? 'bg-amber-50 text-amber-700 border-amber-300'
                                          : 'bg-slate-50 text-slate-500 border-slate-200'
                                      }`}
                                    >
                                      {rel.preferente === 'si' ? '⭐ Preferente' : 'Normal'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteRelacion(rel.id!)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                      title="Desvincular distribuidor"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}

                      <div className="pt-2 border-t border-slate-200/60 flex items-center gap-2">
                        <RelacionAutocomplete
                          empresas={empresas}
                          tipoEsperado="distribuidor"
                          placeholder="Buscar distribuidor por nombre o CIF para vincular..."
                          currentEmpresaId={selectedEmpresa?.id || ''}
                          alreadyLinkedIds={relaciones
                            .filter((r) => r.fabricanteId === selectedEmpresa?.id)
                            .map((r) => r.distribuidorId)}
                          onSelectExisting={async (distId) => {
                            if (selectedEmpresa?.id) {
                              await onAddRelacion(selectedEmpresa.id, distId, 'no');
                            }
                          }}
                          onCreateAndSelect={async (name) => {
                            const newId = await onAddEmpresaRapida(name, 'distribuidor');
                            if (newId && selectedEmpresa?.id) {
                              await onAddRelacion(selectedEmpresa.id, newId, 'no');
                            }
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {isDistribuidor && (
                    <div className="bg-slate-50/50 rounded-2xl border border-slate-200 p-4 space-y-4">
                      <div>
                        <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          🏭 Fabricantes que Representa o Distribuye
                        </h5>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Empresas fabricantes cuyos productos son distribuidos por este proveedor.
                        </p>
                      </div>

                      {(() => {
                        const fabRels = relaciones.filter((r) => r.distribuidorId === selectedEmpresa?.id);
                        if (fabRels.length === 0) {
                          return <p className="text-xs text-slate-400 italic">No hay fabricantes representados aún.</p>;
                        }
                        return (
                          <div className="space-y-2">
                            {fabRels.map((rel) => {
                              const fab = empresas.find((e) => e.id === rel.fabricanteId);
                              if (!fab) return null;
                              return (
                                <div
                                  key={rel.id}
                                  className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl"
                                >
                                  <div className="flex items-center gap-3">
                                    <span className="text-lg">🏭</span>
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => onOpenEmpresa?.(fab.id!)}
                                        className="font-bold text-xs text-slate-800 hover:text-indigo-600"
                                      >
                                        {fab.nombre}
                                      </button>
                                      <p className="text-[10px] text-slate-400">
                                        {fab.ciudad || 'Sin ciudad'} {fab.pais ? `· ${fab.pais}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const nextPref = rel.preferente === 'si' ? 'no' : 'si';
                                        await onUpdateRelacion({ ...rel, preferente: nextPref });
                                      }}
                                      className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-all cursor-pointer ${
                                        rel.preferente === 'si'
                                          ? 'bg-amber-50 text-amber-700 border-amber-300'
                                          : 'bg-slate-50 text-slate-500 border-slate-200'
                                      }`}
                                    >
                                      {rel.preferente === 'si' ? '⭐ Preferente' : 'Normal'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteRelacion(rel.id!)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                      title="Desvincular fabricante"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}

                      <div className="pt-2 border-t border-slate-200/60 flex items-center gap-2">
                        <RelacionAutocomplete
                          empresas={empresas}
                          tipoEsperado="fabricante"
                          placeholder="Buscar fabricante por nombre o CIF para vincular..."
                          currentEmpresaId={selectedEmpresa?.id || ''}
                          alreadyLinkedIds={relaciones
                            .filter((r) => r.distribuidorId === selectedEmpresa?.id)
                            .map((r) => r.fabricanteId)}
                          onSelectExisting={async (fabId) => {
                            if (selectedEmpresa?.id) {
                              await onAddRelacion(fabId, selectedEmpresa.id, 'no');
                            }
                          }}
                          onCreateAndSelect={async (name) => {
                            const newId = await onAddEmpresaRapida(name, 'fabricante');
                            if (newId && selectedEmpresa?.id) {
                              await onAddRelacion(newId, selectedEmpresa.id, 'no');
                            }
                          }}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Historial de Interacciones */}
          <div className="border-t border-slate-200 pt-5">
            {isCreating ? (
              <div className="p-6 bg-slate-50/60 rounded-xl border border-slate-200/80 text-center">
                <p className="text-xs text-slate-500 font-medium">
                  📅 Podrás registrar reuniones, llamadas y correos en el historial tras guardar el proveedor.
                </p>
              </div>
            ) : (
              (() => {
                const cids = contactosEmpresa.map((c) => c.id).filter(Boolean) as string[];
                const interaccionesEmpresa = interacciones.filter((i) => {
                  const hasEmpresaId = i.empresaIds?.includes(selectedEmpresa?.id || '');
                  const hasPrimaryContacto = i.contactoId && cids.includes(i.contactoId);
                  const hasAnyContacto = i.contactoIds?.some((cid) => cids.includes(cid));
                  return hasEmpresaId || hasPrimaryContacto || hasAnyContacto;
                });

                return (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h4 className="font-bold text-slate-800 text-sm">
                        Historial de Interacciones con el Proveedor
                      </h4>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowAddInterFormEmp(!showAddInterFormEmp)}
                          className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg border border-indigo-100 transition-colors cursor-pointer"
                        >
                          {showAddInterFormEmp ? '✕ Cancelar' : '+ Nueva Interacción'}
                        </button>
                        <span className="text-[10px] text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded font-normal">
                          {interaccionesEmpresa.length}{' '}
                          {interaccionesEmpresa.length === 1 ? 'Interacción' : 'Interacciones'}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mb-4 font-normal">
                      Muestra todas las reuniones, llamadas y correos asociados a este proveedor.
                    </p>

                    {showAddInterFormEmp && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!newInterFormEmp.asunto) return;

                          const contactId = newInterFormEmp.contactoId || (contactosEmpresa[0]?.id || '');
                          const finalContactIds = contactId ? [contactId] : [];

                          await onUpdateInteraccion({
                            asunto: newInterFormEmp.asunto,
                            tipo: newInterFormEmp.tipo,
                            fecha: newInterFormEmp.fecha,
                            contactoId: contactId,
                            contactoIds: finalContactIds,
                            empresaIds: [selectedEmpresa!.id!],
                            descripcion: newInterFormEmp.descripcion,
                            estado: newInterFormEmp.estado,
                            resolucion: '',
                            pasos: [],
                          });
                          setShowAddInterFormEmp(false);
                          setNewInterFormEmp({
                            asunto: '',
                            tipo: 'reunion',
                            fecha: new Date().toISOString().slice(0, 10),
                            contactoId: '',
                            descripcion: '',
                            estado: 'pendiente',
                          });
                        }}
                        className="mb-4 p-4 bg-indigo-50/40 border border-indigo-100 rounded-xl space-y-3"
                      >
                        <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                          <h5 className="text-xs font-bold text-indigo-900 uppercase">
                            Nueva Interacción Rápida
                          </h5>
                          <button
                            type="button"
                            onClick={() => setShowAddInterFormEmp(false)}
                            className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                              Asunto *
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="Ej. Revisión anual de precios"
                              value={newInterFormEmp.asunto}
                              onChange={(e) =>
                                setNewInterFormEmp({ ...newInterFormEmp, asunto: e.target.value })
                              }
                              className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                              Contacto de la empresa
                            </label>
                            <select
                              value={newInterFormEmp.contactoId}
                              onChange={(e) =>
                                setNewInterFormEmp({ ...newInterFormEmp, contactoId: e.target.value })
                              }
                              className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                            >
                              <option value="">Seleccionar contacto (opcional)...</option>
                              {contactosEmpresa.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.nombre} ({c.cargo || 'Sin cargo'})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                              Tipo
                            </label>
                            <select
                              value={newInterFormEmp.tipo}
                              onChange={(e) =>
                                setNewInterFormEmp({
                                  ...newInterFormEmp,
                                  tipo: e.target.value as any,
                                })
                              }
                              className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                            >
                              <option value="reunion">Reunión</option>
                              <option value="llamada">Llamada</option>
                              <option value="email">Email</option>
                              <option value="feria">Feria</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                Fecha
                              </label>
                              <input
                                type="date"
                                value={newInterFormEmp.fecha}
                                onChange={(e) =>
                                  setNewInterFormEmp({ ...newInterFormEmp, fecha: e.target.value })
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                Estado
                              </label>
                              <select
                                value={newInterFormEmp.estado}
                                onChange={(e) =>
                                  setNewInterFormEmp({
                                    ...newInterFormEmp,
                                    estado: e.target.value as any,
                                  })
                                }
                                className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                              >
                                <option value="pendiente">Pendiente</option>
                                <option value="completada">Completada</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                            Notas / Descripción
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Detalles sobre los acuerdos o temas hablados..."
                            value={newInterFormEmp.descripcion}
                            onChange={(e) =>
                              setNewInterFormEmp({
                                ...newInterFormEmp,
                                descripcion: e.target.value,
                              })
                            }
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-indigo-100">
                          <button
                            type="button"
                            onClick={() => setShowAddInterFormEmp(false)}
                            className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 font-bold text-xs rounded-lg hover:bg-slate-50 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                          >
                            Guardar Interacción
                          </button>
                        </div>
                      </form>
                    )}

                    {interaccionesEmpresa.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        No se han registrado interacciones con este proveedor.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {interaccionesEmpresa.map((inter) => (
                          <div
                            key={inter.id}
                            onClick={() => onOpenInteraccion?.(inter.id!)}
                            className="p-3 bg-slate-50 border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/20 transition-all cursor-pointer flex items-center justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-slate-800">
                                  {inter.asunto}
                                </span>
                                <span className="text-[10px] uppercase font-bold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                  {inter.tipo}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                    inter.estado === 'completada'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                                  }`}
                                >
                                  {inter.estado === 'completada' ? 'Completada' : 'Pendiente'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                                {inter.descripcion || 'Sin descripción'}
                              </p>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {inter.fecha}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>

          {/* Notas Generales Historial */}
          <div className="border-t border-slate-100 pt-5">
            <NotasManager
              notasRaw={localNotas}
              notasHistorial={localNotasHistorial}
              onChange={handleNotasChange}
              title="Notas y Acuerdos del Proveedor"
              placeholder="Escribe una nueva nota, acuerdo comercial o apunte..."
              isCreating={isCreating}
              draftRef={notasDraftRef}
            />
          </div>

          {/* Documentos & Certificaciones */}
          <div className="border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span>Documentos, Certificados y Homologaciones</span>
              </h4>
              {!isCreating && selectedEmpresa?.id && (
                <button
                  type="button"
                  onClick={() => setShowAddDocForm(!showAddDocForm)}
                  className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg border border-indigo-100 transition-colors cursor-pointer"
                >
                  {showAddDocForm ? '✕ Cancelar' : '+ Añadir Documento'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mb-3 font-normal">
              Gestiona certificados de calidad (ISO 9001/14001), pólizas de seguro, acuerdos de confidencialidad y fichas técnicas.
            </p>

            {isCreating ? (
              <div className="p-6 bg-slate-50/60 rounded-xl border border-slate-200/80 text-center">
                <p className="text-xs text-slate-500 font-medium">
                  📄 La subida de certificados de calidad y documentos se activará inmediatamente tras guardar el proveedor.
                </p>
              </div>
            ) : (
              <>
                {showAddDocForm && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!docNombre.trim() || !selectedEmpresa?.id) return;
                      await onAddDocumento(
                        selectedEmpresa.id,
                        docNombre.trim(),
                        docUrl.trim(),
                        docCaducidad || null
                      );
                      setShowAddDocForm(false);
                      setDocNombre('');
                      setDocCaducidad('');
                      setDocUrl('');
                    }}
                    className="mb-4 p-4 bg-indigo-50/40 border border-indigo-100 rounded-xl space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                      <h5 className="text-xs font-bold text-indigo-900 uppercase">
                        Adjuntar Nuevo Documento / Certificado
                      </h5>
                      <button
                        type="button"
                        onClick={() => setShowAddDocForm(false)}
                        className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Nombre del Documento / Certificado *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Ej. Certificado ISO 9001:2015, Seguro RC..."
                          value={docNombre}
                          onChange={(e) => setDocNombre(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                          Fecha de Caducidad / Renovación
                        </label>
                        <input
                          type="date"
                          value={docCaducidad}
                          onChange={(e) => setDocCaducidad(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        URL o Enlace de Acceso
                      </label>
                      <input
                        type="text"
                        placeholder="https://... o ruta en servidor"
                        value={docUrl}
                        onChange={(e) => setDocUrl(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-indigo-100">
                      <button
                        type="button"
                        onClick={() => setShowAddDocForm(false)}
                        className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 font-bold text-xs rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                      >
                        Guardar Documento
                      </button>
                    </div>
                  </form>
                )}

                {docsEmpresa.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    No se han registrado certificados ni documentos para este proveedor.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {docsEmpresa.map((doc) => {
                      const isExpired = doc.caducidad && new Date(doc.caducidad) < new Date();
                      return (
                        <div
                          key={doc.id}
                          className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-lg">📄</span>
                            <div>
                              <p className="font-semibold text-slate-800 text-xs truncate">{doc.nombre}</p>
                              {doc.caducidad && (
                                <p
                                  className={`text-[10px] font-medium flex items-center gap-1 ${
                                    isExpired ? 'text-rose-600' : 'text-slate-500'
                                  }`}
                                >
                                  <Clock className="w-3 h-3" />
                                  {isExpired ? 'Caducado:' : 'Caduca:'} {doc.caducidad}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {doc.url && (
                              <a
                                href={doc.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded"
                                title="Abrir archivo"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                askConfirmation(
                                  "¿Eliminar documento?",
                                  `¿Estás seguro de que deseas eliminar el documento "${doc.nombre}"?`,
                                  () => onDeleteDocumento(doc.id!)
                                );
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Formulario de Evaluación de Desempeño (KPIs OTIF) */}
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <div>
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <span>⭐ Evaluación de Desempeño y KPIs de Relación</span>
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Establece el rendimiento actual del proveedor para calcular su score y estado oficial.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    1. Cumplimiento de Plazos de Entrega (OTIF)
                  </label>
                  {renderStars(evalPlazos, setEvalPlazos)}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    2. Calidad de Producto / Tasa de Defectos
                  </label>
                  {renderStars(evalCalidad, setEvalCalidad)}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    3. Flexibilidad Comercial y Facturación
                  </label>
                  {renderStars(evalFlexibilidad, setEvalFlexibilidad)}
                </div>
              </div>

              <div className="flex flex-col justify-between">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Observaciones y Justificación de la Evaluación
                  </label>
                  <textarea
                    value={evalComentarios}
                    onChange={(e) => setEvalComentarios(e.target.value)}
                    rows={4}
                    placeholder="Detalla incidentes, mejoras observadas o motivos de la puntuación..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs focus:bg-white focus:border-indigo-500 outline-none transition-all resize-none text-slate-700"
                  />
                </div>

                {(() => {
                  const isComplete = evalPlazos > 0 && evalCalidad > 0 && evalFlexibilidad > 0;
                  const avg = isComplete ? (evalPlazos + evalCalidad + evalFlexibilidad) / 3 : 0;
                  return (
                    <div className="mt-3 p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between shadow-sm">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">Score Calculado</span>
                        <p className="text-xl font-black text-slate-800">
                          {isComplete ? `${avg.toFixed(1)} / 5.0` : 'Incompleto'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                          !isComplete
                            ? 'bg-slate-100 text-slate-500 border-slate-200'
                            : avg >= 4.0
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : avg >= 2.5
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {!isComplete
                          ? 'Pendiente'
                          : avg >= 4.0
                          ? 'Excelente'
                          : avg >= 2.5
                          ? 'Aceptable'
                          : 'Riesgo / No Apto'}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5">
                <span>📅</span>
                {isCreating ? (
                  <span>Evaluación inicial que se guardará conjuntamente con el nuevo proveedor.</span>
                ) : selectedEmpresa?.evaluacion?.ultimaActualizacion ? (
                  <span>
                    Última evaluación:{' '}
                    <strong className="text-slate-700">
                      {new Date(selectedEmpresa.evaluacion.ultimaActualizacion).toLocaleString()}
                    </strong>
                  </span>
                ) : (
                  <span>Este proveedor no cuenta con evaluaciones registradas.</span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {evalSaveSuccess && (
                  <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                    <Check className="w-4 h-4" /> ¡Guardado con éxito!
                  </span>
                )}
                {!isCreating && selectedEmpresa?.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      setIsSavingEval(true);
                      const updated = {
                        ...selectedEmpresa,
                        evaluacion: {
                          plazos: evalPlazos,
                          calidad: evalCalidad,
                          flexibilidad: evalFlexibilidad,
                          comentarios: evalComentarios,
                          ultimaActualizacion: new Date().toISOString(),
                        },
                      };
                      await onUpdateEmpresa(updated);
                      setIsSavingEval(false);
                      setEvalSaveSuccess(true);
                      setTimeout(() => setEvalSaveSuccess(false), 4000);
                    }}
                    disabled={isSavingEval || evalPlazos === 0 || evalCalidad === 0 || evalFlexibilidad === 0}
                    className={`px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm ${
                      evalPlazos === 0 || evalCalidad === 0 || evalFlexibilidad === 0
                        ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer hover:shadow'
                    }`}
                  >
                    <Save className="w-4 h-4" />
                    {isSavingEval ? 'Guardando...' : 'Guardar Evaluación de KPIs'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Estado de Homologación Oficial */}
          <div className="border-t border-slate-200 pt-5">
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl shadow-sm">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-2 flex items-center gap-1.5">
                <span>📋 Estado de Homologación Oficial</span>
              </label>
              <select
                value={estadoSeleccionado}
                onChange={async (e) => {
                  const nuevoEstado = e.target.value as any;
                  setEstadoSeleccionado(nuevoEstado);
                  setLocalEstado(nuevoEstado);
                  if (!isCreating) await handleInlineSave('estado', nuevoEstado);
                }}
                className="w-full bg-white border border-slate-200 rounded-lg py-2.5 px-3 text-sm focus:border-indigo-500 outline-none font-semibold text-slate-700 transition-all shadow-sm cursor-pointer"
              >
                <option value="prospecto">🔵 Prospecto (Sin homologar)</option>
                <option value="en_proceso">⏳ En proceso de homologación</option>
                <option value="homologado">✅ Homologado oficial</option>
                <option value="en_cuarentena">⚠️ En cuarentena / Observación</option>
                <option value="no_apto">🚫 No apto / Rechazado</option>
                <option value="inactivo">⚫ Inactivo / De baja</option>
                <option value="validado">✅ Validado / Homologado</option>
              </select>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                El estado de homologación oficial determina las condiciones comerciales y de auditoría con este proveedor.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          {isCreating ? (
            <>
              <div className="text-xs text-slate-500 font-medium hidden sm:block">
                Todos los datos se guardarán conjuntamente en el nuevo proveedor.
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-2xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveNewEmpresa()}
                  disabled={isSavingNew || !localNombre.trim() || !!duplicateEmpresa}
                  title={duplicateEmpresa ? 'Ya existe una empresa registrada con estos datos' : undefined}
                  className={`px-5 py-2 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm ${
                    isSavingNew || !localNombre.trim() || !!duplicateEmpresa
                      ? 'bg-slate-300 cursor-not-allowed opacity-75'
                      : 'bg-indigo-600 hover:bg-indigo-700 cursor-pointer shadow-md'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  {isSavingNew ? 'Guardando...' : duplicateEmpresa ? 'Empresa Duplicada' : 'Guardar Proveedor'}
                </button>
              </div>
            </>
          ) : (
            <div className="flex justify-end w-full">
              <button
                onClick={onClose}
                className="px-5 py-2 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-colors shadow-2xs text-xs cursor-pointer"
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
