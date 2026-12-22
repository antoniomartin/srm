/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Building2, Users, MessageSquare, Settings, Search, Calendar, AlertTriangle, AlertCircle,
  LogOut, Plus, Upload, Download, RefreshCw, CheckCircle2, ChevronRight, X, Sparkles, Filter,
  LayoutGrid, List, Clock, CheckSquare, FileText, Check, ExternalLink, Paperclip, MapPin, Trash2, Tag,
  Smartphone, ShieldCheck, ShieldAlert, Eye, EyeOff, Mic
} from 'lucide-react';

// Firebase core
import {
  auth, db, getUserCollectionPath, testConnection, handleFirestoreError, OperationType, sanitizeForFirestore
} from './firebase';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendEmailVerification, applyActionCode
} from 'firebase/auth';
import {
  collection, doc, setDoc, addDoc, deleteDoc, onSnapshot, getDoc, getDocs, serverTimestamp, query, where
} from 'firebase/firestore';

// Types & Custom Components
import { Empresa, EmpresaTipo, Contacto, Interaccion, Documento, Relacion, GrupoRelacion, UNSPSC_OPTIONS, UnspscCode, PasoInteraccion, AppUser } from './types';
import { CompanyCard } from './components/CompanyCard';
import { ContactCard } from './components/ContactCard';
import { InteractionCard } from './components/InteractionCard';
import { CustomCalendar } from './components/CustomCalendar';
import { LeafletMap } from './components/LeafletMap';
import { FichasModales, ActiveFichaGuard } from './components/FichasModales';
import { ConfirmDialog, ConfirmDialogState } from './components/modals/ConfirmDialog';
import { SearchSelect } from './components/SearchSelect';
import { SearchableEmpresaFilter } from './components/SearchableEmpresaFilter';
import { APP_VERSION_INFO, CHANGELOG } from './data/changelog';
import { PinLocationMapModal } from './components/PinLocationMapModal';
import { TagManager } from './components/TagManager';
import { TagFilterDropdown } from './components/TagFilterDropdown';
import { Logo } from './components/Logo';
import { WipeDatabaseModal } from './components/modals/WipeDatabaseModal';
import { ImportAgendaModal, ImportAgendaResult } from './components/modals/ImportAgendaModal';
import { DataQualityPanel } from './components/DataQualityPanel';
import { DuplicateSuppliersPanel } from './components/DuplicateSuppliersPanel';
import { findDuplicateEmpresa } from './utils/companyDuplicates';
import { VoiceQuickCreateModal } from './components/modals/VoiceQuickCreateModal';
import type { VoiceQuickCreateResult } from './services/aiExtractService';
import { isContactLeftByCompanyChange } from './utils/companyLinks';
import { Pagination } from './components/Pagination';
import { PendingApprovalView } from './components/PendingApprovalView';
import { SuperAdminPanel } from './components/SuperAdminPanel';
import { AiConfigModal } from './components/modals/AiConfigModal';
import { searchUnspscOnDemand } from './services/unspscService';
import { seedDemoDataForUser } from './services/demoSeedService';

// Utilities
import {
  exportToExcel,
  parseExcelFile,
  downloadExcelTemplate,
  parsePasosFromExcel,
  normalizePasosArray,
  deduplicateRepeatedTextBlock,
  getMaxPasoDate,
} from './utils/excel';
import { generateCompanyReportPDF, generateContactReportPDF } from './utils/pdf';
import { exportBulkVCards } from './utils/phoneAgenda';
import {
  generateVerificationCode,
  sendVerificationCodeEmail,
  sendNewUserAdminAlert,
  sendUserApprovedEmail,
} from './services/emailService';

// Superadministrador Principal Designado
export const DESIGNATED_SUPERADMIN_EMAIL = 'antoniomartin@gmail.com';

export const isDesignatedSuperadmin = (email?: string | null): boolean => {
  return (email || '').trim().toLowerCase() === DESIGNATED_SUPERADMIN_EMAIL.toLowerCase();
};

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  // Core Collections
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [contactos, setContactos] = useState<Contacto[]>([]);
  const [interacciones, setInteracciones] = useState<Interaccion[]>([]);
  const [relaciones, setRelaciones] = useState<Relacion[]>([]);
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [syncing, setSyncing] = useState(false);

  // App Navigation & Filters
  const [currentTab, setCurrentTab] = useState<'empresas' | 'contactos' | 'interacciones' | 'mapa' | 'etiquetas' | 'configuracion' | 'supervision'>('empresas');

  // Superadmin & Approval States
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [allAppUsers, setAllAppUsers] = useState<AppUser[]>([]);
  const [supervisedUid, setSupervisedUid] = useState<string | null>(null);
  const [checkingAppUser, setCheckingAppUser] = useState(true);
  const [emailVerificationState, setEmailVerificationState] = useState<{
    status: 'idle' | 'sending' | 'sent' | 'verified' | 'error';
    message?: string;
    code?: string;
  }>({ status: 'idle' });

  // Verificación estricta de Superadministrador (rol explícito o email designado)
  const isSuperadminUser = useMemo(() => {
    const userEmail = (user?.email || '').trim().toLowerCase();
    const appUserEmail = (appUser?.email || '').trim().toLowerCase();
    if (isDesignatedSuperadmin(userEmail) || isDesignatedSuperadmin(appUserEmail)) {
      return true;
    }
    return appUser?.role === 'superadmin' && appUser?.status === 'approved';
  }, [appUser, user]);

  // Pagination States
  const [empresaPage, setEmpresaPage] = useState(1);
  const [empresaItemsPerPage, setEmpresaItemsPerPage] = useState(24);
  const [contactoPage, setContactoPage] = useState(1);
  const [contactoItemsPerPage, setContactoItemsPerPage] = useState(24);
  const [interaccionPage, setInteraccionPage] = useState(1);
  const [interaccionItemsPerPage, setInteraccionItemsPerPage] = useState(24);

  const [mapTipoFilter, setMapTipoFilter] = useState<string>('todos');
  const [mapEstadoFilter, setMapEstadoFilter] = useState<string>('todos');
  const [globalSearch, setGlobalSearch] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [sortBy, setSortBy] = useState('nombre_asc');
  const [selectedEmpresaTags, setSelectedEmpresaTags] = useState<string[]>([]);
  const [empresaTagMatchMode, setEmpresaTagMatchMode] = useState<'AND' | 'OR'>('OR');
  const [selectedContactoTags, setSelectedContactoTags] = useState<string[]>([]);
  const [contactoTagMatchMode, setContactoTagMatchMode] = useState<'AND' | 'OR'>('OR');
  const [selectedInteraccionTags, setSelectedInteraccionTags] = useState<string[]>([]);
  const [interaccionTagMatchMode, setInteraccionTagMatchMode] = useState<'AND' | 'OR'>('OR');
  const [selectedUnspsc, setSelectedUnspsc] = useState<string | null>(null);

  // Global Keyboard Shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setShowSearchModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Rapid Filter
  const [quickFilter, setQuickFilter] = useState('');
  const [interaccionesViewMode, setInteraccionesViewMode] = useState<'grid' | 'timeline'>('timeline');
  const [filtroTipoInteraccion, setFiltroTipoInteraccion] = useState<string>('todos');
  const [filtroEstadoInteraccion, setFiltroEstadoInteraccion] = useState<string>('todos');
  const [filtroEmpresaInteraccion, setFiltroEmpresaInteraccion] = useState<string>('todos');

  // Selected Detail States (Fichas)
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [selectedContId, setSelectedContactoId] = useState<string | null>(null);
  const [selectedInterId, setSelectedInterId] = useState<string | null>(null);

  // Modal History Stack for Back Navigation
  const [modalHistory, setModalHistory] = useState<Array<{ type: 'empresa' | 'contacto' | 'interaccion'; id: string }>>([]);

  // Protección global ante cambios sin guardar al salir/cerrar una ficha
  const activeFichaGuardRef = useRef<ActiveFichaGuard | null>(null);
  const isSavingBeforeExitRef = useRef(false);
  const [unsavedDialogState, setUnsavedDialogState] = useState<ConfirmDialogState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  const requestGuardedAction = (action: () => void, options?: { skipGuard?: boolean }) => {
    const guard = activeFichaGuardRef.current;
    if (options?.skipGuard || !guard || !guard.hasUnsavedChanges()) {
      action();
      return;
    }

    setUnsavedDialogState({
      isOpen: true,
      title: '¿Guardar cambios antes de salir?',
      message: `Has introducido datos en ${guard.entityLabel} que todavía no se han guardado. ¿Quieres guardarlos antes de cerrar la ficha?`,
      confirmLabel: 'Guardar y salir',
      secondaryLabel: 'Salir sin guardar',
      cancelLabel: 'Seguir editando',
      isDestructive: false,
      isSecondaryDestructive: true,
      onConfirm: async () => {
        isSavingBeforeExitRef.current = true;
        try {
          const saved = await guard.saveChanges();
          if (saved) {
            activeFichaGuardRef.current = null;
            action();
          }
        } finally {
          isSavingBeforeExitRef.current = false;
        }
      },
      onSecondaryAction: () => {
        activeFichaGuardRef.current = null;
        action();
      },
    });
  };

  const popModalHistory = () => {
    setModalHistory(prev => {
      if (prev.length === 0) return [];
      const next = [...prev];
      const last = next.pop()!;
      if (last.type === 'empresa') {
        setSelectedEmpId(last.id);
        setSelectedContactoId(null);
        setSelectedInterId(null);
      } else if (last.type === 'contacto') {
        setSelectedContactoId(last.id);
        setSelectedEmpId(null);
        setSelectedInterId(null);
      } else if (last.type === 'interaccion') {
        setSelectedInterId(last.id);
        setSelectedEmpId(null);
        setSelectedContactoId(null);
      }
      return next;
    });
  };

  const handleOpenEmpresa = (id: string | null, options?: { clearHistory?: boolean; skipGuard?: boolean }) => {
    if (id) {
      requestGuardedAction(() => {
        if (options?.clearHistory) {
          setModalHistory([]);
        } else {
          if (selectedInterId) {
            setModalHistory(prev => [...prev, { type: 'interaccion', id: selectedInterId }]);
          } else if (selectedContId) {
            setModalHistory(prev => [...prev, { type: 'contacto', id: selectedContId }]);
          } else if (selectedEmpId && selectedEmpId !== id) {
            setModalHistory(prev => [...prev, { type: 'empresa', id: selectedEmpId }]);
          }
        }
        setSelectedEmpId(id);
        setSelectedContactoId(null);
        setSelectedInterId(null);
        setIsCreatingEmpresa(false);
        setIsCreatingContacto(false);
        setIsCreatingInteraccion(false);
      }, { skipGuard: options?.skipGuard });
    } else {
      handleCloseEmpresa();
    }
  };

  const handleOpenContacto = (id: string | null, options?: { clearHistory?: boolean; skipGuard?: boolean }) => {
    if (id) {
      requestGuardedAction(() => {
        if (options?.clearHistory) {
          setModalHistory([]);
        } else {
          if (selectedInterId) {
            setModalHistory(prev => [...prev, { type: 'interaccion', id: selectedInterId }]);
          } else if (selectedEmpId) {
            setModalHistory(prev => [...prev, { type: 'empresa', id: selectedEmpId }]);
          } else if (selectedContId && selectedContId !== id) {
            setModalHistory(prev => [...prev, { type: 'contacto', id: selectedContId }]);
          }
        }
        setSelectedContactoId(id);
        setSelectedEmpId(null);
        setSelectedInterId(null);
        setIsCreatingEmpresa(false);
        setIsCreatingContacto(false);
        setIsCreatingInteraccion(false);
      }, { skipGuard: options?.skipGuard });
    } else {
      handleCloseContacto();
    }
  };

  const handleOpenInteraccion = (id: string | null, options?: { clearHistory?: boolean; skipGuard?: boolean }) => {
    if (id) {
      requestGuardedAction(() => {
        if (options?.clearHistory) {
          setModalHistory([]);
        } else {
          if (selectedContId) {
            setModalHistory(prev => [...prev, { type: 'contacto', id: selectedContId }]);
          } else if (selectedEmpId) {
            setModalHistory(prev => [...prev, { type: 'empresa', id: selectedEmpId }]);
          } else if (selectedInterId && selectedInterId !== id) {
            setModalHistory(prev => [...prev, { type: 'interaccion', id: selectedInterId }]);
          }
        }
        setSelectedInterId(id);
        setSelectedEmpId(null);
        setSelectedContactoId(null);
        setIsCreatingEmpresa(false);
        setIsCreatingContacto(false);
        setIsCreatingInteraccion(false);
      }, { skipGuard: options?.skipGuard });
    } else {
      handleCloseInteraccion();
    }
  };

  const handleCloseEmpresa = () => {
    requestGuardedAction(() => {
      setSelectedEmpId(null);
      setIsCreatingEmpresa(false);
      setCreatingEmpresaInitial(null);
      popModalHistory();
    });
  };

  const handleCloseContacto = () => {
    requestGuardedAction(() => {
      setSelectedContactoId(null);
      setIsCreatingContacto(false);
      setCreatingContactoInitial(null);
      popModalHistory();
    });
  };

  const handleCloseInteraccion = () => {
    requestGuardedAction(() => {
      setSelectedInterId(null);
      setIsCreatingInteraccion(false);
      setCreatingInteraccionInitial(null);
      popModalHistory();
    });
  };

  // Creation Modals
  const [isCreatingEmpresa, setIsCreatingEmpresa] = useState(false);
  const [creatingEmpresaInitial, setCreatingEmpresaInitial] = useState<Empresa | null>(null);
  const [isCreatingContacto, setIsCreatingContacto] = useState(false);
  const [creatingContactoInitial, setCreatingContactoInitial] = useState<Contacto | null>(null);
  const [isCreatingInteraccion, setIsCreatingInteraccion] = useState(false);
  const [creatingInteraccionInitial, setCreatingInteraccionInitial] = useState<Interaccion | null>(null);
  const [showVoiceQuickModal, setShowVoiceQuickModal] = useState(false);
  const [showAddRelacionModal, setShowAddRelacionModal] = useState(false);

  const [mainUnspscSearch, setMainUnspscSearch] = useState('');
  const [mainUnspscResults, setMainUnspscResults] = useState<UnspscCode[]>([]);
  const [isSearchingMainUnspsc, setIsSearchingMainUnspsc] = useState(false);
  const [showMainUnspscDropdown, setShowMainUnspscDropdown] = useState(false);

  const mainUnspscDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (mainUnspscDropdownRef.current && !mainUnspscDropdownRef.current.contains(event.target as Node)) {
        setShowMainUnspscDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const delayDebounce = setTimeout(async () => {
      setIsSearchingMainUnspsc(true);
      try {
        const codes = await searchUnspscOnDemand(mainUnspscSearch);
        setMainUnspscResults(codes);
      } catch (err) {
        console.error("Error searching UNSPSC for main filters:", err);
      } finally {
        setIsSearchingMainUnspsc(false);
      }
    }, mainUnspscSearch.trim() ? 300 : 0);

    return () => clearTimeout(delayDebounce);
  }, [mainUnspscSearch]);

  // Open / Close alerts modal
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [pinningEmpresa, setPinningEmpresa] = useState<Empresa | null>(null);

  // El menú lateral debe mandar: cerramos cualquier ficha o modal abierto
  const closeAllFichasYModales = () => {
    setSelectedEmpId(null);
    setSelectedContactoId(null);
    setSelectedInterId(null);
    setIsCreatingEmpresa(false);
    setIsCreatingContacto(false);
    setIsCreatingInteraccion(false);
    setCreatingEmpresaInitial(null);
    setCreatingContactoInitial(null);
    setModalHistory([]);
    setShowCalendarModal(false);
    setShowAlertsModal(false);
    setPinningEmpresa(null);
    setShowSearchModal(false);
  };

  const handleNavClick = (tab: 'empresas' | 'contactos' | 'interacciones' | 'mapa' | 'etiquetas' | 'configuracion' | 'supervision') => {
    requestGuardedAction(() => {
      closeAllFichasYModales();
      setCurrentTab(tab);
      setQuickFilter('');
    });
  };

  const handleOpenCalendarNav = () => {
    requestGuardedAction(() => {
      closeAllFichasYModales();
      setShowCalendarModal(true);
    });
  };

  const handleOpenAlertsNav = () => {
    requestGuardedAction(() => {
      closeAllFichasYModales();
      setShowAlertsModal(true);
    });
  };

  const handleCreateNav = () => {
    requestGuardedAction(() => {
      closeAllFichasYModales();
      if (currentTab === 'empresas') handleOpenCreateEmpresa(true);
      else if (currentTab === 'contactos') handleOpenCreateContacto(undefined, true);
      else handleOpenCreateInteraccion(true);
    });
  };

  useEffect(() => {
    if (showCalendarModal || showAlertsModal) {
      const original = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = original;
      };
    }
  }, [showCalendarModal, showAlertsModal]);

  // Import / Export State
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number; message: string } | null>(null);
  const [importResultModal, setImportResultModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    details?: string[];
    isSuccess?: boolean;
  } | null>(null);
  const [exportNotice, setExportNotice] = useState<{ message: string; isError?: boolean } | null>(null);
  const [isCleaningDuplicates, setIsCleaningDuplicates] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [showWipeModal, setShowWipeModal] = useState(false);
  const [showAiConfigModal, setShowAiConfigModal] = useState(false);
  const [hasGeminiKey, setHasGeminiKey] = useState(() => Boolean((localStorage.getItem('gemini_api_key') || '').trim()));
  const [showImportAgendaModal, setShowImportAgendaModal] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState<{ version: string; commitHash?: string } | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let cancelled = false;
    const checkVersion = async () => {
      try {
        const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const remote = await res.json();
        const remoteVer = String(remote?.version || '').trim();
        const remoteHash = String(remote?.commitHash || '').trim();
        const versionChanged = Boolean(remoteVer && remoteVer !== APP_VERSION_INFO.version);
        const hashChanged = Boolean(
          remoteHash &&
            remoteHash !== 'local' &&
            APP_VERSION_INFO.commitHash !== 'local' &&
            remoteHash !== APP_VERSION_INFO.commitHash
        );
        if (!cancelled && (versionChanged || hashChanged)) {
          setUpdateAvailable({ version: remoteVer || APP_VERSION_INFO.version, commitHash: remoteHash });
        }
      } catch {
        // ignore network errors during background version check
      }
    };
    checkVersion();
    const onFocus = () => checkVersion();
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(checkVersion, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, []);

  // Navegación con el botón "Atrás" del móvil / navegador (cierra la última ventana abierta)
  const pushedHistoryCountRef = useRef(0);
  const ignoringPopstateCountRef = useRef(0);
  const closeTopmostModalRef = useRef<() => void>(() => { });

  closeTopmostModalRef.current = () => {
    if (unsavedDialogState.isOpen) {
      setUnsavedDialogState((prev) => ({ ...prev, isOpen: false }));
    } else if (showAiConfigModal) {
      setShowAiConfigModal(false);
    } else if (showWipeModal) {
      setShowWipeModal(false);
    } else if (showImportAgendaModal) {
      setShowImportAgendaModal(false);
    } else if (pinningEmpresa) {
      setPinningEmpresa(null);
    } else if (showAddRelacionModal) {
      setShowAddRelacionModal(false);
    } else if (showSearchModal) {
      setShowSearchModal(false);
    } else if (selectedEmpId || isCreatingEmpresa) {
      handleCloseEmpresa();
    } else if (selectedContId || isCreatingContacto) {
      handleCloseContacto();
    } else if (selectedInterId || isCreatingInteraccion) {
      handleCloseInteraccion();
    } else if (showAlertsModal) {
      setShowAlertsModal(false);
    } else if (showCalendarModal) {
      setShowCalendarModal(false);
    }
  };

  const hasOpenFicha = Boolean(
    selectedEmpId ||
    isCreatingEmpresa ||
    selectedContId ||
    isCreatingContacto ||
    selectedInterId ||
    isCreatingInteraccion
  );

  const hasFullScreenOverlay = Boolean(
    showImportAgendaModal ||
    hasOpenFicha ||
    showCalendarModal ||
    showAlertsModal
  );

  useEffect(() => {
    document.documentElement.style.overflow = hasFullScreenOverlay ? 'hidden' : '';
    document.body.style.overflow = hasFullScreenOverlay ? 'hidden' : '';
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, [hasFullScreenOverlay]);

  const openModalDepth =
    (showCalendarModal ? 1 : 0) +
    (showAlertsModal ? 1 : 0) +
    (hasOpenFicha ? 1 + modalHistory.length : 0) +
    (showSearchModal ? 1 : 0) +
    (showAddRelacionModal ? 1 : 0) +
    (pinningEmpresa ? 1 : 0) +
    (showImportAgendaModal ? 1 : 0) +
    (showWipeModal ? 1 : 0) +
    (showAiConfigModal ? 1 : 0) +
    (unsavedDialogState.isOpen ? 1 : 0);

  useEffect(() => {
    const current = pushedHistoryCountRef.current;
    if (openModalDepth > current) {
      const diff = openModalDepth - current;
      for (let i = 0; i < diff; i++) {
        window.history.pushState({ srmModalDepth: current + i + 1 }, '');
      }
      pushedHistoryCountRef.current = openModalDepth;
    } else if (openModalDepth < current) {
      const diff = current - openModalDepth;
      pushedHistoryCountRef.current = openModalDepth;
      ignoringPopstateCountRef.current += 1;
      window.history.go(-diff);
    }
  }, [openModalDepth]);

  useEffect(() => {
    const handlePopState = () => {
      if (ignoringPopstateCountRef.current > 0) {
        ignoringPopstateCountRef.current -= 1;
        return;
      }
      if (pushedHistoryCountRef.current > 0) {
        pushedHistoryCountRef.current -= 1;
        closeTopmostModalRef.current();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // 0. Procesar enlaces de verificación de correo si llegan parámetros oobCode en la URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = params.get('oobCode');

    if (mode === 'verifyEmail' && oobCode) {
      applyActionCode(auth, oobCode)
        .then(async () => {
          window.history.replaceState({}, document.title, window.location.pathname);
          if (auth.currentUser) {
            await auth.currentUser.reload().catch(() => { });
            const uid = auth.currentUser.uid;
            await setDoc(doc(db, 'app_users', uid), { emailVerified: true }, { merge: true }).catch(() => { });
            setAppUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
          }
          setEmailVerificationState({
            status: 'verified',
            message: '✓ ¡Correo electrónico validado correctamente!',
          });
        })
        .catch((err: any) => {
          console.error('Error applying email verification action code:', err);
          setEmailVerificationState({
            status: 'error',
            code: err?.code,
            message: err?.code === 'auth/invalid-action-code'
              ? 'El enlace de verificación ha caducado o ya fue utilizado. Pulsa «Reenviar correo de validación» si aún aparece pendiente.'
              : `No se pudo aplicar el enlace de verificación (${err?.code || err?.message || 'error desconocido'}).`,
          });
        });
    }
  }, []);

  // 1. Auth Listener & AppUser Profile
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthLoading(false);
      setCheckingAppUser(true);

      if (u) {
        // Recargar siempre desde el servidor de Firebase Auth para obtener emailVerified actualizado
        await u.reload().catch(() => { });
        const liveUser = auth.currentUser || u;
        const isLiveEmailVerified = Boolean(liveUser.emailVerified);
        const isTargetSuperadmin = isDesignatedSuperadmin(liveUser.email);
        const cleanEmail = (liveUser.email || '').trim().toLowerCase();

        const fallbackProfile: AppUser = {
          uid: liveUser.uid,
          email: liveUser.email || '',
          role: isTargetSuperadmin ? 'superadmin' : 'user',
          status: isTargetSuperadmin ? 'approved' : 'pending',
          createdAt: new Date().toISOString(),
          emailVerified: isLiveEmailVerified,
        };

        try {
          // Sincronizar la API Key privada de Gemini del usuario desde Firestore
          try {
            const aiSnap = await getDoc(doc(db, 'users', liveUser.uid, 'private', 'ai_config'));
            if (aiSnap.exists()) {
              const cloudKey = String(aiSnap.data()?.geminiApiKey || '').trim();
              if (cloudKey) {
                localStorage.setItem('gemini_api_key', cloudKey);
                setHasGeminiKey(true);
              }
            }
          } catch {
            // Si aún no existe o las reglas no se han desplegado, mantener estado local
          }

          const userDocRef = doc(db, 'app_users', liveUser.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (!userDocSnap.exists()) {
            // Comprobar si existe un perfil pre-autorizado por email creado por el superadmin
            let preAuthorized: Partial<AppUser> | null = null;
            if (cleanEmail) {
              const preAuthDocId = `user_${cleanEmail.replace(/[@.]/g, '_')}`;
              try {
                const preSnap = await getDoc(doc(db, 'app_users', preAuthDocId));
                if (preSnap.exists()) {
                  preAuthorized = preSnap.data() as Partial<AppUser>;
                }
              } catch { }
            }

            const newProfile: AppUser = {
              uid: liveUser.uid,
              email: liveUser.email || '',
              role: isTargetSuperadmin ? 'superadmin' : (preAuthorized?.role || 'user'),
              status: isTargetSuperadmin ? 'approved' : (preAuthorized?.status || 'pending'),
              createdAt: preAuthorized?.createdAt || new Date().toISOString(),
              emailVerified: isLiveEmailVerified,
            };

            await setDoc(userDocRef, sanitizeForFirestore(newProfile), { merge: true }).catch(() => { });
            setAppUser(newProfile);
            seedDemoDataForUser(liveUser.uid).catch(() => { });
          } else {
            const currentProfile = userDocSnap.data() as AppUser;
            const mergedEmailVerified = Boolean(currentProfile.emailVerified || isLiveEmailVerified);

            // Asegurar que el superadmin designado siempre tenga rol superadmin y esté aprobado
            if (isTargetSuperadmin && (currentProfile.role !== 'superadmin' || currentProfile.status !== 'approved')) {
              const upgraded: AppUser = {
                ...currentProfile,
                role: 'superadmin',
                status: 'approved',
                emailVerified: true,
              };
              await setDoc(userDocRef, sanitizeForFirestore(upgraded), { merge: true }).catch(() => { });
              setAppUser(upgraded);
            } else {
              // Si Firebase Auth confirma emailVerified=true pero Firestore tenía false, sincronizarlo
              if (isLiveEmailVerified && !currentProfile.emailVerified) {
                await setDoc(userDocRef, { emailVerified: true }, { merge: true }).catch(() => { });
              }
              setAppUser({
                ...currentProfile,
                emailVerified: mergedEmailVerified,
              });
            }
          }
        } catch (err) {
          console.warn('Notice loading app_users profile (falling back to pending session):', err);
          setAppUser(fallbackProfile);
        } finally {
          setCheckingAppUser(false);
        }
      } else {
        localStorage.removeItem('gemini_api_key');
        setHasGeminiKey(false);
        setAppUser(null);
        setAllAppUsers([]);
        setSupervisedUid(null);
        setCheckingAppUser(false);
      }
    });
    return () => unsub();
  }, []);

  // Escucha en tiempo real del perfil del usuario (por si el admin lo aprueba en vivo)
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, 'app_users', user.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as AppUser;
        const liveVerified = Boolean(auth.currentUser?.emailVerified);
        if (liveVerified && !data.emailVerified) {
          setDoc(doc(db, 'app_users', user.uid), { emailVerified: true }, { merge: true }).catch(() => { });
        }
        setAppUser({
          ...data,
          emailVerified: Boolean(data.emailVerified || liveVerified),
        });
      }
    }, (err) => {
      console.warn('Notice listening to user profile in app_users:', err);
    });
    return () => unsub();
  }, [user]);

  // Si el usuario es superadmin, escucha en tiempo real la lista completa de usuarios
  useEffect(() => {
    if (!user || !isSuperadminUser) return;
    const unsub = onSnapshot(collection(db, 'app_users'), (snap) => {
      let usersList = snap.docs.map(d => ({ ...d.data(), uid: d.id } as AppUser));

      // Garantizar que usuarios clave de la organización siempre figuren en la lista
      const defaultUsers: { email: string; role: 'superadmin' | 'user'; status: 'approved' | 'pending' }[] = [
        { email: 'antoniomartin@gmail.com', role: 'superadmin', status: 'approved' },
      ];

      for (const def of defaultUsers) {
        if (!usersList.some(u => u.email.toLowerCase() === def.email.toLowerCase())) {
          usersList.push({
            uid: `user_${def.email.replace(/[@.]/g, '_')}`,
            email: def.email,
            role: def.role,
            status: def.status,
            createdAt: new Date().toISOString(),
          });
        }
      }

      usersList.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setAllAppUsers(usersList);
    }, (err) => {
      console.warn('Notice listening to app_users collection:', err);
    });
    return () => unsub();
  }, [user, isSuperadminUser]);

  // Persistir en Firestore los usuarios clave si aún no están guardados
  useEffect(() => {
    if (!user || !isSuperadminUser) return;
    const persistDefaultUsers = async () => {
      const defaultUsers = [
        { email: 'antoniomartin@gmail.com', role: 'superadmin' as const, status: 'approved' as const },
      ];

      for (const def of defaultUsers) {
        try {
          const q = query(collection(db, 'app_users'), where('email', '==', def.email));
          const snap = await getDocs(q);
          if (snap.empty) {
            const docId = `user_${def.email.replace(/[@.]/g, '_')}`;
            await setDoc(doc(db, 'app_users', docId), sanitizeForFirestore({
              uid: docId,
              email: def.email,
              role: def.role,
              status: def.status,
              createdAt: new Date().toISOString(),
            }), { merge: true });
          }
        } catch (e) {
          console.warn(`Notice persisting default user ${def.email}:`, e);
        }
      }

      // Rehabilitar todos los correos bloqueados/rechazados una sola vez automáticamente
      try {
        let alreadyUnblocked = false;
        try {
          alreadyUnblocked = localStorage.getItem('srm_unblock_all_v1') === 'done';
        } catch { }
        if (!alreadyUnblocked) {
          const flagSnap = await getDoc(doc(db, 'app_config', 'unblock_all_v1')).catch(() => null);
          if (flagSnap && flagSnap.exists()) {
            alreadyUnblocked = true;
            try { localStorage.setItem('srm_unblock_all_v1', 'done'); } catch { }
          }
        }

        if (!alreadyUnblocked) {
          // 1. Vaciar completamente la colección blocked_users
          try {
            const blockedSnap = await getDocs(collection(db, 'blocked_users'));
            for (const bDoc of blockedSnap.docs) {
              await deleteDoc(bDoc.ref).catch(() => { });
            }
          } catch { }

          // 2. Rehabilitar todos los usuarios en estado 'rejected' a 'pending' (limpiando marcas de borrado)
          try {
            const rejectedQ = query(collection(db, 'app_users'), where('status', '==', 'rejected'));
            const rejectedSnap = await getDocs(rejectedQ);
            for (const rDoc of rejectedSnap.docs) {
              await setDoc(
                rDoc.ref,
                { status: 'pending', deletedAt: null, deletedBy: null },
                { merge: true }
              ).catch(() => { });
            }
          } catch { }

          await setDoc(
            doc(db, 'app_config', 'unblock_all_v1'),
            { completedAt: new Date().toISOString(), by: user.email || user.uid },
            { merge: true }
          ).catch(() => { });
          try { localStorage.setItem('srm_unblock_all_v1', 'done'); } catch { }
        }
      } catch (e) {
        console.warn('Notice running automatic unblock cleanup:', e);
      }
    };
    persistDefaultUsers();
  }, [user, isSuperadminUser]);

  // Escape key listener for search, alerts, calendar and active fichas (with unsaved changes protection)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (unsavedDialogState.isOpen) {
          setUnsavedDialogState((prev) => ({ ...prev, isOpen: false }));
          return;
        }
        if (showSearchModal || showAlertsModal || showCalendarModal || pinningEmpresa) {
          setShowSearchModal(false);
          setShowAlertsModal(false);
          setShowCalendarModal(false);
          setPinningEmpresa(null);
          return;
        }
        if (selectedInterId || isCreatingInteraccion) {
          handleCloseInteraccion();
        } else if (selectedContId || isCreatingContacto) {
          handleCloseContacto();
        } else if (selectedEmpId || isCreatingEmpresa) {
          handleCloseEmpresa();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Advertencia nativa del navegador al cerrar/recargar pestaña con datos sin guardar
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (activeFichaGuardRef.current?.hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // 2. Real-time Collections Synchronization (Soporta modo supervisión)
  useEffect(() => {
    if (!user) return;
    // Si no es el superadmin y la cuenta no está aprobada, no sincronizar datos
    if (!isSuperadminUser && appUser?.status !== 'approved') return;

    setSyncing(true);
    const unsubscribers: (() => void)[] = [];
    const effectiveUid = supervisedUid || user.uid;

    const syncCollection = (colName: string, setter: (data: any[]) => void) => {
      const path = getUserCollectionPath(colName, effectiveUid);
      const unsub = onSnapshot(collection(db, path), (snap) => {
        const data = snap.docs.map(d => ({ ...d.data(), id: d.id }));
        setter(data);
      }, (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      });
      unsubscribers.push(unsub);
    };

    syncCollection('empresas', setEmpresas);
    syncCollection('contactos', setContactos);
    syncCollection('interacciones', setInteracciones);
    syncCollection('relaciones', setRelaciones);
    syncCollection('documentos', setDocumentos);

    setSyncing(false);

    return () => {
      unsubscribers.forEach(u => u());
    };
  }, [user, supervisedUid, appUser, isSuperadminUser]);

  // Auth Actions
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    try {
      await signInWithEmailAndPassword(auth, authEmail, authPassword);
    } catch (err: any) {
      setAuthError(err.message || 'Error de autenticación');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const cleanEmail = authEmail.trim().toLowerCase();

    // 1. Validación de formato de correo electrónico
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setAuthError('Por favor introduce una dirección de correo electrónico válida (ej. usuario@empresa.com).');
      return;
    }

    try {
      setEmailVerificationState({ status: 'sending', message: 'Enviando código de verificación a tu correo...' });
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, authPassword);
      if (cred.user) {
        const isTargetSuperadmin = isDesignatedSuperadmin(cred.user.email || cleanEmail);

        // Generar código de verificación de 6 dígitos (caduca en 30 min)
        const verificationCode = generateVerificationCode();
        const verificationCodeExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

        // Comprobar si el superadmin había pre-autorizado este correo
        let preAuthorized: Partial<AppUser> | null = null;
        try {
          const preSnap = await getDoc(doc(db, 'app_users', `user_${cleanEmail.replace(/[@.]/g, '_')}`));
          if (preSnap.exists()) {
            preAuthorized = preSnap.data() as Partial<AppUser>;
          }
        } catch { }

        const newProfile: AppUser = {
          uid: cred.user.uid,
          email: cred.user.email || cleanEmail,
          role: isTargetSuperadmin ? 'superadmin' : (preAuthorized?.role || 'user'),
          status: isTargetSuperadmin ? 'approved' : (preAuthorized?.status || 'pending'),
          createdAt: new Date().toISOString(),
          emailVerified: isTargetSuperadmin ? true : Boolean(cred.user.emailVerified),
          verificationSentAt: new Date().toISOString(),
          ...(isTargetSuperadmin ? {} : { verificationCode, verificationCodeExpiresAt }),
        };

        try {
          await setDoc(doc(db, 'app_users', cred.user.uid), sanitizeForFirestore(newProfile), { merge: true });
        } catch (profileErr) {
          console.warn('Notice saving new user profile in app_users:', profileErr);
        }
        setAppUser(newProfile);
        seedDemoDataForUser(cred.user.uid).catch(() => { });

        // Enviar correo real con código de 6 dígitos vía Google Apps Script (Gmail)
        if (!isTargetSuperadmin) {
          const sendRes = await sendVerificationCodeEmail(cleanEmail, verificationCode);
          if (sendRes.ok) {
            setEmailVerificationState({
              status: 'sent',
              message: `✓ Hemos enviado un código de verificación de 6 dígitos a ${cleanEmail}. Introdúcelo abajo para validar tu correo.`,
            });
          } else if (sendRes.notConfigured) {
            setEmailVerificationState({
              status: 'error',
              code: 'email_not_configured',
              message: '⚠️ El servicio de envío de correo aún no está conectado en el Panel de Supervisión (Google Apps Script). Contacta con antoniomartin@gmail.com.',
            });
          } else {
            setEmailVerificationState({
              status: 'error',
              message: `⚠️ No se pudo enviar el código de verificación: ${sendRes.error || 'Error al contactar con el servicio de correo'}.`,
            });
          }

          // Registrar notificación administrativa en Firestore y enviar aviso por correo al superadmin
          addDoc(collection(db, 'admin_notifications'), sanitizeForFirestore({
            type: 'new_user_registration',
            userEmail: cleanEmail,
            userUid: cred.user.uid,
            createdAt: new Date().toISOString(),
            read: false,
          })).catch(() => { });

          sendNewUserAdminAlert(cleanEmail, cred.user.uid).catch(() => { });
        }
      }
    } catch (err: any) {
      setEmailVerificationState({ status: 'idle' });
      if (err?.code === 'auth/email-already-in-use') {
        setAuthError('Este correo ya tiene una cuenta registrada. Usa «Iniciar sesión» con tu contraseña.');
      } else if (err?.code === 'auth/weak-password') {
        setAuthError('La contraseña debe tener al menos 6 caracteres.');
      } else if (err?.code === 'auth/invalid-email') {
        setAuthError('La dirección de correo electrónico no tiene un formato válido.');
      } else {
        setAuthError(err.message || 'Error al registrarse');
      }
    }
  };

  const handleLogout = async () => {
    setSupervisedUid(null);
    setEmailVerificationState({ status: 'idle' });
    await signOut(auth);
  };

  // Superadmin actions for user approval & roles
  const handleUpdateUserStatus = async (targetUid: string, newStatus: 'approved' | 'rejected') => {
    try {
      const targetUser = allAppUsers.find(u => u.uid === targetUid);
      if (targetUser && isDesignatedSuperadmin(targetUser.email) && newStatus === 'rejected') {
        setExportNotice({
          message: `⚠️ No se puede suspender al superadministrador principal (${DESIGNATED_SUPERADMIN_EMAIL}).`,
          isError: true,
        });
        setTimeout(() => setExportNotice(null), 4000);
        return;
      }

      // Actualizar estado en memoria primero para reactividad instantánea
      setAllAppUsers(prev => prev.map(u => u.uid === targetUid ? { ...u, status: newStatus } : u));

      try {
        await setDoc(doc(db, 'app_users', targetUid), {
          status: newStatus,
          approvedAt: newStatus === 'approved' ? new Date().toISOString() : null,
          approvedBy: user?.email || user?.uid,
          ...(newStatus === 'approved' ? { deletedAt: null, deletedBy: null } : {}),
        }, { merge: true });

        // Si se aprueba, eliminar cualquier bloqueo previo en blocked_users
        if (newStatus === 'approved' && targetUser?.email) {
          const blockedDocId = `blocked_${targetUser.email.trim().toLowerCase().replace(/[@.]/g, '_')}`;
          await deleteDoc(doc(db, 'blocked_users', blockedDocId)).catch(() => { });
        }
      } catch (firestoreErr: any) {
        console.warn('Notice writing user status to Firestore app_users (offline or restricted permissions):', firestoreErr);
      }

      // Notificar por correo al usuario cuando es aprobado (vía Google Apps Script / Gmail)
      if (newStatus === 'approved' && targetUser?.email) {
        sendUserApprovedEmail(targetUser.email).catch((e) =>
          console.warn('Notice sending approval notification:', e)
        );
      }
      setExportNotice({
        message: newStatus === 'approved' ? '✅ Usuario aprobado con éxito.' : '🚫 Acceso de usuario suspendido/rechazado.',
      });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error updating user status:', err);
      setExportNotice({ message: `❌ Error al actualizar estado del usuario: ${err.message || 'Error'}`, isError: true });
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  const handleUpdateUserRole = async (targetUid: string, newRole: 'superadmin' | 'user') => {
    try {
      const targetUser = allAppUsers.find(u => u.uid === targetUid);
      if (targetUser && isDesignatedSuperadmin(targetUser.email) && newRole !== 'superadmin') {
        setExportNotice({
          message: `⚠️ No se puede revocar el rol de superadministrador a ${DESIGNATED_SUPERADMIN_EMAIL}.`,
          isError: true,
        });
        setTimeout(() => setExportNotice(null), 4000);
        return;
      }

      setAllAppUsers(prev => prev.map(u => u.uid === targetUid ? { ...u, role: newRole } : u));

      try {
        await setDoc(doc(db, 'app_users', targetUid), {
          role: newRole,
        }, { merge: true });
      } catch (firestoreErr: any) {
        console.warn('Notice writing user role to Firestore app_users:', firestoreErr);
      }

      setExportNotice({
        message: `✅ Rol actualizado a ${newRole === 'superadmin' ? 'Superadmin' : 'Usuario'}.`,
      });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error updating user role:', err);
      setExportNotice({ message: `❌ Error al actualizar rol del usuario: ${err.message || 'Error'}`, isError: true });
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  const handleAddUser = async (email: string, role: 'superadmin' | 'user', status: 'approved' | 'pending') => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;

    try {
      const docId = `user_${cleanEmail.replace(/[@.]/g, '_')}`;
      const newUserProfile: AppUser = {
        uid: docId,
        email: cleanEmail,
        role,
        status,
        createdAt: new Date().toISOString(),
      };

      // Actualizar estado en memoria inmediatamente
      setAllAppUsers(prev => {
        const filtered = prev.filter(u => u.email.toLowerCase() !== cleanEmail);
        return [newUserProfile, ...filtered];
      });

      // Intentar guardar en Firestore app_users y limpiar cualquier bloqueo previo en blocked_users
      try {
        await setDoc(doc(db, 'app_users', docId), sanitizeForFirestore(newUserProfile), { merge: true });
        const blockedDocId = `blocked_${cleanEmail.replace(/[@.]/g, '_')}`;
        await deleteDoc(doc(db, 'blocked_users', blockedDocId)).catch(() => { });
      } catch (firestoreErr: any) {
        console.warn('Notice writing new user to Firestore app_users (offline or restricted permissions):', firestoreErr);
      }

      setExportNotice({
        message: `✅ Usuario ${cleanEmail} registrado (${role === 'superadmin' ? 'Superadmin' : 'Usuario'} - ${status === 'approved' ? 'Aprobado' : 'Pendiente'}).`,
      });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error adding user:', err);
      setExportNotice({
        message: `❌ Error al añadir usuario: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  const handleUnblockAllEmails = async () => {
    try {
      let unblockedCount = 0;

      // 1. Eliminar todos los documentos de blocked_users
      try {
        const blockedSnap = await getDocs(collection(db, 'blocked_users'));
        for (const bDoc of blockedSnap.docs) {
          await deleteDoc(bDoc.ref).catch(() => { });
          unblockedCount++;
        }
      } catch (e) {
        console.warn('Notice clearing blocked_users:', e);
      }

      // 2. Rehabilitar todos los usuarios rechazados en app_users a estado pendiente
      try {
        const snap = await getDocs(collection(db, 'app_users'));
        for (const d of snap.docs) {
          const data = d.data() as any;
          if (data.status === 'rejected' || data.deletedAt) {
            await setDoc(
              d.ref,
              { status: 'pending', deletedAt: null, deletedBy: null },
              { merge: true }
            ).catch(() => { });
            unblockedCount++;
          }
        }
      } catch (e) {
        console.warn('Notice rehabilitating rejected app_users:', e);
      }

      setAllAppUsers((prev) =>
        prev.map((u) => (u.status === 'rejected' ? { ...u, status: 'pending' } : u))
      );

      setExportNotice({
        message:
          unblockedCount > 0
            ? `✅ Todos los correos bloqueados/rechazados han sido habilitados nuevamente.`
            : `✅ No quedaban correos bloqueados; todos están habilitados.`,
      });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error unblocking all emails:', err);
      setExportNotice({
        message: `❌ Error al desbloquear correos: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  const handleDeleteUser = async (targetUid: string) => {
    try {
      const targetUser = allAppUsers.find(u => u.uid === targetUid);
      if (targetUser && isDesignatedSuperadmin(targetUser.email)) {
        setExportNotice({
          message: `⚠️ No se puede eliminar al superadministrador principal (${DESIGNATED_SUPERADMIN_EMAIL}).`,
          isError: true,
        });
        setTimeout(() => setExportNotice(null), 4000);
        return;
      }

      // Eliminar limpiamente los documentos del usuario en app_users (sin dejar el correo bloqueado permanentemente)
      await deleteDoc(doc(db, 'app_users', targetUid)).catch(() => { });
      if (targetUser?.email) {
        const lowerEmail = targetUser.email.toLowerCase();
        const blockedDocId = `blocked_${lowerEmail.replace(/[@.]/g, '_')}`;
        await deleteDoc(doc(db, 'blocked_users', blockedDocId)).catch(() => { });

        const q = query(collection(db, 'app_users'), where('email', '==', lowerEmail));
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          await deleteDoc(d.ref).catch(() => { });
        }
      }

      setAllAppUsers(prev => prev.filter(u => u.uid !== targetUid && u.email.toLowerCase() !== targetUser?.email.toLowerCase()));

      setExportNotice({
        message: `🗑️ Usuario eliminado correctamente del panel de supervisión.`,
      });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error deleting user:', err);
      setExportNotice({
        message: `❌ Error al eliminar usuario: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 4000);
    }
  };

  // CRUD Operations Helpers (wrapped to adhere to standard error handlers)
  const saveDocument = async (col: string, data: any, id?: string, skipSyncState = false): Promise<string | undefined> => {
    if (!skipSyncState) setSyncing(true);
    const effectiveUid = supervisedUid || user?.uid;
    const path = getUserCollectionPath(col, effectiveUid);
    try {
      const sanitizedData = sanitizeForFirestore(data);
      if (id) {
        await setDoc(doc(db, path, id), sanitizedData, { merge: true });
        return id;
      } else {
        const payload = sanitizeForFirestore({
          ...sanitizedData,
          fecha_creacion: sanitizedData?.fecha_creacion || new Date().toISOString()
        });
        const docRef = await addDoc(collection(db, path), payload);
        return docRef.id;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
      return undefined;
    } finally {
      if (!skipSyncState) setSyncing(false);
    }
  };

  const deleteDocument = async (col: string, id: string) => {
    setSyncing(true);
    const effectiveUid = supervisedUid || user?.uid;
    const path = getUserCollectionPath(col, effectiveUid);
    try {
      await deleteDoc(doc(db, path, id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setSyncing(false);
    }
  };

  // Complete Database Wipe (with triple validation)
  const handleWipeDatabase = async (onProgress: (msg: string) => void) => {
    setSyncing(true);
    try {
      const total = empresas.length + contactos.length + interacciones.length + relaciones.length + documentos.length;
      let count = 0;

      // 1. Delete all empresas
      for (const e of empresas) {
        if (e.id) {
          const path = getUserCollectionPath('empresas');
          await deleteDoc(doc(db, path, e.id));
          count++;
          onProgress(`Borrando proveedores (${count}/${total})...`);
        }
      }

      // 2. Delete all contactos
      for (const c of contactos) {
        if (c.id) {
          const path = getUserCollectionPath('contactos');
          await deleteDoc(doc(db, path, c.id));
          count++;
          onProgress(`Borrando contactos (${count}/${total})...`);
        }
      }

      // 3. Delete all interacciones
      for (const i of interacciones) {
        if (i.id) {
          const path = getUserCollectionPath('interacciones');
          await deleteDoc(doc(db, path, i.id));
          count++;
          onProgress(`Borrando interacciones (${count}/${total})...`);
        }
      }

      // 4. Delete all relaciones
      for (const r of relaciones) {
        if (r.id) {
          const path = getUserCollectionPath('relaciones');
          await deleteDoc(doc(db, path, r.id));
          count++;
          onProgress(`Borrando relaciones (${count}/${total})...`);
        }
      }

      // 5. Delete all documentos
      for (const d of documentos) {
        if (d.id) {
          const path = getUserCollectionPath('documentos');
          await deleteDoc(doc(db, path, d.id));
          count++;
          onProgress(`Borrando documentos (${count}/${total})...`);
        }
      }

      // Reset state in memory
      setEmpresas([]);
      setContactos([]);
      setInteracciones([]);
      setRelaciones([]);
      setDocumentos([]);

      setExportNotice({
        message: '🗑️ Base de datos eliminada por completo. Tu SRM ha sido restablecido a cero.'
      });
      setTimeout(() => setExportNotice(null), 6000);
    } catch (err: any) {
      console.error('Error al vaciar la base de datos:', err);
      handleFirestoreError(err, OperationType.DELETE, null);
      throw err;
    } finally {
      setSyncing(false);
    }
  };

  const handleLoadDemoDataset = async () => {
    if (!user?.uid || isLoadingDemo) return;
    if (supervisedUid) {
      setExportNotice({
        message: '⚠️ No puedes cargar datos de prueba mientras estás en Modo Supervisión.',
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 4000);
      return;
    }

    if (empresas.length > 0 || contactos.length > 0 || interacciones.length > 0) {
      const ok = window.confirm(
        'Se cargará el set completo de datos de muestra (6 proveedores, 9 contactos, 7 interacciones con pasos, 6 relaciones y 6 documentos) con todas las fechas adaptadas al día de hoy.\n\nNo se borrarán tus propios registros reales; si ya cargaste el set de muestra antes, se actualizarán sus fechas a hoy. ¿Continuar?'
      );
      if (!ok) return;
    }

    setIsLoadingDemo(true);
    setSyncing(true);
    try {
      await seedDemoDataForUser(user.uid, { force: true });
      setExportNotice({
        message: '✅ Set de datos de prueba cargado con fechas de hoy. Ya puedes verlo en el Calendario.',
      });
      setTimeout(() => setExportNotice(null), 6000);
    } catch (err: any) {
      console.error('Error al cargar el set de datos de muestra:', err);
      setExportNotice({
        message: `❌ Error al cargar el set de datos de muestra: ${err?.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 6000);
    } finally {
      setIsLoadingDemo(false);
      setSyncing(false);
    }
  };

  // Scores and Alert Calculations
  const scores = useMemo(() => {
    const res: { [id: string]: { nivel: 'verde' | 'amarillo' | 'rojo' | 'gris'; label: string; dias: number | null } } = {};
    empresas.forEach(emp => {
      // Prioritize Performance Evaluation score if present
      if (emp.evaluacion && emp.evaluacion.plazos > 0 && emp.evaluacion.calidad > 0 && emp.evaluacion.flexibilidad > 0) {
        const avg = (emp.evaluacion.plazos + emp.evaluacion.calidad + emp.evaluacion.flexibilidad) / 3;
        let nivel: 'verde' | 'amarillo' | 'rojo' = 'verde';
        let label = `⭐ Eval: ${avg.toFixed(1)}/5`;
        if (avg < 2.5) {
          nivel = 'rojo';
        } else if (avg < 4.0) {
          nivel = 'amarillo';
        }
        res[emp.id!] = { nivel, label, dias: null };
        return;
      }

      const conts = contactos.filter(c => c.empresaId === emp.id || c.empresaIds?.includes(emp.id!));
      if (!conts.length) {
        res[emp.id!] = { nivel: 'gris', label: '⬜ Sin contactos', dias: null };
        return;
      }
      const inters = interacciones.filter(i => {
        const ids = i.contactoIds?.length ? i.contactoIds : (i.contactoId ? [i.contactoId] : []);
        return ids.some(cid => conts.some(c => c.id === cid));
      });
      if (!inters.length) {
        res[emp.id!] = { nivel: 'gris', label: '⬜ Sin interacciones', dias: null };
        return;
      }
      const dates = inters.map(i => new Date(i.fecha).getTime());
      const maxDate = Math.max(...dates);
      const diffDays = Math.floor((Date.now() - maxDate) / 86400000);
      let nivel: 'verde' | 'amarillo' | 'rojo' = 'verde';
      let label = `🟢 Activo (hace ${diffDays}d)`;
      if (diffDays > 90) {
        nivel = 'rojo';
        label = `🔴 Inactivo (hace ${diffDays}d)`;
      } else if (diffDays > 30) {
        nivel = 'amarillo';
        label = `🟡 Tibio (hace ${diffDays}d)`;
      }
      res[emp.id!] = { nivel, label, dias: diffDays };
    });
    return res;
  }, [empresas, contactos, interacciones]);

  const overdueInteractions = useMemo(() => {
    return interacciones.filter(i => i.fechaLimite && i.estado === 'pendiente' && new Date(i.fechaLimite) < new Date());
  }, [interacciones]);

  const expiringDocs = useMemo(() => {
    const list: { doc: Documento; companyName: string; dias: number }[] = [];
    documentos.forEach(d => {
      if (!d.fechaCaducidad) return;
      const fCad = new Date(d.fechaCaducidad + 'T12:00:00');
      const diffDays = Math.ceil((fCad.getTime() - new Date().getTime()) / 86400000);
      if (diffDays <= 30) {
        const empName = empresas.find(e => e.id === d.empresaId)?.nombre || 'Empresa';
        list.push({ doc: d, companyName: empName, dias: diffDays });
      }
    });
    return list;
  }, [documentos, empresas]);

  const inactiveCompanies = useMemo(() => {
    return empresas
      .filter(e => (e.estado === 'homologado' || e.estado === 'validado') && scores[e.id!]?.nivel === 'rojo')
      .map(e => ({ emp: e, dias: scores[e.id!]?.dias }));
  }, [empresas, scores]);

  // Duplicate interactions detector for existing data
  const duplicateInteraccionesIds = useMemo(() => {
    const toDelete = new Set<string>();

    for (let i = 0; i < interacciones.length; i++) {
      const a = interacciones[i];
      if (!a.id || toDelete.has(a.id)) continue;

      const aAsunto = (a.asunto || '').trim().toLowerCase();
      const aFecha = (a.fecha || '').trim();
      const aEmpIds = (a.empresaIds || []).filter(Boolean);
      const aContIds = (a.contactoIds?.length ? a.contactoIds : (a.contactoId ? [a.contactoId] : [])).filter(Boolean);

      for (let j = i + 1; j < interacciones.length; j++) {
        const b = interacciones[j];
        if (!b.id || toDelete.has(b.id)) continue;

        const bAsunto = (b.asunto || '').trim().toLowerCase();
        const bFecha = (b.fecha || '').trim();

        if (aAsunto !== bAsunto || aFecha !== bFecha) continue;

        const bEmpIds = (b.empresaIds || []).filter(Boolean);
        const bContIds = (b.contactoIds?.length ? b.contactoIds : (b.contactoId ? [b.contactoId] : [])).filter(Boolean);

        const hasEmpFilter = aEmpIds.length > 0 && bEmpIds.length > 0;
        const empOverlap = hasEmpFilter && aEmpIds.some(id => bEmpIds.includes(id));

        const hasContFilter = aContIds.length > 0 && bContIds.length > 0;
        const contOverlap = hasContFilter && aContIds.some(id => bContIds.includes(id));

        if (hasEmpFilter && !empOverlap && !hasContFilter) continue;
        if (hasContFilter && !contOverlap && !hasEmpFilter) continue;
        if (hasEmpFilter && hasContFilter && !empOverlap && !contOverlap) continue;

        let isMatch = false;
        if (empOverlap || contOverlap) {
          isMatch = true;
        } else if (a.tipo === b.tipo) {
          isMatch = true;
        } else if ((a.descripcion || '').trim().toLowerCase() === (b.descripcion || '').trim().toLowerCase()) {
          isMatch = true;
        }

        if (isMatch) {
          // Compare content richness: keep the one with more information
          const aScore = (a.descripcion?.length || 0) + (a.resolucion?.length || 0) + (a.pasos?.length || 0) * 10;
          const bScore = (b.descripcion?.length || 0) + (b.resolucion?.length || 0) + (b.pasos?.length || 0) * 10;
          if (bScore > aScore) {
            toDelete.add(a.id);
            break;
          } else {
            toDelete.add(b.id);
          }
        }
      }
    }

    return Array.from(toDelete);
  }, [interacciones]);

  const handleCleanDuplicateInteracciones = async () => {
    if (duplicateInteraccionesIds.length === 0) return;
    const confirmClean = window.confirm(
      `¿Deseas eliminar las ${duplicateInteraccionesIds.length} interacciones duplicadas detectadas? Se conservará la versión con más información de cada una.`
    );
    if (!confirmClean) return;

    setIsCleaningDuplicates(true);
    let eliminadas = 0;
    try {
      for (const id of duplicateInteraccionesIds) {
        await deleteDocument('interacciones', id);
        eliminadas++;
      }
      setExportNotice({
        message: `✅ Se han eliminado ${eliminadas} interacciones duplicadas correctamente.`
      });
      setTimeout(() => setExportNotice(null), 5000);
    } catch (err: any) {
      console.error('Error al limpiar duplicados:', err);
      setExportNotice({
        message: `❌ Error al limpiar duplicados: ${err.message || 'Ocurrió un error'}`,
        isError: true
      });
      setTimeout(() => setExportNotice(null), 6000);
    } finally {
      setIsCleaningDuplicates(false);
    }
  };

  // Available tags per entity
  const availableEmpresaTags = useMemo(() => {
    const counts: Record<string, number> = {};
    empresas.forEach(e => {
      (e.tags || []).forEach(t => {
        const tr = t.trim();
        if (tr) counts[tr] = (counts[tr] || 0) + 1;
      });
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [empresas]);

  const availableContactoTags = useMemo(() => {
    const counts: Record<string, number> = {};
    contactos.forEach(c => {
      (c.tags || []).forEach(t => {
        const tr = t.trim();
        if (tr) counts[tr] = (counts[tr] || 0) + 1;
      });
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [contactos]);

  const availableInteraccionTags = useMemo(() => {
    const counts: Record<string, number> = {};
    interacciones.forEach(i => {
      (i.tags || []).forEach(t => {
        const tr = t.trim();
        if (tr) counts[tr] = (counts[tr] || 0) + 1;
      });
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [interacciones]);

  // Main Lists Filter & Sort
  const filteredEmpresas = useMemo(() => {
    let list = [...empresas];
    const queryStr = quickFilter.toLowerCase().trim();
    if (queryStr) {
      const queryDigits = queryStr.replace(/\D/g, '');
      list = list.filter(e =>
        e.nombre.toLowerCase().includes(queryStr) ||
        (e.nit && e.nit.toLowerCase().includes(queryStr)) ||
        (e.duns && (e.duns.toLowerCase().includes(queryStr) || (queryDigits.length >= 3 && e.duns.replace(/\D/g, '').includes(queryDigits)))) ||
        (e.unspscCodes || []).some(u =>
          u.code.toLowerCase().includes(queryStr) ||
          u.name.toLowerCase().includes(queryStr) ||
          (u.segment && u.segment.toLowerCase().includes(queryStr))
        )
      );
    }
    if (selectedEmpresaTags.length > 0) {
      list = list.filter(e => {
        const itemTags = (e.tags || []).map(t => t.toLowerCase());
        if (empresaTagMatchMode === 'AND') {
          return selectedEmpresaTags.every(st => itemTags.includes(st.toLowerCase()));
        } else {
          return selectedEmpresaTags.some(st => itemTags.includes(st.toLowerCase()));
        }
      });
    }
    if (selectedUnspsc) {
      list = list.filter(e => e.unspscCodes?.some(u => u.code === selectedUnspsc));
    }

    // Sort
    if (sortBy === 'nombre_asc') list.sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (sortBy === 'nombre_desc') list.sort((a, b) => b.nombre.localeCompare(a.nombre));
    if (sortBy === 'fecha_asc') list.sort((a, b) => a.fecha_creacion.localeCompare(b.fecha_creacion));
    if (sortBy === 'fecha_desc') list.sort((a, b) => b.fecha_creacion.localeCompare(a.fecha_creacion));

    return list;
  }, [empresas, quickFilter, selectedEmpresaTags, empresaTagMatchMode, selectedUnspsc, sortBy]);

  const filteredContactos = useMemo(() => {
    let list = [...contactos];
    const queryStr = quickFilter.toLowerCase().trim();
    if (queryStr) {
      list = list.filter(c =>
        (c.nombre || '').toLowerCase().includes(queryStr) ||
        (c.cargo || '').toLowerCase().includes(queryStr) ||
        (c.telefono || '').toLowerCase().includes(queryStr) ||
        (c.email || '').toLowerCase().includes(queryStr) ||
        (c.telefonosAdicionales || []).some(t => (t.valor || '').toLowerCase().includes(queryStr)) ||
        (c.emailsAdicionales || []).some(e => (e.valor || '').toLowerCase().includes(queryStr)) ||
        (c.motivoInactivo || '').toLowerCase().includes(queryStr) ||
        (c.relacionesPersonales || []).some(r =>
          (r.nombre || '').toLowerCase().includes(queryStr) ||
          (r.notas || '').toLowerCase().includes(queryStr) ||
          (r.etiquetaPersonalizada || '').toLowerCase().includes(queryStr)
        )
      );
    }
    if (selectedContactoTags.length > 0) {
      list = list.filter(c => {
        const itemTags = (c.tags || []).map(t => t.toLowerCase());
        if (contactoTagMatchMode === 'AND') {
          return selectedContactoTags.every(st => itemTags.includes(st.toLowerCase()));
        } else {
          return selectedContactoTags.some(st => itemTags.includes(st.toLowerCase()));
        }
      });
    }

    if (sortBy === 'nombre_asc') list.sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (sortBy === 'nombre_desc') list.sort((a, b) => b.nombre.localeCompare(a.nombre));
    if (sortBy === 'fecha_asc') list.sort((a, b) => a.fecha_creacion.localeCompare(b.fecha_creacion));
    if (sortBy === 'fecha_desc') list.sort((a, b) => b.fecha_creacion.localeCompare(a.fecha_creacion));

    return list;
  }, [contactos, quickFilter, selectedContactoTags, contactoTagMatchMode, sortBy]);

  const filteredInteracciones = useMemo(() => {
    let list = [...interacciones];
    const queryStr = quickFilter.toLowerCase().trim();

    if (queryStr) {
      list = list.filter(i => {
        // 1. Check in Subject or Description
        if (i.asunto.toLowerCase().includes(queryStr) || i.descripcion.toLowerCase().includes(queryStr)) {
          return true;
        }

        // 2. Check directly associated companies
        if (i.empresaIds && i.empresaIds.length > 0) {
          const directCompanyMatch = i.empresaIds.some(empId => {
            const emp = empresas.find(e => e.id === empId);
            return emp && emp.nombre.toLowerCase().includes(queryStr);
          });
          if (directCompanyMatch) return true;
        }

        // 3. Check contacts and their company names
        if (i.contactoId) {
          const cont = contactos.find(c => c.id === i.contactoId);
          if (cont) {
            if (cont.nombre.toLowerCase().includes(queryStr)) return true;
            const emp = empresas.find(e => e.id === cont.empresaId);
            if (emp && emp.nombre.toLowerCase().includes(queryStr)) return true;
          }
        }

        if (i.contactoIds && i.contactoIds.length > 0) {
          const participantMatch = i.contactoIds.some(contId => {
            const cont = contactos.find(c => c.id === contId);
            if (!cont) return false;
            if (cont.nombre.toLowerCase().includes(queryStr)) return true;
            const emp = empresas.find(e => e.id === cont.empresaId);
            return emp && emp.nombre.toLowerCase().includes(queryStr);
          });
          if (participantMatch) return true;
        }

        return false;
      });
    }

    if (selectedInteraccionTags.length > 0) {
      list = list.filter(i => {
        const itemTags = (i.tags || []).map(t => t.toLowerCase());
        if (interaccionTagMatchMode === 'AND') {
          return selectedInteraccionTags.every(st => itemTags.includes(st.toLowerCase()));
        } else {
          return selectedInteraccionTags.some(st => itemTags.includes(st.toLowerCase()));
        }
      });
    }

    if (filtroTipoInteraccion !== 'todos') {
      list = list.filter(i => i.tipo === filtroTipoInteraccion);
    }

    if (filtroEstadoInteraccion !== 'todos') {
      list = list.filter(i => i.estado === filtroEstadoInteraccion);
    }

    if (filtroEmpresaInteraccion !== 'todos') {
      list = list.filter(i => {
        // Check direct company association
        if (i.empresaIds && i.empresaIds.includes(filtroEmpresaInteraccion)) {
          return true;
        }
        // Check contact's company association
        if (i.contactoId) {
          const cont = contactos.find(c => c.id === i.contactoId);
          if (cont && cont.empresaId === filtroEmpresaInteraccion) {
            return true;
          }
        }
        if (i.contactoIds && i.contactoIds.length > 0) {
          return i.contactoIds.some(cId => {
            const cont = contactos.find(c => c.id === cId);
            return cont && cont.empresaId === filtroEmpresaInteraccion;
          });
        }
        return false;
      });
    }

    if (sortBy === 'nombre_asc') list.sort((a, b) => a.asunto.localeCompare(b.asunto));
    if (sortBy === 'nombre_desc') list.sort((a, b) => b.asunto.localeCompare(a.asunto));
    if (sortBy === 'fecha_asc') list.sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (sortBy === 'fecha_desc') list.sort((a, b) => b.fecha.localeCompare(a.fecha));

    return list;
  }, [interacciones, quickFilter, selectedInteraccionTags, interaccionTagMatchMode, sortBy, filtroTipoInteraccion, filtroEstadoInteraccion, filtroEmpresaInteraccion, empresas, contactos]);

  // Reseteo de páginas al filtrar u ordenar
  useEffect(() => { setEmpresaPage(1); }, [quickFilter, selectedEmpresaTags, selectedUnspsc, sortBy]);
  useEffect(() => { setContactoPage(1); }, [quickFilter, selectedContactoTags, sortBy]);
  useEffect(() => { setInteraccionPage(1); }, [quickFilter, selectedInteraccionTags, filtroTipoInteraccion, filtroEstadoInteraccion, filtroEmpresaInteraccion, sortBy]);

  // Slices paginados para optimizar rendimiento de memoria y DOM
  const paginatedEmpresas = useMemo(() => {
    const start = (empresaPage - 1) * empresaItemsPerPage;
    return filteredEmpresas.slice(start, start + empresaItemsPerPage);
  }, [filteredEmpresas, empresaPage, empresaItemsPerPage]);

  const paginatedContactos = useMemo(() => {
    const start = (contactoPage - 1) * contactoItemsPerPage;
    return filteredContactos.slice(start, start + contactoItemsPerPage);
  }, [filteredContactos, contactoPage, contactoItemsPerPage]);

  const paginatedInteracciones = useMemo(() => {
    const start = (interaccionPage - 1) * interaccionItemsPerPage;
    return filteredInteracciones.slice(start, start + interaccionItemsPerPage);
  }, [filteredInteracciones, interaccionPage, interaccionItemsPerPage]);

  // Global search multi-faceted
  const searchResults = useMemo(() => {
    if (!globalSearch.trim()) return null;
    const term = globalSearch.toLowerCase().trim();
    const termDigits = term.replace(/\D/g, '');

    const matchedEmpresas = empresas.filter(e =>
      e.nombre.toLowerCase().includes(term) ||
      (e.nit && e.nit.toLowerCase().includes(term)) ||
      (e.duns && (e.duns.toLowerCase().includes(term) || (termDigits.length >= 3 && e.duns.replace(/\D/g, '').includes(termDigits)))) ||
      e.tags?.some(t => t.toLowerCase().includes(term)) ||
      (e.unspscCodes || []).some(u =>
        u.code.toLowerCase().includes(term) ||
        u.name.toLowerCase().includes(term) ||
        (u.segment && u.segment.toLowerCase().includes(term))
      )
    );
    const matchedEmpresaIds = new Set(matchedEmpresas.map(e => e.id));

    const matchedContactos = contactos.filter(c => {
      const directMatch = (c.nombre || '').toLowerCase().includes(term) ||
        (c.cargo && c.cargo.toLowerCase().includes(term)) ||
        (c.motivoInactivo && c.motivoInactivo.toLowerCase().includes(term)) ||
        (c.email && c.email.toLowerCase().includes(term)) ||
        (c.emailsAdicionales || []).some(e => (e.valor || '').toLowerCase().includes(term)) ||
        (c.telefono && c.telefono.toLowerCase().includes(term)) ||
        (c.telefonosAdicionales || []).some(t => (t.valor || '').toLowerCase().includes(term)) ||
        (c.relacionesPersonales || []).some(r =>
          (r.nombre || '').toLowerCase().includes(term) ||
          (r.notas || '').toLowerCase().includes(term) ||
          (r.etiquetaPersonalizada || '').toLowerCase().includes(term)
        );
      if (directMatch) return true;

      // Indirect match: contact belongs to a matched company
      const belongsToMatchedCompany = (c.empresaId && matchedEmpresaIds.has(c.empresaId)) ||
        c.empresaIds?.some(id => matchedEmpresaIds.has(id));
      return !!belongsToMatchedCompany;
    });
    const matchedContactIds = new Set(matchedContactos.map(c => c.id));

    const matchedInteracciones = interacciones.filter(i => {
      const directMatch = i.asunto.toLowerCase().includes(term) ||
        (i.descripcion && i.descripcion.toLowerCase().includes(term));
      if (directMatch) return true;

      // Indirect match: interaction associated with matched company
      const associatedWithMatchedCompany = i.empresaIds?.some(id => matchedEmpresaIds.has(id));
      if (associatedWithMatchedCompany) return true;

      // Indirect match: interaction associated with matched contact
      const associatedWithMatchedContact = (i.contactoId && matchedContactIds.has(i.contactoId)) ||
        i.contactoIds?.some(id => matchedContactIds.has(id));
      return !!associatedWithMatchedContact;
    });

    return {
      empresas: matchedEmpresas,
      contactos: matchedContactos,
      interacciones: matchedInteracciones
    };
  }, [globalSearch, empresas, contactos, interacciones]);

  // Company Creation Handler with Full Modal
  const handleOpenCreateEmpresa = (skipGuard = false) => {
    requestGuardedAction(() => {
      setIsCreatingEmpresa(true);
      setSelectedEmpId(null);
      setCreatingEmpresaInitial({
        id: '',
        nombre: '',
        tipo: 'fabricante',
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
        grupo: '',
        notas: '',
        tags: [],
        esTambien: [],
        unspscCodes: [],
        fecha_creacion: new Date().toISOString(),
      });
    }, { skipGuard });
  };

  const handleCreateEmpresa = async (empresaData: Omit<Empresa, 'id'>) => {
    const dup = findDuplicateEmpresa(empresaData, empresas);
    if (dup) {
      throw new Error(`Ya existe un proveedor registrado con estos datos: "${dup.empresa.nombre}" (${dup.reason}).`);
    }
    const newId = await saveDocument('empresas', empresaData);
    setIsCreatingEmpresa(false);
    setCreatingEmpresaInitial(null);
    if (!isSavingBeforeExitRef.current && newId) {
      handleOpenEmpresa(newId, { skipGuard: true });
    }
    return newId;
  };

  // Contact Creation Handler with Full Modal
  const handleOpenCreateContacto = (empresaId?: string, skipGuard = false) => {
    requestGuardedAction(() => {
      if (selectedEmpId) {
        setModalHistory(prev => [...prev, { type: 'empresa', id: selectedEmpId }]);
      }
      setIsCreatingContacto(true);
      setSelectedContactoId(null);
      setSelectedEmpId(null);
      setCreatingContactoInitial({
        id: '',
        nombre: '',
        empresaId: empresaId || selectedEmpId || '',
        cargo: '',
        reportaA: null,
        telefono: '',
        email: '',
        linkedin: '',
        foto: '',
        notas: '',
        estado: 'activo',
        motivoInactivo: '',
        empresaConocido: [],
        empresasAnteriores: [],
        intereses: [],
        empresaIds: [],
        fecha_creacion: new Date().toISOString(),
      });
    }, { skipGuard });
  };

  const handleCreateContacto = async (contactData: Omit<Contacto, 'id'>) => {
    const newId = await saveDocument('contactos', contactData);
    setIsCreatingContacto(false);
    setCreatingContactoInitial(null);
    if (!isSavingBeforeExitRef.current) {
      if (modalHistory.length > 0) {
        popModalHistory();
      } else if (newId) {
        handleOpenContacto(newId, { skipGuard: true });
      }
    }
    return newId;
  };

  // Create Interaction — open full modal in creation mode
  const handleOpenCreateInteraccion = (skipGuard = false) => {
    requestGuardedAction(() => {
      if (selectedContId) {
        setModalHistory(prev => [...prev, { type: 'contacto', id: selectedContId }]);
      } else if (selectedEmpId) {
        setModalHistory(prev => [...prev, { type: 'empresa', id: selectedEmpId }]);
      }
      setIsCreatingInteraccion(true);
      setCreatingInteraccionInitial(null);
      setSelectedInterId(null);
      setSelectedContactoId(null);
      setSelectedEmpId(null);
    }, { skipGuard });
  };

  const handleCreateInteraccion = async (interData: Omit<Interaccion, 'id'>) => {
    const newId = await saveDocument('interacciones', interData);
    setIsCreatingInteraccion(false);
    setCreatingInteraccionInitial(null);
    if (!isSavingBeforeExitRef.current) {
      if (modalHistory.length > 0) {
        popModalHistory();
      } else if (newId) {
        handleOpenInteraccion(newId as string, { skipGuard: true });
      }
    }
    return newId as string | undefined;
  };

  const handleQuickAddEmpresa = async (nombre: string, tipo: EmpresaTipo, extraTags?: string[]) => {
    const dup = findDuplicateEmpresa({ nombre }, empresas);
    if (dup?.empresa?.id) {
      return dup.empresa.id;
    }
    const cleanTags = Array.isArray(extraTags)
      ? Array.from(new Set(extraTags.map(t => t.trim()).filter(Boolean)))
      : [];
    const newId = await saveDocument('empresas', {
      nombre: nombre.trim(),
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
      tags: cleanTags,
      esTambien: [],
    });
    return newId;
  };

  const handleMergeEmpresas = async (primaryId: string, duplicateIds: string[]) => {
    const primary = empresas.find((e) => e.id === primaryId);
    if (!primary || duplicateIds.length === 0) return;
    const dupSet = new Set(duplicateIds);
    const dupEmpresas = empresas.filter((e) => e.id && dupSet.has(e.id));
    if (dupEmpresas.length === 0) return;

    setSyncing(true);
    try {
      // 1. Enrich primary supplier with missing fields & merged arrays
      const pick = (current: string | undefined, getter: (e: Empresa) => string | undefined) => {
        if (current && current.trim()) return current;
        for (const d of dupEmpresas) {
          const v = getter(d);
          if (v && v.trim()) return v;
        }
        return current || '';
      };

      const mergedTags = Array.from(
        new Set([...(primary.tags || []), ...dupEmpresas.flatMap((d) => d.tags || [])])
      );
      const mergedEsTambien = Array.from(
        new Set([...(primary.esTambien || []), ...dupEmpresas.flatMap((d) => d.esTambien || [])])
      ).filter((t) => t !== primary.tipo);
      const mergedUnspsc = [...(primary.unspscCodes || [])];
      const seenUnspsc = new Set(mergedUnspsc.map((u) => u.code));
      for (const d of dupEmpresas) {
        for (const u of d.unspscCodes || []) {
          if (!seenUnspsc.has(u.code)) {
            seenUnspsc.add(u.code);
            mergedUnspsc.push(u);
          }
        }
      }
      const mergedSedes = [...(primary.direccionesSecundarias || [])];
      const seenSedes = new Set(mergedSedes.map((s) => `${s.nombre}::${s.direccion}`.toLowerCase()));
      for (const d of dupEmpresas) {
        for (const s of d.direccionesSecundarias || []) {
          const key = `${s.nombre}::${s.direccion}`.toLowerCase();
          if (!seenSedes.has(key)) {
            seenSedes.add(key);
            mergedSedes.push(s);
          }
        }
      }
      const mergedNotas = [
        primary.notas,
        ...dupEmpresas.map((d) => (d.notas ? `[Fusionado de ${d.nombre}]: ${d.notas}` : '')),
      ]
        .filter((x) => x && x.trim())
        .join('\n\n');

      const latSource = primary._lat && primary._lon ? primary : dupEmpresas.find((d) => d._lat && d._lon);

      await saveDocument(
        'empresas',
        {
          ...primary,
          nit: pick(primary.nit, (d) => d.nit),
          duns: pick(primary.duns, (d) => d.duns),
          direccion: pick(primary.direccion, (d) => d.direccion),
          cp: pick(primary.cp, (d) => d.cp),
          ciudad: pick(primary.ciudad, (d) => d.ciudad),
          provincia: pick(primary.provincia, (d) => d.provincia),
          pais: pick(primary.pais, (d) => d.pais),
          telefono: pick(primary.telefono, (d) => d.telefono),
          email: pick(primary.email, (d) => d.email),
          web: pick(primary.web, (d) => d.web),
          grupo: pick(primary.grupo, (d) => d.grupo),
          formaJuridica: pick(primary.formaJuridica, (d) => d.formaJuridica),
          cnae: pick(primary.cnae, (d) => d.cnae),
          iban: pick(primary.iban, (d) => d.iban),
          plazoPago: pick(primary.plazoPago, (d) => d.plazoPago),
          tags: mergedTags,
          esTambien: mergedEsTambien,
          unspscCodes: mergedUnspsc,
          direccionesSecundarias: mergedSedes,
          notas: mergedNotas,
          ...(latSource?._lat && latSource?._lon
            ? {
                _lat: latSource._lat,
                _lon: latSource._lon,
                _manual: latSource._manual,
                _geoAddr: latSource._geoAddr,
              }
            : {}),
        },
        primaryId,
        true
      );

      // 2. Reassign contacts (current, secondary, previous, destination)
      for (const c of contactos) {
        if (!c.id) continue;
        let changed = false;
        let nextEmpresaId = c.empresaId;
        if (c.empresaId && dupSet.has(c.empresaId)) {
          nextEmpresaId = primaryId;
          changed = true;
        }
        const nextEmpresaIds = (c.empresaIds || []).map((id) => {
          if (dupSet.has(id)) {
            changed = true;
            return primaryId;
          }
          return id;
        });
        const nextPrevIds = (c.empresasAnterioresIds || []).map((id) => {
          if (dupSet.has(id)) {
            changed = true;
            return primaryId;
          }
          return id;
        });
        let nextDestinoId = c.empresaDestinoId;
        if (c.empresaDestinoId && dupSet.has(c.empresaDestinoId)) {
          nextDestinoId = primaryId;
          changed = true;
        }
        if (changed) {
          await saveDocument(
            'contactos',
            {
              ...c,
              empresaId: nextEmpresaId,
              empresaIds: Array.from(new Set(nextEmpresaIds)).filter((id) => id !== nextEmpresaId),
              empresasAnterioresIds: Array.from(new Set(nextPrevIds)),
              ...(nextDestinoId ? { empresaDestinoId: nextDestinoId } : {}),
            },
            c.id,
            true
          );
        }
      }

      // 3. Reassign documents
      for (const d of documentos) {
        if (d.id && d.empresaId && dupSet.has(d.empresaId)) {
          await saveDocument('documentos', { ...d, empresaId: primaryId }, d.id, true);
        }
      }

      // 4. Reassign B2B relations (avoid self-relations and duplicates)
      for (const r of relaciones) {
        if (!r.id) continue;
        const fabChanged = dupSet.has(r.fabricanteId);
        const distChanged = dupSet.has(r.distribuidorId);
        if (!fabChanged && !distChanged) continue;
        const nextFab = fabChanged ? primaryId : r.fabricanteId;
        const nextDist = distChanged ? primaryId : r.distribuidorId;
        if (nextFab === nextDist) {
          await deleteDoc(doc(db, getUserCollectionPath('relaciones'), r.id));
        } else {
          await saveDocument('relaciones', { ...r, fabricanteId: nextFab, distribuidorId: nextDist }, r.id, true);
        }
      }

      // 5. Delete duplicate supplier documents
      for (const dupId of duplicateIds) {
        await deleteDoc(doc(db, getUserCollectionPath('empresas'), dupId));
      }

      setExportNotice({
        message: `✅ Proveedores fusionados en "${primary.nombre}" (${duplicateIds.length} duplicado(s) eliminado(s)).`,
      });
      setTimeout(() => setExportNotice(null), 5000);
    } finally {
      setSyncing(false);
    }
  };

  // Export & Import Helpers
  const handleExportAgendaVCards = () => {
    try {
      if (filteredContactos.length === 0) {
        setExportNotice({
          message: '⚠️ No hay contactos para exportar con los filtros actuales.',
          isError: true,
        });
        setTimeout(() => setExportNotice(null), 4000);
        return;
      }
      exportBulkVCards(filteredContactos, empresas);
      setExportNotice({
        message: `✅ Archivo vCard generado: ${filteredContactos.length} contactos listos para añadir a la agenda.`,
      });
      setTimeout(() => setExportNotice(null), 5000);
    } catch (err: any) {
      console.error('Error al exportar contactos a la agenda:', err);
      setExportNotice({
        message: `❌ Error al exportar agenda: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 5000);
    }
  };

  const handleImportAgendaContacts = async ({ toCreate, toUpdate }: ImportAgendaResult) => {
    setSyncing(true);
    let createdCount = 0;
    let updatedCount = 0;
    try {
      for (const cont of toCreate) {
        await saveDocument('contactos', cont, undefined, true);
        createdCount++;
      }
      for (const cont of toUpdate) {
        if (cont.id) {
          const { id, ...rest } = cont;
          await saveDocument('contactos', rest, id, true);
          updatedCount++;
        }
      }
      const parts: string[] = [];
      if (createdCount > 0) parts.push(`${createdCount} añadido${createdCount !== 1 ? 's' : ''}`);
      if (updatedCount > 0) parts.push(`${updatedCount} actualizado${updatedCount !== 1 ? 's' : ''}`);
      setExportNotice({
        message: `✅ ¡Importación completada! ${parts.join(' y ')}.`,
      });
      setTimeout(() => setExportNotice(null), 6000);
    } catch (err: any) {
      console.error('Error al guardar contactos importados:', err);
      setExportNotice({
        message: `❌ Error al importar contactos: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 6000);
    } finally {
      setSyncing(false);
    }
  };

  const handleExportExcel = () => {
    try {
      const res = exportToExcel(empresas, contactos, interacciones, relaciones, documentos);
      setExportNotice({
        message: `✅ Archivo descargado: ${res.counts.empresas} proveedores, ${res.counts.contactos} contactos, ${res.counts.interacciones} interacciones${res.counts.documentos ? `, ${res.counts.documentos} documentos` : ''} y ${res.counts.relaciones} relaciones.`
      });
      setTimeout(() => setExportNotice(null), 5000);
    } catch (err: any) {
      console.error('Error al exportar a Excel:', err);
      setExportNotice({
        message: `❌ Error al exportar: ${err.message || 'No se pudo generar el archivo Excel'}`,
        isError: true
      });
      setTimeout(() => setExportNotice(null), 6000);
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // Reset input to allow selecting the same file again
    if (!file) return;

    setIsImporting(true);
    setImportProgress({ current: 0, total: 100, message: 'Analizando archivo Excel...' });

    try {
      const parsed = await parseExcelFile(file);
      const docsCount = parsed.documentos?.length || 0;
      const totalToProcess = parsed.empresas.length + parsed.contactos.length + parsed.interacciones.length + parsed.relaciones.length + docsCount;

      if (totalToProcess === 0) {
        setImportResultModal({
          isOpen: true,
          title: 'Sin datos reconocibles',
          message: 'El archivo Excel no contiene filas con datos o las hojas de cálculo no pudieron ser interpretadas.',
          details: [
            `Hojas encontradas en el archivo: ${parsed.sheetNamesFound.join(', ') || 'Ninguna'}`,
            'Asegúrese de incluir al menos una columna con el nombre de la empresa o proveedor.',
            'Puede descargar la plantilla de importación con el formato estándar.'
          ],
          isSuccess: false
        });
        setIsImporting(false);
        setImportProgress(null);
        return;
      }

      let empresasCreadas = 0;
      let empresasActualizadas = 0;
      let contactosCreados = 0;
      let contactosActualizados = 0;
      let interaccionesCreadas = 0;
      let interaccionesActualizadas = 0;
      let relacionesCreadas = 0;
      let documentosCreados = 0;
      let dependenciasVinculadas = 0;

      // Fast lookup map for matching companies to IDs
      const nameToIdMap = new Map<string, string>();
      empresas.forEach(emp => {
        if (emp.nombre && emp.id) {
          nameToIdMap.set(emp.nombre.trim().toLowerCase(), emp.id);
        }
      });

      // 1. Process Empresas
      let step = 0;
      for (const empRow of parsed.empresas) {
        step++;
        setImportProgress({
          current: step,
          total: totalToProcess,
          message: `Importando proveedor (${step}/${parsed.empresas.length}): ${empRow.nombre}`
        });

        const cleanId = (empRow.id || '').trim();
        const cleanNombre = empRow.nombre.trim();
        const cleanNit = (empRow.nit || '').trim();
        const cleanDunsDigits = (empRow.duns || '').replace(/\D/g, '');

        // Check for duplicate: prioritize matching by unique ID, then fallback to NIT, D-U-N-S or Name
        let existing = cleanId ? empresas.find(e => e.id === cleanId) : undefined;
        if (!existing) {
          existing = empresas.find(e => {
            if (cleanNit && cleanNit.length >= 3 && e.nit && e.nit.trim().toLowerCase() === cleanNit.toLowerCase()) {
              return true;
            }
            if (cleanDunsDigits.length === 9 && e.duns && e.duns.replace(/\D/g, '') === cleanDunsDigits) {
              return true;
            }
            return e.nombre.trim().toLowerCase() === cleanNombre.toLowerCase();
          });
        }

        if (existing && existing.id) {
          // Merge non-empty data without overwriting good values with blanks
          const updatedData: Partial<Empresa> = {
            tipo: empRow.tipo || existing.tipo,
            estado: empRow.estado || existing.estado,
            nit: cleanNit || existing.nit || '',
            direccion: empRow.direccion || existing.direccion || '',
            cp: empRow.cp || existing.cp || '',
            ciudad: empRow.ciudad || existing.ciudad || '',
            provincia: empRow.provincia || existing.provincia || '',
            pais: empRow.pais || existing.pais || 'España',
            telefono: empRow.telefono || existing.telefono || '',
            email: empRow.email || existing.email || '',
            web: empRow.web || existing.web || '',
            grupo: empRow.grupo || existing.grupo || '',
            ...(empRow.facturacion || existing.facturacion ? { facturacion: empRow.facturacion || existing.facturacion } : {}),
            ...(empRow.empleados || existing.empleados ? { empleados: empRow.empleados || existing.empleados } : {}),
            ...(empRow.anoFundacion || existing.anoFundacion ? { anoFundacion: empRow.anoFundacion || existing.anoFundacion } : {}),
            ...(empRow.formaJuridica || existing.formaJuridica ? { formaJuridica: empRow.formaJuridica || existing.formaJuridica } : {}),
            ...(empRow.cnae || existing.cnae ? { cnae: empRow.cnae || existing.cnae } : {}),
            ...(empRow.capitalSocial || existing.capitalSocial ? { capitalSocial: empRow.capitalSocial || existing.capitalSocial } : {}),
            ...(empRow.plazoPago || existing.plazoPago ? { plazoPago: empRow.plazoPago || existing.plazoPago } : {}),
            ...(empRow.metodoPago || existing.metodoPago ? { metodoPago: empRow.metodoPago || existing.metodoPago } : {}),
            ...(empRow.iban || existing.iban ? { iban: empRow.iban || existing.iban } : {}),
            notas: (() => {
              const ex = deduplicateRepeatedTextBlock(existing.notas);
              const inc = deduplicateRepeatedTextBlock(empRow.notas);
              if (!inc) return ex;
              if (!ex || ex === inc || inc.includes(ex)) return inc;
              if (ex.includes(inc)) return ex;
              return `${ex}\n${inc}`;
            })(),
            ...(empRow.notasHistorial?.length
              ? {
                  notasHistorial: (() => {
                    const merged = [...(existing.notasHistorial || [])];
                    const seen = new Set(merged.map((n) => `${n.fecha}|${(n.texto || '').trim()}`));
                    for (const n of empRow.notasHistorial!) {
                      const k = `${n.fecha}|${(n.texto || '').trim()}`;
                      if (!seen.has(k)) {
                        seen.add(k);
                        merged.push(n);
                      }
                    }
                    return merged;
                  })(),
                }
              : {}),
            tags: [...new Set([...(existing.tags || []), ...(empRow.tags || [])])],
            esTambien: [...new Set([...(existing.esTambien || []), ...(empRow.esTambien || [])])],
            unspscCodes: empRow.unspscCodes?.length ? empRow.unspscCodes : existing.unspscCodes,
            ...(empRow.evaluacion || existing.evaluacion ? { evaluacion: empRow.evaluacion || existing.evaluacion } : {}),
            ...(empRow.otrasDirecciones?.length ? { otrasDirecciones: empRow.otrasDirecciones } : {}),
            ...(empRow.viesValido !== undefined ? { viesValido: empRow.viesValido, viesFechaConsulta: empRow.viesFechaConsulta, viesNombreOficial: empRow.viesNombreOficial, viesDireccionOficial: empRow.viesDireccionOficial } : {}),
            ...(empRow.duns ? { duns: empRow.duns } : {}),
            ...(empRow._lat !== undefined && empRow._lon !== undefined
              ? { _lat: empRow._lat, _lon: empRow._lon, _manual: true, _geoAddr: empRow.direccion || empRow.ciudad || existing._geoAddr }
              : existing._lat !== undefined && existing._lon !== undefined
                ? { _lat: existing._lat, _lon: existing._lon, _geoAddr: existing._geoAddr }
                : {}),
          };

          await saveDocument('empresas', updatedData, existing.id, true);
          nameToIdMap.set(cleanNombre.toLowerCase(), existing.id);
          if (cleanId) nameToIdMap.set(cleanId.toLowerCase(), existing.id);
          empresasActualizadas++;
        } else {
          // Create new record
          const newEmpresaData: Omit<Empresa, 'id'> = {
            nombre: cleanNombre,
            tipo: empRow.tipo || 'fabricante',
            estado: empRow.estado || 'prospecto',
            nit: cleanNit,
            direccion: empRow.direccion || '',
            cp: empRow.cp || '',
            ciudad: empRow.ciudad || '',
            provincia: empRow.provincia || '',
            pais: empRow.pais || 'España',
            ...(empRow._lat !== undefined && empRow._lon !== undefined
              ? { _lat: empRow._lat, _lon: empRow._lon, _manual: true, _geoAddr: empRow.direccion || empRow.ciudad }
              : {}),
            telefono: empRow.telefono || '',
            email: empRow.email || '',
            web: empRow.web || '',
            grupo: empRow.grupo || '',
            ...(empRow.facturacion ? { facturacion: empRow.facturacion } : {}),
            ...(empRow.empleados ? { empleados: empRow.empleados } : {}),
            ...(empRow.anoFundacion ? { anoFundacion: empRow.anoFundacion } : {}),
            ...(empRow.formaJuridica ? { formaJuridica: empRow.formaJuridica } : {}),
            ...(empRow.cnae ? { cnae: empRow.cnae } : {}),
            ...(empRow.capitalSocial ? { capitalSocial: empRow.capitalSocial } : {}),
            ...(empRow.plazoPago ? { plazoPago: empRow.plazoPago } : {}),
            ...(empRow.metodoPago ? { metodoPago: empRow.metodoPago } : {}),
            ...(empRow.iban ? { iban: empRow.iban } : {}),
            notas: empRow.notas || '',
            ...(empRow.notasHistorial?.length ? { notasHistorial: empRow.notasHistorial } : {}),
            tags: empRow.tags || [],
            esTambien: empRow.esTambien || [],
            unspscCodes: empRow.unspscCodes || [],
            ...(empRow.evaluacion ? { evaluacion: empRow.evaluacion } : {}),
            ...(empRow.otrasDirecciones?.length ? { otrasDirecciones: empRow.otrasDirecciones } : {}),
            ...(empRow.viesValido !== undefined ? { viesValido: empRow.viesValido, viesFechaConsulta: empRow.viesFechaConsulta, viesNombreOficial: empRow.viesNombreOficial, viesDireccionOficial: empRow.viesDireccionOficial } : {}),
            ...(empRow.duns ? { duns: empRow.duns } : {}),
            fecha_creacion: empRow.fecha_creacion || new Date().toISOString(),
          };

          const newId = await saveDocument('empresas', newEmpresaData, undefined, true);
          if (newId) {
            nameToIdMap.set(cleanNombre.toLowerCase(), newId);
            if (cleanId) nameToIdMap.set(cleanId.toLowerCase(), newId);
            empresasCreadas++;
          }
        }
      }

      // 2. Process Contactos
      const contactNameToIdMap = new Map<string, string>();
      const contactNameAndEmpToIdMap = new Map<string, string>();

      contactos.forEach(c => {
        if (c.nombre && c.id) {
          const lowerName = c.nombre.trim().toLowerCase();
          contactNameToIdMap.set(lowerName, c.id);
          if (c.empresaId) {
            contactNameAndEmpToIdMap.set(`${lowerName}:::${c.empresaId}`, c.id);
          }
        }
      });

      for (const contRow of parsed.contactos) {
        step++;
        setImportProgress({
          current: step,
          total: totalToProcess,
          message: `Importando contacto: ${contRow.nombre}`
        });

        const cleanContId = (contRow.id || '').trim();
        const cleanContNombre = contRow.nombre.trim();
        let targetEmpresaId = (contRow.empresaId || '').trim();
        if (targetEmpresaId && !empresas.some(e => e.id === targetEmpresaId)) {
          targetEmpresaId = nameToIdMap.get(targetEmpresaId.toLowerCase()) || targetEmpresaId;
        }
        if (!targetEmpresaId && contRow.empresaNombre) {
          targetEmpresaId = nameToIdMap.get(contRow.empresaNombre.trim().toLowerCase()) || '';
          if (!targetEmpresaId) {
            const foundEmp = empresas.find(e => e.nombre.trim().toLowerCase() === contRow.empresaNombre!.trim().toLowerCase());
            if (foundEmp?.id) targetEmpresaId = foundEmp.id;
          }
        }

        // Additional companies linked
        const extraEmpIds = (contRow.empresaIds || [])
          .map(id => nameToIdMap.get(id.toLowerCase()) || id)
          .filter(Boolean);

        // Check for duplicate: prioritize matching by ID first, then fallback to Email or Name+Empresa
        let existingContact = cleanContId ? contactos.find(c => c.id === cleanContId) : undefined;
        if (!existingContact) {
          existingContact = contactos.find(c => {
            if (contRow.email && contRow.email.trim() && c.email && c.email.trim().toLowerCase() === contRow.email.trim().toLowerCase()) {
              return true;
            }
            return c.nombre.trim().toLowerCase() === cleanContNombre.toLowerCase() && (targetEmpresaId ? c.empresaId === targetEmpresaId : true);
          });
        }

        if (existingContact && existingContact.id) {
          const updatedContact: Partial<Contacto> = {
            cargo: contRow.cargo || existingContact.cargo || '',
            telefono: contRow.telefono || existingContact.telefono || '',
            ...(contRow.telefonosAdicionales?.length
              ? {
                telefonosAdicionales: (() => {
                  const merged = [...(existingContact.telefonosAdicionales || [])];
                  const seen = new Set(
                    [existingContact.telefono, ...merged.map((t) => t.valor)]
                      .filter(Boolean)
                      .map((v) => v!.replace(/\D/g, '') || v!.trim().toLowerCase())
                  );
                  for (const t of contRow.telefonosAdicionales!) {
                    const key = t.valor.replace(/\D/g, '') || t.valor.trim().toLowerCase();
                    if (key && !seen.has(key)) {
                      seen.add(key);
                      merged.push(t);
                    }
                  }
                  return merged;
                })(),
              }
              : {}),
            email: contRow.email || existingContact.email || '',
            ...(contRow.emailsAdicionales?.length
              ? {
                emailsAdicionales: (() => {
                  const merged = [...(existingContact.emailsAdicionales || [])];
                  const seen = new Set(
                    [existingContact.email, ...merged.map((e) => e.valor)]
                      .filter(Boolean)
                      .map((v) => v!.trim().toLowerCase())
                  );
                  for (const e of contRow.emailsAdicionales!) {
                    const key = e.valor.trim().toLowerCase();
                    if (key && !seen.has(key)) {
                      seen.add(key);
                      merged.push(e);
                    }
                  }
                  return merged;
                })(),
              }
              : {}),
            linkedin: contRow.linkedin || existingContact.linkedin || '',
            ...(contRow.cumpleanos ? { cumpleanos: contRow.cumpleanos } : {}),
            notas: (() => {
              const ex = deduplicateRepeatedTextBlock(existingContact.notas);
              const inc = deduplicateRepeatedTextBlock(contRow.notas);
              if (!inc) return ex;
              if (!ex || ex === inc || inc.includes(ex)) return inc;
              if (ex.includes(inc)) return ex;
              return `${ex}\n${inc}`;
            })(),
            ...(contRow.notasHistorial?.length
              ? {
                  notasHistorial: (() => {
                    const merged = [...(existingContact.notasHistorial || [])];
                    const seen = new Set(merged.map((n) => `${n.fecha}|${(n.texto || '').trim()}`));
                    for (const n of contRow.notasHistorial!) {
                      const k = `${n.fecha}|${(n.texto || '').trim()}`;
                      if (!seen.has(k)) {
                        seen.add(k);
                        merged.push(n);
                      }
                    }
                    return merged;
                  })(),
                }
              : {}),
            empresaId: targetEmpresaId || existingContact.empresaId,
            ...(extraEmpIds.length > 0 ? { empresaIds: [...new Set([...(existingContact.empresaIds || []), ...extraEmpIds])] } : {}),
            intereses: [...new Set([...(existingContact.intereses || []), ...(contRow.intereses || [])])],
            ...(contRow.relacionesPersonales?.length
              ? {
                relacionesPersonales: (() => {
                  const merged = [...(existingContact.relacionesPersonales || [])];
                  const seen = new Set(
                    merged.map((r) => `${r.tipo}|${(r.nombre || '').trim().toLowerCase()}`)
                  );
                  for (const rel of contRow.relacionesPersonales!) {
                    const key = `${rel.tipo}|${(rel.nombre || '').trim().toLowerCase()}`;
                    if (!seen.has(key)) {
                      seen.add(key);
                      merged.push(rel);
                    }
                  }
                  return merged;
                })(),
              }
              : {}),
            empresasAnteriores: [...new Set([...(existingContact.empresasAnteriores || []), ...(contRow.empresasAnteriores || [])])],
            empresaConocido: [...new Set([...(existingContact.empresaConocido || []), ...(contRow.dondeSeConocio || [])])],
            tags: [...new Set([...(existingContact.tags || []), ...(contRow.tags || [])])],
          };
          await saveDocument('contactos', updatedContact, existingContact.id, true);
          contactNameToIdMap.set(cleanContNombre.toLowerCase(), existingContact.id);
          if (cleanContId) contactNameToIdMap.set(cleanContId.toLowerCase(), existingContact.id);
          const empIdToUse = targetEmpresaId || existingContact.empresaId;
          if (empIdToUse) {
            contactNameAndEmpToIdMap.set(`${cleanContNombre.toLowerCase()}:::${empIdToUse}`, existingContact.id);
          }
          contactosActualizados++;
        } else {
          const newContact: Omit<Contacto, 'id'> = {
            nombre: cleanContNombre,
            empresaId: targetEmpresaId,
            ...(extraEmpIds.length > 0 ? { empresaIds: extraEmpIds } : {}),
            cargo: contRow.cargo || '',
            reportaA: null, // Se vincula en la pasada 2.1 cuando todos los contactos ya tienen ID
            telefono: contRow.telefono || '',
            ...(contRow.telefonosAdicionales?.length ? { telefonosAdicionales: contRow.telefonosAdicionales } : {}),
            email: contRow.email || '',
            ...(contRow.emailsAdicionales?.length ? { emailsAdicionales: contRow.emailsAdicionales } : {}),
            linkedin: contRow.linkedin || '',
            ...(contRow.cumpleanos ? { cumpleanos: contRow.cumpleanos } : {}),
            estado: contRow.estado || 'activo',
            motivoInactivo: contRow.motivoInactivo || '',
            intereses: contRow.intereses || [],
            ...(contRow.relacionesPersonales?.length ? { relacionesPersonales: contRow.relacionesPersonales } : {}),
            empresasAnteriores: contRow.empresasAnteriores || [],
            empresaConocido: contRow.dondeSeConocio || [],
            tags: contRow.tags || [],
            notas: contRow.notas || '',
            ...(contRow.notasHistorial?.length ? { notasHistorial: contRow.notasHistorial } : {}),
            fecha_creacion: new Date().toISOString(),
          };
          const newContId = await saveDocument('contactos', newContact, undefined, true);
          if (newContId) {
            contactNameToIdMap.set(cleanContNombre.toLowerCase(), newContId);
            if (cleanContId) contactNameToIdMap.set(cleanContId.toLowerCase(), newContId);
            if (targetEmpresaId) {
              contactNameAndEmpToIdMap.set(`${cleanContNombre.toLowerCase()}:::${targetEmpresaId}`, newContId);
            }
            contactosCreados++;
          }
        }
      }

      // 2.1 Vincular Dependencias Jerárquicas (reportaA / Organigrama)
      for (const contRow of parsed.contactos) {
        if (!contRow.reportaA && !contRow.reportaAId) continue;

        const cleanContId = (contRow.id || '').trim();
        const cleanContNombre = contRow.nombre.trim();
        let targetEmpresaId = (contRow.empresaId || '').trim();
        if (!targetEmpresaId && contRow.empresaNombre) {
          targetEmpresaId = nameToIdMap.get(contRow.empresaNombre.trim().toLowerCase()) || '';
          if (!targetEmpresaId) {
            const foundEmp = empresas.find(e => e.nombre.trim().toLowerCase() === contRow.empresaNombre!.trim().toLowerCase());
            if (foundEmp?.id) targetEmpresaId = foundEmp.id;
          }
        }

        const contactId = (cleanContId ? contactNameToIdMap.get(cleanContId.toLowerCase()) : undefined) ||
          (targetEmpresaId ? contactNameAndEmpToIdMap.get(`${cleanContNombre.toLowerCase()}:::${targetEmpresaId}`) : undefined) ||
          contactNameToIdMap.get(cleanContNombre.toLowerCase());

        if (!contactId) continue;

        let supervisorId = (contRow.reportaAId || '').trim();
        if (supervisorId && !contactos.some(c => c.id === supervisorId)) {
          supervisorId = contactNameToIdMap.get(supervisorId.toLowerCase()) || supervisorId;
        }
        if (!supervisorId && contRow.reportaA) {
          const cleanSupervisorNombre = contRow.reportaA.trim().toLowerCase();
          supervisorId = (targetEmpresaId ? contactNameAndEmpToIdMap.get(`${cleanSupervisorNombre}:::${targetEmpresaId}`) : undefined) ||
            contactNameToIdMap.get(cleanSupervisorNombre) || '';
        }

        if (supervisorId && supervisorId !== contactId) {
          await saveDocument('contactos', { reportaA: supervisorId }, contactId, true);
          dependenciasVinculadas++;
        }
      }

      // 3. Process Interacciones
      const localInteracciones: Interaccion[] = [...interacciones];

      for (const interRow of parsed.interacciones) {
        step++;
        setImportProgress({
          current: step,
          total: totalToProcess,
          message: `Importando interacción: ${interRow.asunto}`
        });

        const cleanInterId = (interRow.id || '').trim();

        const directEmpIds = (interRow.empresaIds || []).map(id => nameToIdMap.get(id.toLowerCase()) || id);
        const namedEmpIds = interRow.empresasNombres
          .map(name => nameToIdMap.get(name.trim().toLowerCase()))
          .filter(Boolean) as string[];
        const matchedEmpresaIds = [...new Set([...directEmpIds, ...namedEmpIds])];

        const directContIds = (interRow.contactoIds || []).map(id => contactNameToIdMap.get(id.toLowerCase()) || id);
        const namedContIds = interRow.contactosNombres
          .map(name => contactNameToIdMap.get(name.trim().toLowerCase()) || contactos.find(c => c.nombre.trim().toLowerCase() === name.trim().toLowerCase())?.id)
          .filter(Boolean) as string[];
        const matchedContactoIds = [...new Set([...directContIds, ...namedContIds])];

        const cleanAsunto = interRow.asunto.trim().toLowerCase();
        const cleanFecha = (interRow.fecha || '').trim();

        // Resolve parsed individual steps
        const resolvedSteps = (interRow.pasos && interRow.pasos.length > 0)
          ? interRow.pasos
          : (interRow.pasosRaw ? parsePasosFromExcel(interRow.pasosRaw, interRow.fecha) : []);

        // Try to match existing interaction by ID first, then fallback to heuristic matching
        let existingInter = cleanInterId ? localInteracciones.find(i => i.id === cleanInterId) : undefined;

        if (!existingInter) {
          existingInter = localInteracciones.find(existing => {
            const existingAsunto = (existing.asunto || '').trim().toLowerCase();
            const existingFecha = (existing.fecha || '').trim();

            if (existingAsunto !== cleanAsunto || existingFecha !== cleanFecha) {
              return false;
            }

            const existingEmpIds = existing.empresaIds || [];
            const hasEmpFilter = matchedEmpresaIds.length > 0 && existingEmpIds.length > 0;
            const empOverlap = hasEmpFilter && existingEmpIds.some(id => matchedEmpresaIds.includes(id));

            const existingContIds = existing.contactoIds?.length
              ? existing.contactoIds
              : (existing.contactoId ? [existing.contactoId] : []);
            const hasContFilter = matchedContactoIds.length > 0 && existingContIds.length > 0;
            const contOverlap = hasContFilter && existingContIds.some(id => matchedContactoIds.includes(id));

            if (hasEmpFilter && !empOverlap && !hasContFilter) return false;
            if (hasContFilter && !contOverlap && !hasEmpFilter) return false;
            if (hasEmpFilter && hasContFilter && !empOverlap && !contOverlap) return false;

            if (empOverlap || contOverlap) return true;
            if (existing.tipo === interRow.tipo) return true;
            if ((existing.descripcion || '').trim().toLowerCase() === (interRow.descripcion || '').trim().toLowerCase()) return true;

            return false;
          });
        }

        if (existingInter && existingInter.id) {
          const mergedEmpresaIds = [...new Set([...(existingInter.empresaIds || []), ...matchedEmpresaIds])];
          const existingContIds = existingInter.contactoIds?.length ? existingInter.contactoIds : (existingInter.contactoId ? [existingInter.contactoId] : []);
          const mergedContactoIds = [...new Set([...existingContIds, ...matchedContactoIds])];

          // Adopt imported steps cleanly (normalized into individual items, never joined on one line)
          const finalPasos: PasoInteraccion[] =
            resolvedSteps.length > 0
              ? normalizePasosArray(resolvedSteps, interRow.fecha || existingInter.fecha)
              : normalizePasosArray(existingInter.pasos, existingInter.fecha);

          const finalEstado = interRow.estado || existingInter.estado;
          const finalFechaLimite =
            interRow.fechaLimite ||
            existingInter.fechaLimite ||
            (finalEstado === 'pendiente' ? getMaxPasoDate(finalPasos) : '') ||
            null;

          const cleanIncomingDesc = deduplicateRepeatedTextBlock(interRow.descripcion);
          const cleanExistingDesc = deduplicateRepeatedTextBlock(existingInter.descripcion);
          const finalDescripcion = cleanIncomingDesc || cleanExistingDesc;

          const cleanIncomingRes = deduplicateRepeatedTextBlock(interRow.resolucion);
          const cleanExistingRes = deduplicateRepeatedTextBlock(existingInter.resolucion);
          const finalResolucion = cleanIncomingRes || cleanExistingRes;

          const updatedInteraccion: Partial<Interaccion> = {
            tipo: interRow.tipo || existingInter.tipo,
            estado: finalEstado,
            fechaLimite: finalFechaLimite,
            lugar: interRow.lugar || existingInter.lugar || undefined,
            contactoId: mergedContactoIds[0] || existingInter.contactoId || '',
            contactoIds: mergedContactoIds,
            empresaIds: mergedEmpresaIds,
            descripcion: finalDescripcion,
            resolucion: finalResolucion,
            archivo: interRow.archivo || existingInter.archivo || null,
            tags: [...new Set([...(existingInter.tags || []), ...(interRow.tags || [])])],
            pasos: finalPasos,
          };

          await saveDocument('interacciones', updatedInteraccion, existingInter.id, true);
          Object.assign(existingInter, updatedInteraccion);
          interaccionesActualizadas++;
        } else {
          const cleanSteps = normalizePasosArray(resolvedSteps, interRow.fecha);
          const finalFechaLimite =
            interRow.fechaLimite ||
            (interRow.estado === 'pendiente' ? getMaxPasoDate(cleanSteps) : '') ||
            null;

          const newInteraccion: Omit<Interaccion, 'id'> = {
            asunto: interRow.asunto.trim(),
            tipo: interRow.tipo,
            fecha: interRow.fecha,
            fechaLimite: finalFechaLimite,
            lugar: interRow.lugar || undefined,
            estado: interRow.estado,
            contactoId: matchedContactoIds[0] || '',
            contactoIds: matchedContactoIds,
            empresaIds: matchedEmpresaIds,
            descripcion: deduplicateRepeatedTextBlock(interRow.descripcion),
            resolucion: deduplicateRepeatedTextBlock(interRow.resolucion),
            archivo: interRow.archivo || null,
            tags: interRow.tags || [],
            pasos: cleanSteps,
          };

          const newId = await saveDocument('interacciones', newInteraccion, undefined, true);
          if (newId) {
            localInteracciones.push({ ...newInteraccion, id: newId });
          }
          interaccionesCreadas++;
        }
      }

      // 4. Process Relaciones
      for (const relRow of parsed.relaciones) {
        step++;
        setImportProgress({
          current: step,
          total: totalToProcess,
          message: `Importando relación comercial...`
        });

        const cleanRelId = (relRow.id || '').trim();
        let fId = (relRow.fabricanteId || '').trim();
        if (fId && !empresas.some(e => e.id === fId)) {
          fId = nameToIdMap.get(fId.toLowerCase()) || fId;
        }
        if (!fId && relRow.fabricanteNombre) {
          fId = nameToIdMap.get(relRow.fabricanteNombre.trim().toLowerCase()) || '';
        }

        let dId = (relRow.distribuidorId || '').trim();
        if (dId && !empresas.some(e => e.id === dId)) {
          dId = nameToIdMap.get(dId.toLowerCase()) || dId;
        }
        if (!dId && relRow.distribuidorNombre) {
          dId = nameToIdMap.get(relRow.distribuidorNombre.trim().toLowerCase()) || '';
        }

        if (fId && dId && fId !== dId) {
          let existingRel = cleanRelId ? relaciones.find(r => r.id === cleanRelId) : undefined;
          if (!existingRel) {
            existingRel = relaciones.find(r => r.fabricanteId === fId && r.distribuidorId === dId);
          }

          if (existingRel && existingRel.id) {
            await saveDocument('relaciones', {
              preferente: relRow.preferente,
              notas: relRow.notas || existingRel.notas
            }, existingRel.id, true);
          } else {
            await saveDocument('relaciones', {
              fabricanteId: fId,
              distribuidorId: dId,
              preferente: relRow.preferente,
              notas: relRow.notas
            }, undefined, true);
            relacionesCreadas++;
          }
        }
      }

      // 5. Process Documentos (si existen en el archivo Excel)
      if (parsed.documentos && parsed.documentos.length > 0) {
        for (const docRow of parsed.documentos) {
          step++;
          setImportProgress({
            current: step,
            total: totalToProcess,
            message: `Importando documento: ${docRow.nombre}`
          });

          let targetEmpId = (docRow.empresaId || '').trim();
          if (targetEmpId && !empresas.some(e => e.id === targetEmpId)) {
            targetEmpId = nameToIdMap.get(targetEmpId.toLowerCase()) || targetEmpId;
          }
          if (!targetEmpId && docRow.empresaNombre) {
            targetEmpId = nameToIdMap.get(docRow.empresaNombre.trim().toLowerCase()) || '';
          }

          if (targetEmpId && docRow.nombre) {
            await saveDocument('documentos', {
              empresaId: targetEmpId,
              nombre: docRow.nombre,
              fecha: docRow.fecha || new Date().toISOString().slice(0, 10),
              fechaCaducidad: docRow.fechaCaducidad || null,
              url: docRow.url || '',
            }, docRow.id || undefined, true);
            documentosCreados++;
          }
        }
      }

      setImportResultModal({
        isOpen: true,
        title: '¡Importación completada con éxito!',
        message: `El archivo Excel fue procesado con exactitud y máxima fidelidad.`,
        details: [
          `• ${empresasCreadas} nuevos proveedores dados de alta`,
          ...(empresasActualizadas > 0 ? [`• ${empresasActualizadas} proveedores existentes actualizados`] : []),
          ...(contactosCreados > 0 ? [`• ${contactosCreados} contactos añadidos`] : []),
          ...(contactosActualizados > 0 ? [`• ${contactosActualizados} contactos actualizados`] : []),
          ...(dependenciasVinculadas > 0 ? [`• ${dependenciasVinculadas} dependencias jerárquicas vinculadas en el organigrama`] : []),
          ...(interaccionesCreadas > 0 ? [`• ${interaccionesCreadas} nuevas interacciones registradas`] : []),
          ...(interaccionesActualizadas > 0 ? [`• ${interaccionesActualizadas} interacciones existentes actualizadas con sus pasos y tags`] : []),
          ...(relacionesCreadas > 0 ? [`• ${relacionesCreadas} relaciones fabricante-distribuidor registradas`] : []),
          ...(documentosCreados > 0 ? [`• ${documentosCreados} documentos vinculados a proveedores`] : []),
        ],
        isSuccess: true,
      });

    } catch (err: any) {
      console.error('Error durante la importación:', err);
      setImportResultModal({
        isOpen: true,
        title: 'Error al importar archivo',
        message: err.message || 'Ocurrió un error inesperado al procesar el archivo Excel.',
        details: [
          'Verifique que el archivo no esté protegido con contraseña.',
          'Formatos admitidos: .xlsx, .xls, .csv.',
          'Descargue la plantilla de importación para comprobar los nombres de columnas recomendados.'
        ],
        isSuccess: false,
      });
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  // PDF Report helpers (Proveedor y Contacto)
  const handleGenerateReportPDF = async (emp: Empresa) => {
    try {
      setExportNotice({ message: `📄 Generando ficha en PDF de ${emp.nombre}...` });
      const docs = documentos.filter(d => d.empresaId === emp.id);
      await generateCompanyReportPDF(
        emp,
        empresas,
        contactos,
        interacciones,
        relaciones,
        docs,
        emp.id ? scores[emp.id] : undefined
      );
      setExportNotice({ message: `✅ Ficha PDF de ${emp.nombre} exportada correctamente.` });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error al generar PDF de proveedor:', err);
      setExportNotice({
        message: `❌ Error al generar PDF: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 5000);
    }
  };

  const handleGenerateContactReportPDF = async (cont: Contacto) => {
    try {
      setExportNotice({ message: `📄 Generando ficha en PDF de ${cont.nombre}...` });
      await generateContactReportPDF(
        cont,
        empresas,
        contactos,
        interacciones,
        relaciones
      );
      setExportNotice({ message: `✅ Ficha PDF de ${cont.nombre} exportada correctamente.` });
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      console.error('Error al generar PDF de contacto:', err);
      setExportNotice({
        message: `❌ Error al generar PDF: ${err.message || 'Error desconocido'}`,
        isError: true,
      });
      setTimeout(() => setExportNotice(null), 5000);
    }
  };

  const getStats = () => ({
    empresas: empresas.length,
    contactos: contactos.length,
    interacciones: interacciones.length,
    relaciones: relaciones.length,
    pendientes: interacciones.filter(i => i.estado === 'pendiente').length
  });

  const totalAlertas = overdueInteractions.length + expiringDocs.length + inactiveCompanies.length;
  const totalEmpresasConMapa = useMemo(() => empresas.filter(e => e.lat && e.lng).length, [empresas]);
  const totalEtiquetas = useMemo(() => new Set([
    ...empresas.flatMap(e => e.tags || []),
    ...contactos.flatMap(c => c.tags || []),
    ...interacciones.flatMap(i => i.tags || [])
  ]).size, [empresas, contactos, interacciones]);

  const pendingUsersCount = useMemo(() => allAppUsers.filter(u => u.status === 'pending').length, [allAppUsers]);
  const supervisedUser = useMemo(() => allAppUsers.find(u => u.uid === supervisedUid), [allAppUsers, supervisedUid]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
        <RefreshCw className="w-12 h-12 text-indigo-500 animate-spin" />
        <h2 className="mt-4 font-bold text-lg">Cargando SRM...</h2>
      </div>
    );
  }

  // Auth Screen if not logged in
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#0F2942] via-[#133454] to-[#0B1F33] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 border border-slate-100 flex flex-col justify-between">
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-[#0F2942] border border-white/15 rounded-2xl flex items-center justify-center p-2 mx-auto shadow-lg text-white">
              <Logo className="w-11 h-11" />
            </div>
            <h1 className="text-2xl tracking-tight text-[#1E293B] mt-4" style={{ fontFamily: 'var(--font-display)' }}>
              <span className="font-medium">mana</span><span className="font-bold">vend</span>
            </h1>
            <p className="text-slate-500 text-sm mt-1">Gestión de Relaciones con Proveedores</p>
          </div>

          <form onSubmit={isRegistering ? handleRegister : handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Email</label>
              <input
                type="email"
                required
                placeholder="email@proveedor.com"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-4 text-sm outline-none focus:bg-white focus:border-indigo-600 transition-all font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Contraseña</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="mt-1 w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-4 text-sm outline-none focus:bg-white focus:border-indigo-600 transition-all font-medium"
              />
            </div>

            {authError && (
              <p className="text-xs text-rose-600 font-semibold bg-rose-50 border border-rose-100 p-2.5 rounded-lg flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-indigo-150 transition-all text-sm cursor-pointer"
            >
              {isRegistering ? 'Crear cuenta profesional' : 'Acceder al panel SRM'}
            </button>
          </form>

          <div className="mt-6 text-center border-t border-slate-100 pt-5">
            <button
              onClick={() => setIsRegistering(!isRegistering)}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors"
            >
              {isRegistering ? '¿Ya tienes cuenta? Iniciar sesión' : '¿No tienes cuenta? Regístrate gratis'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Comprobación de estado de cuenta
  if (user && checkingAppUser && !appUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
        <RefreshCw className="w-12 h-12 text-indigo-500 animate-spin" />
        <h2 className="mt-4 font-bold text-lg">Comprobando permisos de usuario...</h2>
      </div>
    );
  }

  // Si el usuario no es el superadmin y no está explícitamente aprobado (o no tiene perfil activo)
  if (user && (!appUser || appUser.status !== 'approved') && !isSuperadminUser) {
    return (
      <PendingApprovalView
        user={user}
        appUser={appUser || {
          uid: user.uid,
          email: user.email || '',
          role: 'user',
          status: 'pending',
          createdAt: new Date().toISOString(),
          emailVerified: Boolean(auth.currentUser?.emailVerified || user.emailVerified),
        }}
        verificationState={emailVerificationState}
        onVerifyCode={async (enteredCode: string) => {
          const cleanCode = enteredCode.replace(/\D/g, '').trim();
          if (cleanCode.length !== 6) {
            return { ok: false, message: 'Introduce el código completo de 6 dígitos.' };
          }

          let expectedCode = appUser?.verificationCode;
          let expiresAt = appUser?.verificationCodeExpiresAt;

          try {
            const snap = await getDoc(doc(db, 'app_users', user.uid));
            if (snap.exists()) {
              const data = snap.data() as AppUser;
              if (data.verificationCode) expectedCode = data.verificationCode;
              if (data.verificationCodeExpiresAt) expiresAt = data.verificationCodeExpiresAt;
            }
          } catch { }

          if (!expectedCode) {
            return {
              ok: false,
              message: 'No hay ningún código activo. Pulsa «Enviar nuevo código» para recibir uno en tu correo.',
            };
          }

          if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
            return {
              ok: false,
              message: 'El código ha caducado (30 min). Pulsa «Enviar nuevo código» para solicitar uno nuevo.',
            };
          }

          if (cleanCode !== String(expectedCode).trim()) {
            return {
              ok: false,
              message: 'Código incorrecto. Compruébalo en tu correo o solicita uno nuevo.',
            };
          }

          await setDoc(
            doc(db, 'app_users', user.uid),
            {
              emailVerified: true,
              verificationCode: null,
              verificationCodeExpiresAt: null,
            },
            { merge: true }
          ).catch(() => { });

          setAppUser((prev) =>
            prev
              ? { ...prev, emailVerified: true, verificationCode: undefined, verificationCodeExpiresAt: undefined }
              : {
                uid: user.uid,
                email: user.email || '',
                role: 'user',
                status: 'pending',
                createdAt: new Date().toISOString(),
                emailVerified: true,
              }
          );

          setEmailVerificationState({
            status: 'verified',
            message: '✓ ¡Correo electrónico validado correctamente!',
          });

          return { ok: true, message: '✓ ¡Correo electrónico validado correctamente!' };
        }}
        onResendCode={async () => {
          const targetEmail = (user.email || appUser?.email || '').trim().toLowerCase();
          if (!targetEmail) {
            return { ok: false, message: 'No se encontró la dirección de correo de tu cuenta.' };
          }
          const freshCode = generateVerificationCode();
          const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

          await setDoc(
            doc(db, 'app_users', user.uid),
            {
              verificationCode: freshCode,
              verificationCodeExpiresAt: expiresAt,
              verificationSentAt: new Date().toISOString(),
            },
            { merge: true }
          ).catch(() => { });

          setAppUser((prev) =>
            prev
              ? { ...prev, verificationCode: freshCode, verificationCodeExpiresAt: expiresAt }
              : {
                uid: user.uid,
                email: targetEmail,
                role: 'user',
                status: 'pending',
                createdAt: new Date().toISOString(),
                emailVerified: false,
                verificationCode: freshCode,
                verificationCodeExpiresAt: expiresAt,
              }
          );

          const res = await sendVerificationCodeEmail(targetEmail, freshCode);
          if (res.ok) {
            return {
              ok: true,
              message: `✓ Código de 6 dígitos enviado a ${targetEmail}. Revisa tu bandeja de entrada e introdúcelo arriba.`,
            };
          }
          return {
            ok: false,
            message: res.error || 'No se pudo enviar el código de verificación.',
          };
        }}
        onRefresh={async () => {
          setCheckingAppUser(true);
          try {
            const current = auth.currentUser || user;
            if (current && typeof current.reload === 'function') {
              await current.reload();
            }
            const liveVerified = Boolean((auth.currentUser || user)?.emailVerified);

            if (liveVerified) {
              await setDoc(doc(db, 'app_users', user.uid), { emailVerified: true }, { merge: true }).catch(() => { });
              setEmailVerificationState({
                status: 'verified',
                message: '✓ ¡Correo electrónico validado correctamente!',
              });
            }

            let latestProfile: AppUser | null = null;
            try {
              const snap = await getDoc(doc(db, 'app_users', user.uid));
              if (snap.exists()) {
                latestProfile = snap.data() as AppUser;
              }
            } catch { }

            if (latestProfile) {
              setAppUser({
                ...latestProfile,
                emailVerified: Boolean(latestProfile.emailVerified || liveVerified),
              });
            } else {
              setAppUser((prev) => ({
                uid: user.uid,
                email: user.email || '',
                role: prev?.role || 'user',
                status: prev?.status || 'pending',
                createdAt: prev?.createdAt || new Date().toISOString(),
                emailVerified: Boolean(prev?.emailVerified || liveVerified),
              }));
            }

            return {
              emailVerified: liveVerified,
              status: latestProfile?.status || appUser?.status || 'pending',
            };
          } catch (e) {
            console.warn('Error refreshing pending user:', e);
            return {
              emailVerified: Boolean(auth.currentUser?.emailVerified),
              status: appUser?.status || 'pending',
            };
          } finally {
            setCheckingAppUser(false);
          }
        }}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-800 font-sans flex flex-col md:flex-row">
      {/* ─── 1. SLIM SIDEBAR (Menú lateral izquierdo - mínimo imprescindible: 64px) ─── */}
      <aside className="hidden md:flex flex-col items-center justify-between w-16 bg-[#0F2942] border-r border-slate-800/60 py-2.5 px-2 shrink-0 z-[70] select-none md:fixed md:top-0 md:left-0 md:bottom-0 md:h-dvh overflow-y-auto overflow-x-hidden shadow-lg">
        {/* Top: Logo & Main Navigation */}
        <div className="flex flex-col items-center gap-1 w-full">
          {/* Logo */}
          <div
            onClick={() => handleNavClick('empresas')}
            className="w-11 h-11 bg-[#163859] border border-white/15 rounded-xl flex items-center justify-center p-1 shadow-md text-white shrink-0 cursor-pointer hover:scale-105 transition-all"
            title={`manavend v${APP_VERSION_INFO.version} — Proveedores`}
          >
            <Logo className="w-9 h-9" />
          </div>

          {/* Quick Create + button */}
          <button
            onClick={handleCreateNav}
            className="w-9 h-9 mt-1 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white flex items-center justify-center shadow-md transition-all cursor-pointer hover:scale-105 shrink-0"
            title={`Nuevo ${currentTab === 'empresas' ? 'Proveedor' : currentTab === 'contactos' ? 'Contacto' : 'Registro'}`}
          >
            <Plus className="w-5 h-5" />
          </button>

          {/* Quick Voice Create button */}
          <button
            onClick={() => setShowVoiceQuickModal(true)}
            className="w-9 h-9 mt-0.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white flex items-center justify-center shadow-md transition-all cursor-pointer hover:scale-105 shrink-0"
            title="Alta rápida por voz con Gemini (Empresa, Contacto o Interacción)"
          >
            <Mic className="w-4 h-4" />
          </button>

          <div className="w-8 h-px bg-slate-800/80 my-1" />

          {/* Primary Nav Icons */}
          <button
            onClick={() => handleNavClick('empresas')}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer group ${currentTab === 'empresas' && !showCalendarModal && !showAlertsModal
                ? 'bg-indigo-600/25 text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            title={`Proveedores (${empresas.length})`}
          >
            <Building2 className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-slate-800 text-[9px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700/80 shadow-xs">
              {empresas.length}
            </span>
            {currentTab === 'empresas' && !showCalendarModal && !showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          <button
            onClick={() => handleNavClick('contactos')}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer group ${currentTab === 'contactos' && !showCalendarModal && !showAlertsModal
                ? 'bg-indigo-600/25 text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            title={`Contactos (${contactos.length})`}
          >
            <Users className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-slate-800 text-[9px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700/80 shadow-xs">
              {contactos.length}
            </span>
            {currentTab === 'contactos' && !showCalendarModal && !showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          <button
            onClick={() => handleNavClick('interacciones')}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer group ${currentTab === 'interacciones' && !showCalendarModal && !showAlertsModal
                ? 'bg-indigo-600/25 text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            title={`Interacciones (${interacciones.length})`}
          >
            <MessageSquare className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-slate-800 text-[9px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700/80 shadow-xs">
              {interacciones.length}
            </span>
            {currentTab === 'interacciones' && !showCalendarModal && !showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          <button
            onClick={() => handleNavClick('mapa')}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer group ${currentTab === 'mapa' && !showCalendarModal && !showAlertsModal
                ? 'bg-indigo-600/25 text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            title={`Mapa de Sedes (${totalEmpresasConMapa})`}
          >
            <MapPin className="w-5 h-5" />
            {totalEmpresasConMapa > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-slate-800 text-[9px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700/80 shadow-xs">
                {totalEmpresasConMapa}
              </span>
            )}
            {currentTab === 'mapa' && !showCalendarModal && !showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          <button
            onClick={() => handleNavClick('etiquetas')}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer group ${currentTab === 'etiquetas' && !showCalendarModal && !showAlertsModal
                ? 'bg-indigo-600/25 text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            title={`Gestión de Etiquetas (${totalEtiquetas})`}
          >
            <Tag className="w-5 h-5" />
            {totalEtiquetas > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-slate-800 text-[9px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700/80 shadow-xs">
                {totalEtiquetas}
              </span>
            )}
            {currentTab === 'etiquetas' && !showCalendarModal && !showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          <div className="w-8 h-px bg-slate-800/80 my-1" />

          {/* Tools */}
          <button
            onClick={handleOpenCalendarNav}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${showCalendarModal
                ? 'bg-indigo-600/30 text-indigo-300 font-bold ring-1 ring-indigo-500/50'
                : 'text-slate-400 hover:text-indigo-300 hover:bg-slate-900'
              }`}
            title="Calendario Mensual"
          >
            <Calendar className="w-5 h-5" />
            {showCalendarModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          <button
            onClick={handleOpenAlertsNav}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${showAlertsModal
                ? 'bg-amber-600/30 text-amber-300 font-bold ring-1 ring-amber-500/50'
                : 'text-slate-400 hover:text-amber-400 hover:bg-slate-900'
              }`}
            title={`Alertas de atención (${totalAlertas})`}
          >
            <AlertTriangle className="w-5 h-5" />
            {totalAlertas > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-[9px] font-extrabold text-white flex items-center justify-center border border-slate-950 shadow-xs animate-pulse">
                {totalAlertas}
              </span>
            )}
            {showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-amber-500 rounded-r" />
            )}
          </button>

          <button
            onClick={() => handleNavClick('configuracion')}
            className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${currentTab === 'configuracion' && !showCalendarModal && !showAlertsModal
                ? 'bg-indigo-600/25 text-indigo-400 font-bold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            title="Configuración"
          >
            <Settings className="w-5 h-5" />
            {currentTab === 'configuracion' && !showCalendarModal && !showAlertsModal && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-indigo-500 rounded-r" />
            )}
          </button>

          {/* Superadmin Supervision Nav */}
          {isSuperadminUser && (
            <button
              onClick={() => handleNavClick('supervision')}
              className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${currentTab === 'supervision' && !showCalendarModal && !showAlertsModal
                  ? 'bg-purple-600/30 text-purple-300 font-bold ring-1 ring-purple-500/50'
                  : 'text-slate-400 hover:text-purple-300 hover:bg-slate-900'
                }`}
              title={`Supervisión y Usuarios ${allAppUsers.filter(u => u.status === 'pending').length > 0 ? `(${allAppUsers.filter(u => u.status === 'pending').length} pendientes)` : ''}`}
            >
              <ShieldCheck className="w-5 h-5" />
              {allAppUsers.filter(u => u.status === 'pending').length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-[9px] font-extrabold text-slate-950 flex items-center justify-center border border-slate-950 shadow-xs animate-pulse">
                  {allAppUsers.filter(u => u.status === 'pending').length}
                </span>
              )}
              {currentTab === 'supervision' && !showCalendarModal && !showAlertsModal && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-purple-500 rounded-r" />
              )}
            </button>
          )}
        </div>

        {/* Bottom: Sync dot & Logout */}
        <div className="flex flex-col items-center gap-1.5 w-full pt-2 border-t border-slate-800/80">
          <div
            className="w-10 h-8 flex items-center justify-center text-emerald-400 cursor-default"
            title="Sincronizado en tiempo real con Firebase"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <button
            onClick={handleLogout}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-all cursor-pointer"
            title={`Cerrar sesión (${user.email})`}
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </aside>

      {/* ─── 2. MOBILE TOPBAR (Solo en teléfonos < md) ─── */}
      <header className="md:hidden bg-slate-950 border-b border-slate-800 text-white px-3 py-2 flex items-center justify-between sticky top-0 z-40">
        <div
          onClick={() => handleNavClick('empresas')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <div className="w-8 h-8 bg-[#0F2942] border border-white/15 rounded-lg flex items-center justify-center p-1 text-white">
            <Logo className="w-6 h-6" />
          </div>
          <span className="text-sm text-white tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            <span className="font-medium">mana</span><span className="font-bold">vend</span>
          </span>
          <span className="text-[10px] font-bold text-indigo-300 bg-indigo-950/80 border border-indigo-800/70 px-1.5 py-0.5 rounded">
            v{APP_VERSION_INFO.version}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {isSuperadminUser && (
            <button
              onClick={() => handleNavClick('supervision')}
              className={`p-1.5 rounded-lg relative cursor-pointer transition-colors ${currentTab === 'supervision' && !showCalendarModal && !showAlertsModal ? 'bg-purple-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              title="Supervisión"
            >
              <ShieldCheck className="w-4 h-4" />
              {allAppUsers.filter(u => u.status === 'pending').length > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              )}
            </button>
          )}
          <button
            onClick={() => handleNavClick('etiquetas')}
            className={`p-1.5 rounded-lg relative cursor-pointer transition-colors ${currentTab === 'etiquetas' && !showCalendarModal && !showAlertsModal ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title={`Gestión de Etiquetas (${totalEtiquetas})`}
          >
            <Tag className="w-4 h-4" />
          </button>
          <button
            onClick={handleOpenCalendarNav}
            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${showCalendarModal ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Calendario"
          >
            <Calendar className="w-4 h-4" />
          </button>
          <button
            onClick={handleOpenAlertsNav}
            className={`p-1.5 rounded-lg relative cursor-pointer transition-colors ${showAlertsModal ? 'bg-amber-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Alertas"
          >
            <AlertTriangle className="w-4 h-4" />
            {totalAlertas > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </button>
          <button
            onClick={() => handleNavClick('configuracion')}
            className={`p-1.5 rounded-lg cursor-pointer transition-colors ${currentTab === 'configuracion' && !showCalendarModal && !showAlertsModal ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            title="Configuración"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={handleLogout}
            className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 cursor-pointer"
            title="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ─── 3. MAIN WORKSPACE AREA ─── */}
      <div className="flex-1 md:pl-16 flex flex-col min-w-0 min-h-screen pb-16 md:pb-6">
        {updateAvailable && (
          <div className="bg-indigo-600 text-white px-4 py-2 text-xs font-medium flex items-center justify-between gap-3 shadow-sm">
            <span>
              🚀 Hay una nueva versión disponible de <strong>manavend (v{updateAvailable.version})</strong>.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-2.5 py-1 bg-white text-indigo-700 hover:bg-indigo-50 font-bold rounded-lg text-[11px] cursor-pointer transition-colors"
              >
                Actualizar ahora
              </button>
              <button
                type="button"
                onClick={() => setUpdateAvailable(null)}
                className="text-indigo-200 hover:text-white px-1 cursor-pointer"
                title="Ocultar aviso"
              >
                ✕
              </button>
            </div>
          </div>
        )}
        {/* Top Search & Context Bar */}
        <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3 sticky top-0 z-20 shadow-2xs">
          {/* Brand Name + Quick Search */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => handleNavClick('empresas')}
              className="hidden md:flex items-center gap-2 pr-3 border-r border-slate-200 shrink-0 cursor-pointer group"
              title={`manavend v${APP_VERSION_INFO.version}`}
            >
              <span
                className="text-base tracking-tight text-[#0F2942] group-hover:text-[#D97706] transition-colors"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <span className="font-medium">mana</span><span className="font-bold">vend</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-[#0F2942] bg-[#0F2942]/5 border border-[#0F2942]/15 px-1.5 py-0.5 rounded-md">
                v{APP_VERSION_INFO.version}
              </span>
            </button>
            <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscador global rápido... (Ctrl+K)"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              onFocus={() => setShowSearchModal(true)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-1.5 pl-9 pr-14 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:bg-white transition-all font-medium"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:flex items-center pointer-events-none">
              <kbd className="text-[10px] font-mono bg-white text-slate-400 px-1.5 py-0.5 rounded border border-slate-200 shadow-2xs">Ctrl K</kbd>
            </div>
            </div>
            <button
              type="button"
              onClick={() => setShowVoiceQuickModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
              title="Dictar por voz para crear Empresa, Contacto o Interacción con Gemini"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Alta por voz</span>
            </button>
          </div>

          {/* Current view indicator & user */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="text-xs font-bold text-slate-700 capitalize inline-flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/60 shadow-2xs">
              {currentTab === 'empresas' && <><Building2 className="w-3.5 h-3.5 text-indigo-600" /> Proveedores ({empresas.length})</>}
              {currentTab === 'contactos' && <><Users className="w-3.5 h-3.5 text-indigo-600" /> Contactos ({contactos.length})</>}
              {currentTab === 'interacciones' && <><MessageSquare className="w-3.5 h-3.5 text-indigo-600" /> Interacciones ({interacciones.length})</>}
              {currentTab === 'mapa' && <><MapPin className="w-3.5 h-3.5 text-indigo-600" /> Mapa de Sedes</>}
              {currentTab === 'etiquetas' && <><Tag className="w-3.5 h-3.5 text-indigo-600" /> Etiquetas</>}
              {currentTab === 'configuracion' && <><Settings className="w-3.5 h-3.5 text-indigo-600" /> Configuración</>}
              {currentTab === 'supervision' && <><ShieldCheck className="w-3.5 h-3.5 text-purple-600" /> Supervisión ({allAppUsers.length})</>}
            </span>
            <span className="text-[11px] text-slate-400 font-medium hidden lg:inline">{user.email}</span>
          </div>
        </div>

        {/* Banner de Modo Supervisión Activo */}
        {supervisedUid && (
          <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 text-white px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2.5">
              <span className="p-1 bg-white/20 rounded-lg text-white">
                <Eye className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-bold leading-tight flex items-center gap-2">
                  <span>Modo Supervisión Activo</span>
                  <span className="bg-purple-900/60 text-purple-200 text-[10px] px-2 py-0.5 rounded-full border border-purple-400/30">
                    Solo lectura / Auditoría de datos
                  </span>
                </p>
                <p className="text-[11px] text-purple-200">
                  Explorando los datos de: <span className="font-semibold text-white underline">{allAppUsers.find(u => u.uid === supervisedUid)?.email || supervisedUid}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setCurrentTab('supervision')}
                className="px-2.5 py-1 text-xs font-bold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors cursor-pointer"
              >
                Ver panel
              </button>
              <button
                type="button"
                onClick={() => setSupervisedUid(null)}
                className="px-3 py-1 text-xs font-bold bg-white text-purple-900 hover:bg-purple-50 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Volver a mis datos</span>
              </button>
            </div>
          </div>
        )}

        {/* Workspace Body */}
        <main className="flex-1 w-full max-w-7xl 2xl:max-w-full px-3 sm:px-6 py-4 space-y-4">
          {/* Main List & Content Section */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
            {/* Action Sub-Toolbar */}
            {currentTab !== 'configuracion' && currentTab !== 'mapa' && currentTab !== 'etiquetas' && currentTab !== 'supervision' && (
              <div className="p-3 sm:p-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
                  <button
                    onClick={() => {
                      if (currentTab === 'empresas') handleOpenCreateEmpresa();
                      if (currentTab === 'contactos') handleOpenCreateContacto();
                      if (currentTab === 'interacciones') handleOpenCreateInteraccion();
                    }}
                    className="hidden md:flex bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl shadow-md shadow-indigo-100 items-center gap-1.5 transition-all cursor-pointer flex-shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Nuevo<span className="hidden sm:inline"> {currentTab === 'empresas' ? 'Proveedor' : currentTab === 'contactos' ? 'Contacto' : 'Registro'}</span></span>
                  </button>
                  <div className="relative flex-1 sm:w-60">
                    <Filter className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder={`Filtrar ${currentTab}...`}
                      value={quickFilter}
                      onChange={(e) => setQuickFilter(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 pl-8 pr-3 text-xs text-slate-700 outline-none focus:bg-white focus:border-indigo-500 transition-all font-semibold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto justify-start sm:justify-end">
                  {currentTab === 'contactos' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowImportAgendaModal(true)}
                        title="Importar contactos desde vCard (.vcf), LinkedIn (.csv) o agenda del teléfono"
                        className="px-2.5 py-2 bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                        <span><span className="hidden sm:inline">Importar </span>vCard / LinkedIn</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportAgendaVCards}
                        title="Exportar contactos a la agenda del teléfono (.vcf / vCard)"
                        className="px-2.5 py-2 bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 border border-slate-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span><span className="hidden sm:inline">Exportar </span>.vcf</span>
                      </button>
                    </div>
                  )}
                  {currentTab === 'empresas' && (
                    <div className="relative flex-1 sm:flex-none min-w-[130px] sm:min-w-[190px] sm:max-w-[260px]" ref={mainUnspscDropdownRef}>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="📋 UNSPSC..."
                          value={selectedUnspsc ? `Filtro: ${selectedUnspsc}` : mainUnspscSearch}
                          onFocus={() => {
                            setShowMainUnspscDropdown(true);
                            if (selectedUnspsc) {
                              setSelectedUnspsc(null);
                              setMainUnspscSearch('');
                            }
                          }}
                          onChange={(e) => {
                            setMainUnspscSearch(e.target.value);
                            setShowMainUnspscDropdown(true);
                          }}
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg py-2 pl-3 pr-8 text-xs text-slate-700 font-semibold focus:outline-none focus:bg-white focus:border-indigo-500 cursor-pointer"
                        />
                        {selectedUnspsc ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUnspsc(null);
                              setMainUnspscSearch('');
                            }}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 font-bold text-xs"
                          >
                            ✕
                          </button>
                        ) : (
                          <ChevronRight className="absolute right-2.5 top-2.5 w-4 h-4 text-slate-400 pointer-events-none rotate-90" />
                        )}
                      </div>

                      {showMainUnspscDropdown && (
                        <div className="fixed inset-x-3 sm:inset-x-auto sm:right-0 sm:absolute z-50 mt-1 sm:w-80 max-w-[calc(100vw-1.5rem)] max-h-72 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-y-auto divide-y divide-slate-100">
                          <div className="p-2 bg-slate-50 flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase">
                            <span>Resultados Catálogo UNSPSC</span>
                            <button
                              type="button"
                              onClick={() => setShowMainUnspscDropdown(false)}
                              className="text-slate-400 hover:text-slate-600 font-bold"
                            >
                              Cerrar ✕
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUnspsc(null);
                              setMainUnspscSearch('');
                              setShowMainUnspscDropdown(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-indigo-50/50 text-xs font-semibold text-indigo-600 transition-colors"
                          >
                            📋 Mostrar Todos los Códigos
                          </button>

                          {isSearchingMainUnspsc && (
                            <div className="p-3 text-xs text-slate-500 text-center flex items-center justify-center gap-2">
                              <span className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin"></span>
                              <span>Buscando en catálogo global...</span>
                            </div>
                          )}

                          {!isSearchingMainUnspsc && !mainUnspscSearch.trim() && (
                            <div className="p-1">
                              <p className="px-3 py-1.5 text-[10px] font-medium text-slate-400">Official Segments:</p>
                              {mainUnspscResults.slice(0, 12).map((item) => (
                                <button
                                  key={item.code}
                                  type="button"
                                  onClick={() => {
                                    setSelectedUnspsc(item.code);
                                    setShowMainUnspscDropdown(false);
                                  }}
                                  className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-center text-xs text-slate-700"
                                >
                                  <span className="font-mono text-[9px] font-bold bg-slate-100 text-slate-600 px-1 rounded mr-2 border border-slate-200 shrink-0">{item.code}</span>
                                  <span className="truncate">{item.name}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {!isSearchingMainUnspsc && mainUnspscSearch.trim() && mainUnspscResults.length === 0 ? (
                            <div className="p-3 text-xs text-slate-400 text-center">
                              No se encontraron códigos. Intente otro término.
                            </div>
                          ) : (
                            !isSearchingMainUnspsc && mainUnspscSearch.trim() && mainUnspscResults.map((item) => (
                              <button
                                key={item.code}
                                type="button"
                                onClick={() => {
                                  setSelectedUnspsc(item.code);
                                  setShowMainUnspscDropdown(false);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-center text-xs text-slate-700"
                              >
                                <span className="font-mono text-[9px] font-bold bg-slate-100 text-slate-600 px-1 rounded mr-2 border border-slate-200 shrink-0">{item.code}</span>
                                <span className="truncate">{item.name}</span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {currentTab === 'interacciones' && (
                    <div className="flex bg-slate-100 rounded-xl p-0.5 gap-0.5 border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setInteraccionesViewMode('timeline')}
                        className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${interaccionesViewMode === 'timeline'
                            ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/50 font-extrabold'
                            : 'text-slate-500 hover:text-slate-800'
                          }`}
                        title="Vista de Línea de Tiempo"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Cronología</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInteraccionesViewMode('grid')}
                        className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${interaccionesViewMode === 'grid'
                            ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/50 font-extrabold'
                            : 'text-slate-500 hover:text-slate-800'
                          }`}
                        title="Vista de Tarjetas"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Tarjetas</span>
                      </button>
                    </div>
                  )}
                  {currentTab === 'empresas' && (
                    <TagFilterDropdown
                      availableTags={availableEmpresaTags}
                      selectedTags={selectedEmpresaTags}
                      onChangeTags={setSelectedEmpresaTags}
                      matchMode={empresaTagMatchMode}
                      onChangeMatchMode={setEmpresaTagMatchMode}
                    />
                  )}
                  {currentTab === 'contactos' && (
                    <TagFilterDropdown
                      availableTags={availableContactoTags}
                      selectedTags={selectedContactoTags}
                      onChangeTags={setSelectedContactoTags}
                      matchMode={contactoTagMatchMode}
                      onChangeMatchMode={setContactoTagMatchMode}
                    />
                  )}
                  {currentTab === 'interacciones' && (
                    <TagFilterDropdown
                      availableTags={availableInteraccionTags}
                      selectedTags={selectedInteraccionTags}
                      onChangeTags={setSelectedInteraccionTags}
                      matchMode={interaccionTagMatchMode}
                      onChangeMatchMode={setInteraccionTagMatchMode}
                    />
                  )}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded-lg py-1.5 sm:py-2 px-2 sm:px-3 text-xs text-slate-600 font-semibold focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="nombre_asc">📝 Nombre (A-Z)</option>
                    <option value="nombre_desc">📝 Nombre (Z-A)</option>
                    <option value="fecha_asc">📅 Antiguos primero</option>
                    <option value="fecha_desc">📅 Recientes primero</option>
                  </select>
                </div>
              </div>
            )}

            {currentTab === 'mapa' && (
              <div className="p-3 sm:p-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
                <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider">Tipo:</span>
                    <div className="flex flex-wrap bg-slate-100 p-0.5 sm:p-1 rounded-xl gap-0.5 sm:gap-1">
                      {(['todos', 'fabricante', 'distribuidor'] as const).map(tipo => (
                        <button
                          key={tipo}
                          onClick={() => setMapTipoFilter(tipo)}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${mapTipoFilter === tipo ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                          {tipo === 'todos' ? 'Todos' : tipo === 'fabricante' ? '🏭 Fabricantes' : '🚚 Distribuidores'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider">Estado:</span>
                    <div className="flex flex-wrap bg-slate-100 p-0.5 sm:p-1 rounded-xl gap-0.5 sm:gap-1">
                      {(['todos', 'activo', 'prospecto', 'inactivo'] as const).map(estado => (
                        <button
                          key={estado}
                          onClick={() => setMapEstadoFilter(estado)}
                          className={`px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${mapEstadoFilter === estado ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                          {estado === 'todos' ? 'Todos' : estado.charAt(0).toUpperCase() + estado.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200/60 self-start sm:self-auto">
                  <MapPin className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{empresas.length} empresas registradas</span>
                </div>
              </div>
            )}

            {/* List/Grid Container */}
            <div className="p-3 sm:p-6">
              {currentTab === 'empresas' && (selectedEmpresaTags.length > 0 || selectedUnspsc) && (
                <div className="mb-4 flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs text-slate-600 font-semibold shadow-sm">
                  <span>Filtros Activos:</span>
                  {selectedUnspsc && (
                    <span className="inline-flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 px-2.5 py-1 rounded-full font-bold">
                      📋 UNSPSC: {selectedUnspsc}
                      <button onClick={() => setSelectedUnspsc(null)} className="hover:text-rose-600 font-bold ml-1">✕</button>
                    </span>
                  )}
                  {selectedEmpresaTags.map(tag => (
                    <span key={tag} className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full font-bold">
                      🏷️ {tag}
                      <button onClick={() => setSelectedEmpresaTags(prev => prev.filter(t => t !== tag))} className="hover:text-rose-600 font-bold ml-1">✕</button>
                    </span>
                  ))}
                  <button
                    onClick={() => {
                      setSelectedEmpresaTags([]);
                      setSelectedUnspsc(null);
                    }}
                    className="text-indigo-600 hover:text-indigo-800 underline font-bold ml-auto text-[11px]"
                  >
                    Limpiar filtros
                  </button>
                </div>
              )}

              {currentTab === 'contactos' && selectedContactoTags.length > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs text-slate-600 font-semibold shadow-sm">
                  <span>Filtros Activos:</span>
                  {selectedContactoTags.map(tag => (
                    <span key={tag} className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full font-bold">
                      🏷️ {tag}
                      <button onClick={() => setSelectedContactoTags(prev => prev.filter(t => t !== tag))} className="hover:text-rose-600 font-bold ml-1">✕</button>
                    </span>
                  ))}
                  <button
                    onClick={() => setSelectedContactoTags([])}
                    className="text-indigo-600 hover:text-indigo-800 underline font-bold ml-auto text-[11px]"
                  >
                    Limpiar filtros
                  </button>
                </div>
              )}

              {currentTab === 'interacciones' && (selectedInteraccionTags.length > 0 || filtroEmpresaInteraccion !== 'todos') && (
                <div className="mb-4 flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-xs text-slate-600 font-semibold shadow-sm">
                  <span>Filtros Activos:</span>
                  {filtroEmpresaInteraccion !== 'todos' && (
                    <span className="inline-flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 px-2.5 py-1 rounded-full font-bold">
                      🏢 Empresa: {empresas.find(e => e.id === filtroEmpresaInteraccion)?.nombre || 'Seleccionada'}
                      <button onClick={() => setFiltroEmpresaInteraccion('todos')} className="hover:text-rose-600 font-bold ml-1" title="Quitar filtro de empresa">✕</button>
                    </span>
                  )}
                  {selectedInteraccionTags.map(tag => (
                    <span key={tag} className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full font-bold">
                      🏷️ {tag}
                      <button onClick={() => setSelectedInteraccionTags(prev => prev.filter(t => t !== tag))} className="hover:text-rose-600 font-bold ml-1">✕</button>
                    </span>
                  ))}
                  <button
                    onClick={() => {
                      setSelectedInteraccionTags([]);
                      setFiltroEmpresaInteraccion('todos');
                    }}
                    className="text-indigo-600 hover:text-indigo-800 underline font-bold ml-auto text-[11px]"
                  >
                    Limpiar filtros
                  </button>
                </div>
              )}

              {currentTab === 'empresas' && (
                <div className="space-y-6">
                  {filteredEmpresas.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 border border-slate-150 rounded-2xl">
                      <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-500">No se encontraron empresas con los filtros aplicados.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      {paginatedEmpresas.map(emp => (
                        <CompanyCard
                          key={emp.id}
                          empresa={emp}
                          contactCount={contactos.filter(c => (c.empresaId === emp.id || c.empresaIds?.includes(emp.id!)) && !isContactLeftByCompanyChange(c)).length}
                          score={scores[emp.id!] || { nivel: 'gris', label: 'Sin datos', dias: null }}
                          selectedTags={selectedEmpresaTags}
                          onTagClick={(tag) => setSelectedEmpresaTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}
                          onClick={() => handleOpenEmpresa(emp.id!)}
                        />
                      ))}
                    </div>
                  )}
                  {filteredEmpresas.length > 0 && (
                    <Pagination
                      currentPage={empresaPage}
                      totalItems={filteredEmpresas.length}
                      itemsPerPage={empresaItemsPerPage}
                      onPageChange={setEmpresaPage}
                      onItemsPerPageChange={(val) => {
                        setEmpresaItemsPerPage(val);
                        setEmpresaPage(1);
                      }}
                    />
                  )}
                </div>
              )}

              {currentTab === 'contactos' && (
                <div className="space-y-6">
                  {filteredContactos.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 border border-slate-150 rounded-2xl">
                      <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-500">No se encontraron contactos con los filtros aplicados.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      {paginatedContactos.map(cont => {
                        const empName = empresas.find(e => e.id === cont.empresaId)?.nombre || 'Sin empresa';
                        const pend = interacciones.filter(i => {
                          const ids = i.contactoIds?.length ? i.contactoIds : (i.contactoId ? [i.contactoId] : []);
                          return ids.includes(cont.id!) && i.estado === 'pendiente';
                        }).length;
                        const superiorName = cont.reportaA
                          ? contactos.find(c => c.id === cont.reportaA)?.nombre || null
                          : null;
                        return (
                          <ContactCard
                            key={cont.id}
                            contacto={cont}
                            empresaNombre={empName}
                            pendingCount={pend}
                            superiorNombre={superiorName}
                            selectedTags={selectedContactoTags}
                            onTagClick={(tag) => setSelectedContactoTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}
                            onClick={() => handleOpenContacto(cont.id!)}
                          />
                        );
                      })}
                    </div>
                  )}
                  {filteredContactos.length > 0 && (
                    <Pagination
                      currentPage={contactoPage}
                      totalItems={filteredContactos.length}
                      itemsPerPage={contactoItemsPerPage}
                      onPageChange={setContactoPage}
                      onItemsPerPageChange={(val) => {
                        setContactoItemsPerPage(val);
                        setContactoPage(1);
                      }}
                    />
                  )}
                </div>
              )}

              {currentTab === 'interacciones' && (
                <div className="space-y-3.5">
                  {/* Banner de interacciones duplicadas detectadas */}
                  {duplicateInteraccionesIds.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs animate-fade-in">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl flex-shrink-0">⚠️</span>
                        <div>
                          <p className="text-xs font-bold text-amber-950">
                            Se han detectado {duplicateInteraccionesIds.length} interacciones duplicadas
                          </p>
                          <p className="text-[11px] text-amber-800">
                            Puedes limpiarlas automáticamente conservando la versión con más información.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isCleaningDuplicates}
                        onClick={handleCleanDuplicateInteracciones}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                      >
                        {isCleaningDuplicates ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Limpiando...</span>
                          </>
                        ) : (
                          <span>🧹 Limpiar duplicados ({duplicateInteraccionesIds.length})</span>
                        )}
                      </button>
                    </div>
                  )}

                  {/* Quick Filters Compact Bar */}
                  <div className="bg-slate-50/90 border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      {/* Canal / Tipo */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Canal:</span>
                        <select
                          value={filtroTipoInteraccion}
                          onChange={(e) => setFiltroTipoInteraccion(e.target.value)}
                          className="bg-white border border-slate-200 rounded-lg py-1 px-2.5 text-xs font-semibold text-slate-700 outline-none hover:border-slate-300 focus:border-indigo-500 transition-all cursor-pointer shadow-2xs"
                        >
                          <option value="todos">📢 Todos los canales</option>
                          <option value="reunion">🤝 Reuniones</option>
                          <option value="videollamada">📹 Videollamadas</option>
                          <option value="llamada">📞 Llamadas</option>
                          <option value="email">✉️ Correos</option>
                          <option value="visita">🚶 Visitas</option>
                          <option value="feria">🏢 Ferias</option>
                          <option value="otro">📌 Otros</option>
                        </select>
                      </div>

                      {/* Estado */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Estado:</span>
                        <div className="flex bg-slate-200/70 p-0.5 rounded-lg border border-slate-200 gap-0.5">
                          {[
                            { key: 'todos', label: 'Todos' },
                            { key: 'pendiente', label: '⏳ Pendientes' },
                            { key: 'completada', label: '✅ Completadas' }
                          ].map(btn => (
                            <button
                              key={btn.key}
                              type="button"
                              onClick={() => setFiltroEstadoInteraccion(btn.key)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${filtroEstadoInteraccion === btn.key
                                  ? 'bg-white text-indigo-700 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Empresa / Proveedor */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 shrink-0">Empresa:</span>
                        <SearchableEmpresaFilter
                          empresas={empresas}
                          selectedEmpresaId={filtroEmpresaInteraccion}
                          onSelectEmpresa={setFiltroEmpresaInteraccion}
                        />
                      </div>
                    </div>

                    {/* Contador de resultados */}
                    <div className="text-[11px] font-bold text-slate-400 shrink-0 ml-auto flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 inline-block" />
                      <span>{filteredInteracciones.length} {filteredInteracciones.length === 1 ? 'registro' : 'registros'}</span>
                    </div>
                  </div>

                  {/* Main Content Area: Timeline vs Grid */}
                  {interaccionesViewMode === 'grid' ? (
                    filteredInteracciones.length === 0 ? (
                      <div className="text-center py-12 bg-slate-50 border border-slate-150 rounded-2xl">
                        <p className="text-sm font-semibold text-slate-500">No se encontraron interacciones para los filtros seleccionados.</p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {paginatedInteracciones.map(inter => {
                          const ids = inter.contactoIds?.length ? inter.contactoIds : (inter.contactoId ? [inter.contactoId] : []);
                          const conts = ids.map(cid => contactos.find(c => c.id === cid)).filter(Boolean);
                          const empName = conts.length > 0 ? empresas.find(e => e.id === conts[0].empresaId)?.nombre || '' : '';
                          const relativeHtml = `${inter.fecha}`;
                          const isOverdue = inter.fechaLimite ? inter.estado === 'pendiente' && new Date(inter.fechaLimite) < new Date() : false;
                          return (
                            <InteractionCard
                              key={inter.id}
                              interaccion={inter}
                              contactoNombres={conts.map(c => c.nombre).join(', ')}
                              empresaNombre={empName}
                              fechaRelativaHtml={relativeHtml}
                              isOverdue={isOverdue}
                              selectedTags={selectedInteraccionTags}
                              onTagClick={(tag) => setSelectedInteraccionTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}
                              onClick={() => handleOpenInteraccion(inter.id!)}
                            />
                          );
                        })}
                      </div>
                    )
                  ) : (
                    /* Beautiful Timeline View */
                    filteredInteracciones.length === 0 ? (
                      <div className="text-center py-12 bg-slate-50 border border-slate-150 rounded-2xl">
                        <p className="text-sm font-semibold text-slate-500">No se encontraron interacciones para los filtros seleccionados.</p>
                      </div>
                    ) : (
                      <div className="relative border-l-2 border-indigo-100 ml-4 md:ml-8 pl-6 md:pl-10 space-y-8 py-2">
                        {paginatedInteracciones.map((inter) => {
                          const ids = inter.contactoIds?.length ? inter.contactoIds : (inter.contactoId ? [inter.contactoId] : []);
                          const conts = ids.map(cid => contactos.find(c => c.id === cid)).filter(Boolean);
                          const empName = conts.length > 0 ? empresas.find(e => e.id === conts[0].empresaId)?.nombre || '' : '';
                          const isOverdue = inter.fechaLimite ? inter.estado === 'pendiente' && new Date(inter.fechaLimite) < new Date() : false;

                          // Get Icon & Theme
                          let iconColor = "bg-indigo-50 border-indigo-200 text-indigo-700";
                          let iconText = "🤝";
                          if (inter.tipo === 'videollamada') {
                            iconColor = "bg-cyan-50 border-cyan-200 text-cyan-700";
                            iconText = "📹";
                          } else if (inter.tipo === 'llamada') {
                            iconColor = "bg-emerald-50 border-emerald-200 text-emerald-700";
                            iconText = "📞";
                          } else if (inter.tipo === 'email') {
                            iconColor = "bg-amber-50 border-amber-200 text-amber-700";
                            iconText = "✉️";
                          } else if (inter.tipo === 'visita') {
                            iconColor = "bg-teal-50 border-teal-200 text-teal-700";
                            iconText = "🚶";
                          } else if (inter.tipo === 'feria') {
                            iconColor = "bg-purple-50 border-purple-200 text-purple-700";
                            iconText = "🏢";
                          } else if (inter.tipo === 'otro') {
                            iconColor = "bg-slate-50 border-slate-200 text-slate-700";
                            iconText = "📌";
                          }

                          return (
                            <div key={inter.id} className="relative group/item">
                              {/* Timeline Node Point (Icon Circle) */}
                              <div className={`absolute -left-[45px] md:-left-[53px] top-1.5 w-9 h-9 rounded-full flex items-center justify-center border shadow-sm transition-all duration-300 bg-white group-hover/item:scale-110 group-hover/item:shadow-md z-10 border-slate-200`}>
                                <span className="text-sm">{iconText}</span>
                              </div>

                              {/* Timeline Card */}
                              <div className={`bg-white rounded-2xl border p-5 transition-all duration-300 hover:shadow-lg hover:border-slate-300 ${isOverdue ? 'border-rose-300 shadow-sm shadow-rose-50 bg-rose-50/5' : 'border-slate-200'
                                }`}>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
                                  {/* Header Details */}
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 rounded-md px-2 py-0.5 uppercase tracking-wider">
                                      {inter.tipo}
                                    </span>

                                    {inter.estado === 'completada' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        <CheckCircle2 className="w-3 h-3" /> Completada
                                      </span>
                                    ) : (
                                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${isOverdue ? 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse' : 'bg-amber-50 text-amber-700 border-amber-200'
                                        }`}>
                                        <AlertCircle className="w-3 h-3" /> {isOverdue ? 'Vencida' : 'Pendiente'}
                                      </span>
                                    )}

                                    {inter.archivo && (
                                      <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-700 border border-indigo-150 rounded-full px-2 py-0.5 text-[10px] font-bold">
                                        <Paperclip className="w-2.5 h-2.5" /> Adjunto
                                      </span>
                                    )}
                                  </div>

                                  {/* Date */}
                                  <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1">
                                    <Clock className="w-3.5 h-3.5" />
                                    {new Date(inter.fecha + 'T12:00:00').toLocaleDateString('es-ES', {
                                      day: '2-digit',
                                      month: 'long',
                                      year: 'numeric'
                                    })}
                                  </span>
                                </div>

                                {/* Title / Asunto */}
                                <h4 className="font-extrabold text-slate-800 text-base group-hover/item:text-indigo-600 transition-colors cursor-pointer mb-2" onClick={() => handleOpenInteraccion(inter.id!)}>
                                  {inter.asunto}
                                </h4>

                                {/* Sub-details (Asistentes & Empresa) */}
                                <div className="flex flex-wrap items-center gap-y-1.5 gap-x-4 text-xs font-semibold text-slate-500 mb-4 bg-slate-50 rounded-xl p-3 border border-slate-100">
                                  <span className="flex items-center gap-1.5">
                                    <span className="text-[10px] text-slate-400 font-bold uppercase">Asistentes:</span>
                                    <span className="text-slate-800 font-bold">
                                      {conts.length > 0 ? conts.map(c => c.nombre).join(', ') : 'Ninguno'}
                                    </span>
                                  </span>
                                  {empName && (
                                    <span className="flex items-center gap-1.5 border-l border-slate-200 pl-4">
                                      <span className="text-[10px] text-slate-400 font-bold uppercase">Empresa:</span>
                                      <span className="text-indigo-600 hover:underline cursor-pointer" onClick={() => {
                                        const cont = conts[0];
                                        if (cont && cont.empresaId) handleOpenEmpresa(cont.empresaId);
                                      }}>
                                        {empName}
                                      </span>
                                    </span>
                                  )}
                                  {inter.lugar && (
                                    <span className="flex items-center gap-1.5 border-l border-slate-200 pl-4">
                                      <span className="text-[10px] text-slate-400 font-bold uppercase">📍 Lugar:</span>
                                      <span className="text-slate-700 font-semibold">{inter.lugar}</span>
                                    </span>
                                  )}
                                </div>

                                {/* Descripcion */}
                                {inter.descripcion && (
                                  <p className="text-xs text-slate-600 leading-relaxed bg-white border border-slate-100 shadow-sm rounded-xl p-3.5 mb-4 whitespace-pre-line italic">
                                    "{deduplicateRepeatedTextBlock(inter.descripcion)}"
                                  </p>
                                )}

                                {/* Tags on timeline item */}
                                {inter.tags && inter.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 mb-4">
                                    {inter.tags.map((tag, tIdx) => (
                                      <button
                                        key={tIdx}
                                        type="button"
                                        onClick={() => setSelectedInteraccionTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])}
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${selectedInteraccionTags.includes(tag)
                                            ? 'bg-indigo-600 text-white border-indigo-700'
                                            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                                          }`}
                                      >
                                        <Tag className="w-3 h-3" />
                                        {tag}
                                      </button>
                                    ))}
                                  </div>
                                )}

                                {/* Resolucion */}
                                {inter.resolucion && (
                                  <div className="bg-emerald-50/40 border border-emerald-100 rounded-xl p-3.5 text-xs mb-4">
                                    <h5 className="font-bold text-emerald-900 uppercase tracking-wide text-[9px] mb-1">✓ Resolución y Notas de Seguimiento</h5>
                                    <p className="text-slate-700 leading-relaxed whitespace-pre-line">{deduplicateRepeatedTextBlock(inter.resolucion)}</p>
                                  </div>
                                )}

                                {/* Pasos de Interacción (Checklist) if they exist */}
                                {(() => {
                                  const normalizedTimelinePasos = normalizePasosArray(inter.pasos, inter.fecha);
                                  if (normalizedTimelinePasos.length === 0) return null;
                                  return (
                                    <div className="mt-4 border-t border-slate-100 pt-4">
                                      <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5 flex items-center gap-1">
                                        <CheckSquare className="w-3.5 h-3.5" /> Próximas Acciones ({normalizedTimelinePasos.filter(p => p.completado).length}/{normalizedTimelinePasos.length})
                                      </h5>
                                      <div className="space-y-2">
                                        {normalizedTimelinePasos.map((paso, pIdx) => (
                                          <div key={paso.id || pIdx} className="flex items-start gap-2.5 text-xs text-slate-600">
                                            <button
                                              type="button"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                const updatedPasos = [...normalizedTimelinePasos];
                                                updatedPasos[pIdx] = { ...paso, completado: !paso.completado };
                                                await saveDocument('interacciones', { ...inter, pasos: updatedPasos }, inter.id);
                                              }}
                                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 cursor-pointer transition-all ${paso.completado ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 hover:border-indigo-400 bg-white'
                                                }`}
                                            >
                                              {paso.completado && <Check className="w-3 h-3 stroke-[3]" />}
                                            </button>
                                            <span className={`leading-relaxed ${paso.completado ? 'line-through text-slate-400' : 'text-slate-700 font-medium'}`}>
                                              {paso.texto}
                                              {paso.fecha && (
                                                <span className="text-[9px] font-bold text-slate-400 bg-slate-50 border border-slate-100 rounded-md px-1.5 py-0.5 ml-2 font-mono">
                                                  📅 {paso.fecha}
                                                </span>
                                              )}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })()}

                                {/* Quick action button to complete the interaction if pending */}
                                {inter.estado === 'pendiente' && (
                                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                                    {inter.fechaLimite && (
                                      <div className={`text-[11px] font-bold flex items-center gap-1 ${isOverdue ? 'text-rose-600' : 'text-purple-600'}`}>
                                        ⏰ Fecha límite: {new Date(inter.fechaLimite + 'T12:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}
                                      </div>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenInteraccion(inter.id!);
                                      }}
                                      className="inline-flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3.5 py-1.5 rounded-lg text-xs font-bold border border-indigo-150 transition-all cursor-pointer ml-auto"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Completar interacción
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  )}

                  {filteredInteracciones.length > 0 && (
                    <div className="pt-2">
                      <Pagination
                        currentPage={interaccionPage}
                        totalItems={filteredInteracciones.length}
                        itemsPerPage={interaccionItemsPerPage}
                        onPageChange={setInteraccionPage}
                        onItemsPerPageChange={(val) => {
                          setInteraccionItemsPerPage(val);
                          setInteraccionPage(1);
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className={`space-y-4 ${currentTab === 'mapa' ? 'block' : 'hidden'}`}>
                <LeafletMap
                  empresas={empresas}
                  onOpenFicha={(id) => handleOpenEmpresa(id)}
                  selectedTipo={mapTipoFilter}
                  selectedEstado={mapEstadoFilter}
                  scores={scores}
                  isVisible={currentTab === 'mapa'}
                  onSaveCoordinates={async (empId, coords, geoAddr) => {
                    await saveDocument('empresas', { _lat: coords.lat, _lon: coords.lon, _geoAddr: geoAddr }, empId);
                  }}
                  onGeocodeManual={(id) => {
                    const emp = empresas.find(e => e.id === id);
                    if (emp) setPinningEmpresa(emp);
                  }}
                />
              </div>

              {currentTab === 'etiquetas' && (
                <div className="space-y-6">
                  <TagManager
                    empresas={empresas}
                    contactos={contactos}
                    interacciones={interacciones}
                    onUpdateEmpresa={async (emp) => { await saveDocument('empresas', emp, emp.id); }}
                    onUpdateContacto={async (cont) => { await saveDocument('contactos', cont, cont.id); }}
                    onUpdateInteraccion={async (inter) => { await saveDocument('interacciones', inter, inter.id); }}
                    onOpenEmpresa={(id) => handleOpenEmpresa(id)}
                    onOpenContacto={(id) => handleOpenContacto(id)}
                    onOpenInteraccion={(id) => handleOpenInteraccion(id)}
                    onFilterByTag={(scope, tag) => {
                      if (scope === 'empresas') {
                        setSelectedEmpresaTags([tag]);
                        setCurrentTab('empresas');
                      } else if (scope === 'contactos') {
                        setSelectedContactoTags([tag]);
                        setCurrentTab('contactos');
                      } else if (scope === 'interacciones') {
                        setSelectedInteraccionTags([tag]);
                        setCurrentTab('interacciones');
                      }
                    }}
                  />
                </div>
              )}

              {currentTab === 'configuracion' && (
                <div className="space-y-6">
                  {/* Gemini AI Configuration Card */}
                  <div className="bg-white border border-indigo-200/80 rounded-xl p-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-600 rounded-2xl shrink-0 mt-0.5">
                          <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                              IA Gratuita
                            </span>
                            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${hasGeminiKey
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}>
                              {hasGeminiKey ? '✓ Clave personal sincronizada' : 'Motor local (sin clave)'}
                            </span>
                            {hasGeminiKey && (
                              <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                ☁️ Guardada en tu cuenta
                              </span>
                            )}
                          </div>
                          <h4 className="font-bold text-slate-800 text-base mt-1.5">
                            Inteligencia Artificial (Google Gemini)
                          </h4>
                          <p className="text-slate-600 text-xs mt-1 max-w-2xl leading-relaxed">
                            Cada usuario puede introducir su propia clave gratuita de <strong>Google AI Studio</strong> para usar su cuota en el autocompletado de fichas (textos, firmas de email y fotos de tarjetas), categorización UNSPSC, pulido de minutas dictadas por voz e informes. Se guarda de forma privada en tu cuenta para que no tengas que volver a introducirla al cambiar de equipo o navegador.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAiConfigModal(true)}
                        className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center gap-2 shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>{hasGeminiKey ? 'Gestionar clave Gemini' : 'Configurar clave Gemini'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Import/Export Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                    <h4 className="font-bold text-slate-800 text-sm">Respaldo y Archivos</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                      <div className="p-4 border border-slate-100 bg-slate-50/50 rounded-lg flex flex-col justify-between">
                        <div>
                          <h5 className="font-semibold text-slate-700 text-xs">EXPORTAR DATOS</h5>
                          <p className="text-slate-500 text-[11px] mt-1">Descarga el SRM de forma completa en un archivo Excel multi-hoja con proveedores, contactos, interacciones y relaciones.</p>
                        </div>
                        <button
                          onClick={handleExportExcel}
                          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg shadow-sm transition-colors cursor-pointer w-fit"
                        >
                          <Download className="w-4 h-4" /> Descargar Excel
                        </button>
                      </div>

                      <div className="p-4 border border-slate-100 bg-slate-50/50 rounded-lg flex flex-col justify-between">
                        <div>
                          <h5 className="font-semibold text-slate-700 text-xs">IMPORTAR EXCEL</h5>
                          <p className="text-slate-500 text-[11px] mt-1">Carga masivamente proveedores y contactos desde Excel (.xlsx, .xls, .csv). Evita duplicados por CIF o nombre.</p>
                        </div>
                        <label className={`mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs rounded-lg shadow-sm transition-colors cursor-pointer w-fit ${isImporting ? 'opacity-50 pointer-events-none' : ''}`}>
                          {isImporting ? <RefreshCw className="w-4 h-4 text-indigo-500 animate-spin" /> : <Upload className="w-4 h-4 text-indigo-500" />}
                          <span>{isImporting ? 'Importando...' : 'Seleccionar Archivo'}</span>
                          <input type="file" accept=".xlsx, .xls, .csv" onChange={handleImportExcel} disabled={isImporting} className="hidden" />
                        </label>
                      </div>

                      <div className="p-4 border border-indigo-100 bg-indigo-50/30 rounded-lg flex flex-col justify-between">
                        <div>
                          <h5 className="font-semibold text-indigo-900 text-xs">IMPORTAR VCARD / LINKEDIN</h5>
                          <p className="text-slate-500 text-[11px] mt-1">Asistente interactivo para contactos (.vcf, Connections.csv de LinkedIn o agenda móvil) con edición y resolución de duplicados.</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowImportAgendaModal(true)}
                          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold text-xs rounded-lg shadow-sm transition-colors cursor-pointer w-fit"
                        >
                          <Smartphone className="w-4 h-4 text-indigo-600" /> Abrir Importador
                        </button>
                      </div>

                      <div className="p-4 border border-slate-100 bg-slate-50/50 rounded-lg flex flex-col justify-between">
                        <div>
                          <h5 className="font-semibold text-slate-700 text-xs">PLANTILLA DE EJEMPLO</h5>
                          <p className="text-slate-500 text-[11px] mt-1">Descarga una plantilla vacía con los encabezados adecuados, datos de ejemplo e instrucciones para rellenar fácilmente.</p>
                        </div>
                        <button
                          onClick={downloadExcelTemplate}
                          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg shadow-sm transition-colors cursor-pointer w-fit"
                        >
                          <FileText className="w-4 h-4 text-slate-600" /> Descargar Plantilla
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Load Demo Dataset at Any Time */}
                  <div className="bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/70 border border-indigo-200/80 rounded-2xl p-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="p-3 bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-2xl shrink-0 mt-0.5">
                          <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-100 px-2.5 py-0.5 rounded-full border border-indigo-200">
                              Entorno de Pruebas
                            </span>
                          </div>
                          <h4 className="font-black text-slate-900 text-base mt-1">
                            Cargar Set de Datos de Prueba
                          </h4>
                          <p className="text-slate-600 text-xs mt-1 max-w-2xl leading-relaxed">
                            Carga en cualquier momento 6 proveedores, 9 contactos con organigrama y relaciones, 7 interacciones con pasos, 6 relaciones B2B y 6 documentos con <strong>fechas adaptadas al día de hoy</strong> para verlos al instante en el Calendario y Alertas (sin borrar tus registros propios).
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isLoadingDemo || Boolean(supervisedUid)}
                        onClick={handleLoadDemoDataset}
                        className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-98 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-900/10 hover:shadow-lg transition-all flex items-center gap-2 shrink-0 cursor-pointer self-start sm:self-center disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {isLoadingDemo ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                        <span>{isLoadingDemo ? 'Cargando datos...' : 'Cargar Datos de Prueba'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Duplicate Suppliers Detector & Merger */}
                  <DuplicateSuppliersPanel
                    empresas={empresas}
                    contactos={contactos}
                    documentos={documentos}
                    relaciones={relaciones}
                    onOpenEmpresa={(id) => handleOpenEmpresa(id)}
                    onMergeEmpresas={handleMergeEmpresas}
                    onDeleteEmpresa={async (id) => {
                      await deleteDoc(doc(db, getUserCollectionPath('empresas'), id));
                    }}
                    askConfirmation={(title, message, onConfirm, isDestructive, confirmLabel, cancelLabel) => {
                      setUnsavedDialogState({
                        isOpen: true,
                        title,
                        message,
                        onConfirm: async () => {
                          setUnsavedDialogState((prev) => ({ ...prev, isOpen: false }));
                          await onConfirm();
                        },
                        isDestructive,
                        confirmLabel,
                        cancelLabel,
                      });
                    }}
                  />

                  {/* Data Quality & Incomplete Records Audit */}
                  <DataQualityPanel
                    empresas={empresas}
                    contactos={contactos}
                    onOpenEmpresa={(id) => handleOpenEmpresa(id)}
                    onOpenContacto={(id) => handleOpenContacto(id)}
                  />

                  {/* Application Version & Changelog Card */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                            v{APP_VERSION_INFO.version}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            compilación {APP_VERSION_INFO.commitHash}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(APP_VERSION_INFO.buildDate).toLocaleDateString('es-ES', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                        <h4 className="font-bold text-slate-800 text-base mt-1.5">
                          Control de Versiones y Novedades
                        </h4>
                      </div>
                      {updateAvailable ? (
                        <button
                          type="button"
                          onClick={() => window.location.reload()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer shrink-0"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Actualizar a v{updateAvailable.version}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full self-start sm:self-center">
                          ✓ Versión actualizada
                        </span>
                      )}
                    </div>

                    <div className="mt-4 space-y-4">
                      {CHANGELOG.map((entry) => (
                        <div key={entry.version} className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-bold text-xs text-slate-800">
                              v{entry.version} — {entry.title}
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium">{entry.date}</span>
                          </div>
                          <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                            {entry.highlights.map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Danger Zone: Wipe Database */}
                  <div className="bg-rose-50/40 border-2 border-rose-200/80 rounded-2xl p-6 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="p-3 bg-rose-100 border border-rose-200 text-rose-700 rounded-2xl shrink-0 mt-0.5">
                          <Trash2 className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full border border-rose-200">
                              Zona Crítica
                            </span>
                          </div>
                          <h4 className="font-black text-rose-950 text-base mt-1">
                            Restablecer y Borrar Base de Datos Completa
                          </h4>
                          <p className="text-slate-600 text-xs mt-1 max-w-2xl leading-relaxed">
                            Elimina de manera permanente todos los proveedores ({empresas.length}), contactos ({contactos.length}), interacciones ({interacciones.length}), relaciones ({relaciones.length}) y documentos ({documentos.length}) guardados en tu cuenta. Esta operación está protegida por un sistema de <strong>triple validación de seguridad</strong> para prevenir borrados accidentales.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowWipeModal(true)}
                        className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-98 text-white font-bold text-xs rounded-xl shadow-md shadow-rose-900/10 hover:shadow-lg transition-all flex items-center gap-2 shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Borrar Base de Datos...</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'supervision' && (
                <SuperAdminPanel
                  currentUserId={user?.uid || ''}
                  currentAppUser={appUser || (user ? {
                    uid: user.uid,
                    email: user.email || '',
                    role: isSuperadminUser ? 'superadmin' : 'user',
                    status: 'approved',
                    createdAt: new Date().toISOString()
                  } : null)}
                  users={allAppUsers.length > 0 ? allAppUsers : (user ? [{
                    uid: user.uid,
                    email: user.email || '',
                    role: isSuperadminUser ? 'superadmin' : 'user',
                    status: 'approved',
                    createdAt: new Date().toISOString()
                  }] : [])}
                  allUsers={allAppUsers}
                  supervisedUid={supervisedUid}
                  onSetSupervisedUid={(targetUid) => {
                    setSupervisedUid(targetUid);
                    if (targetUid) setCurrentTab('empresas');
                  }}
                  onSuperviseUser={(targetUid) => {
                    setSupervisedUid(targetUid);
                    if (targetUid) setCurrentTab('empresas');
                  }}
                  onClearSupervision={() => setSupervisedUid(null)}
                  onUpdateUserStatus={handleUpdateUserStatus}
                  onUpdateStatus={handleUpdateUserStatus}
                  onUpdateUserRole={handleUpdateUserRole}
                  onUpdateRole={handleUpdateUserRole}
                  onAddUser={handleAddUser}
                  onDeleteUser={handleDeleteUser}
                  onUnblockAllEmails={handleUnblockAllEmails}
                  onRefreshUsers={async () => {
                    try {
                      const snap = await getDocs(collection(db, 'app_users'));
                      const list = snap.docs.map(d => ({ ...d.data(), uid: d.id } as AppUser));
                      setAllAppUsers(list);
                    } catch (e) {
                      console.warn('Notice refreshing app_users list:', e);
                    }
                  }}
                  totalEmpresasCount={empresas.length}
                  totalContactosCount={contactos.length}
                  totalInteraccionesCount={interacciones.length}
                />
              )}
            </div>
          </div>
        </main>

        {/* ─── 4. MOBILE BOTTOM NAVIGATION (Solo en pantallas < md) ─── */}
        <nav className="fixed bottom-0 inset-x-0 h-14 bg-slate-950/95 backdrop-blur-md border-t border-slate-800/80 flex items-center justify-around z-40 md:hidden px-2 shadow-2xl">
          <button
            onClick={() => handleNavClick('empresas')}
            className={`flex flex-col items-center justify-center flex-1 h-full text-[10px] font-bold cursor-pointer transition-colors ${currentTab === 'empresas' && !showCalendarModal && !showAlertsModal ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
              }`}
          >
            <div className="relative">
              <Building2 className="w-5 h-5 mb-0.5" />
              <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-slate-800 text-[8px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700">
                {empresas.length}
              </span>
            </div>
            <span>Empresas</span>
          </button>
          <button
            onClick={() => handleNavClick('contactos')}
            className={`flex flex-col items-center justify-center flex-1 h-full text-[10px] font-bold cursor-pointer transition-colors ${currentTab === 'contactos' && !showCalendarModal && !showAlertsModal ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
              }`}
          >
            <div className="relative">
              <Users className="w-5 h-5 mb-0.5" />
              <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-slate-800 text-[8px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700">
                {contactos.length}
              </span>
            </div>
            <span>Contactos</span>
          </button>
          <button
            onClick={handleCreateNav}
            className="w-10 h-10 rounded-full bg-indigo-600 active:bg-indigo-700 text-white flex items-center justify-center shadow-lg shadow-indigo-900/50 -mt-4 shrink-0 cursor-pointer"
            title="Nuevo Registro"
          >
            <Plus className="w-5 h-5" />
          </button>
          <button
            onClick={() => handleNavClick('interacciones')}
            className={`flex flex-col items-center justify-center flex-1 h-full text-[10px] font-bold cursor-pointer transition-colors ${currentTab === 'interacciones' && !showCalendarModal && !showAlertsModal ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
              }`}
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5 mb-0.5" />
              <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-slate-800 text-[8px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700">
                {interacciones.length}
              </span>
            </div>
            <span>Interac.</span>
          </button>
          <button
            onClick={() => handleNavClick('mapa')}
            className={`flex flex-col items-center justify-center flex-1 h-full text-[10px] font-bold cursor-pointer transition-colors ${currentTab === 'mapa' && !showCalendarModal && !showAlertsModal ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
              }`}
          >
            <div className="relative">
              <MapPin className="w-5 h-5 mb-0.5" />
              {totalEmpresasConMapa > 0 && (
                <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-slate-800 text-[8px] font-extrabold text-slate-300 flex items-center justify-center border border-slate-700">
                  {totalEmpresasConMapa}
                </span>
              )}
            </div>
            <span>Mapa</span>
          </button>
        </nav>
      </div>

      {/* Detail Overlay Modules */}
      <FichasModales
        activeFichaGuardRef={activeFichaGuardRef}
        selectedEmpresa={
          isCreatingEmpresa
            ? (creatingEmpresaInitial as Empresa || {
              id: '',
              nombre: '',
              tipo: 'fabricante',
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
              grupo: '',
              notas: '',
              tags: [],
              esTambien: [],
              unspscCodes: [],
              fecha_creacion: '',
            })
            : (empresas.find(e => e.id === selectedEmpId) || null)
        }
        selectedContacto={
          isCreatingContacto
            ? (creatingContactoInitial || { id: '', nombre: '', empresaId: '', cargo: '', reportaA: null, telefono: '', telefonosAdicionales: [], email: '', emailsAdicionales: [], linkedin: '', foto: '', notas: '', estado: 'activo', motivoInactivo: '', empresaDestinoId: '', empresaDestinoNombre: '', empresaConocido: [], empresasAnteriores: [], empresasAnterioresIds: [], intereses: [], relacionesPersonales: [], empresaIds: [], fecha_creacion: '' })
            : (contactos.find(c => c.id === selectedContId) || null)
        }
        selectedInteraccion={
          isCreatingInteraccion
            ? creatingInteraccionInitial
            : (interacciones.find(i => i.id === selectedInterId) || null)
        }
        onCloseEmpresa={handleCloseEmpresa}
        onCloseContacto={handleCloseContacto}
        onCloseInteraccion={handleCloseInteraccion}
        onOpenContacto={(id) => handleOpenContacto(id)}
        onOpenInteraccion={(id) => handleOpenInteraccion(id)}
        onOpenEmpresa={(id) => handleOpenEmpresa(id)}
        isCreatingEmpresa={isCreatingEmpresa}
        onCreateEmpresa={handleCreateEmpresa}
        onOpenCreateEmpresa={() => handleOpenCreateEmpresa()}
        isCreatingContacto={isCreatingContacto}
        onCreateContacto={handleCreateContacto}
        onOpenCreateContacto={(empId) => handleOpenCreateContacto(empId)}
        isCreatingInteraccion={isCreatingInteraccion}
        onCreateInteraccion={handleCreateInteraccion}
        allInteractionTags={availableInteraccionTags.map(t => t.name)}
        hasHistory={modalHistory.length > 0}
        empresas={empresas}
        contactos={contactos}
        interacciones={interacciones}
        documentos={documentos}
        relaciones={relaciones}
        onUpdateEmpresa={async (emp) => saveDocument('empresas', emp, emp.id)}
        onDeleteEmpresa={async (id) => deleteDocument('empresas', id)}
        onUpdateContacto={async (cont) => saveDocument('contactos', cont, cont.id)}
        onDeleteContacto={async (id) => deleteDocument('contactos', id)}
        onUpdateInteraccion={async (inter) => {
          await saveDocument('interacciones', inter, inter.id);
        }}
        onDeleteInteraccion={async (id) => deleteDocument('interacciones', id)}
        onAddRelacion={async (fId, dId, pref) => saveDocument('relaciones', { fabricanteId: fId, distribuidorId: dId, preferente: pref })}
        onAddEmpresaRapida={handleQuickAddEmpresa}
        onUpdateRelacion={async (rel) => saveDocument('relaciones', rel, rel.id)}
        onDeleteRelacion={async (id) => deleteDocument('relaciones', id)}
        onAddDocumento={async (eId, nom, url, cad) => saveDocument('documentos', { empresaId: eId, nombre: nom, url, fecha: new Date().toISOString(), fechaCaducidad: cad })}
        onDeleteDocumento={async (id) => deleteDocument('documentos', id)}
        onGeocodeManual={(id) => {
          const emp = empresas.find(e => e.id === id);
          if (emp) {
            setPinningEmpresa(emp);
          }
        }}
        onGeneratePDF={handleGenerateReportPDF}
        onGenerateContactoPDF={handleGenerateContactReportPDF}
        scores={scores}
      />

      <VoiceQuickCreateModal
        isOpen={showVoiceQuickModal}
        onClose={() => setShowVoiceQuickModal(false)}
        existingEmpresaTags={availableEmpresaTags.map((t) => t.name)}
        existingContactoTags={availableContactoTags.map((t) => t.name)}
        existingInteraccionTags={availableInteraccionTags.map((t) => t.name)}
        onResult={(result: VoiceQuickCreateResult) => {
          setShowVoiceQuickModal(false);
          if (result.entityType === 'empresa' && result.empresa) {
            const d = result.empresa;
            const validTipo: EmpresaTipo =
              d.tipo && ['fabricante', 'distribuidor', 'servicios', 'otros'].includes(d.tipo.toLowerCase())
                ? (d.tipo.toLowerCase() as EmpresaTipo)
                : 'fabricante';
            setCreatingEmpresaInitial({
              id: '',
              nombre: d.nombre || '',
              tipo: validTipo,
              estado: 'prospecto',
              nit: d.nit || '',
              formaJuridica: d.formaJuridica || '',
              direccion: d.direccion || '',
              cp: d.cp || '',
              ciudad: d.ciudad || '',
              provincia: d.provincia || '',
              pais: d.pais || 'España',
              telefono: d.telefono || '',
              email: d.email || '',
              web: d.web || '',
              cnae: d.cnae || '',
              iban: d.iban || '',
              plazoPago: d.plazoPago || '',
              grupo: '',
              notas: '',
              tags: Array.isArray(d.suggestedTags) ? d.suggestedTags : [],
              esTambien: [],
              unspscCodes: [],
              fecha_creacion: '',
            });
            setSelectedEmpId(null);
            setIsCreatingEmpresa(true);
            setExportNotice({ message: '🎙️ Borrador de empresa rellenado con IA. Revisa y guarda.' });
          } else if (result.entityType === 'contacto' && result.contacto) {
            const d = result.contacto;
            const empQuery = (d.empresaNombre || '').trim().toLowerCase();
            const matchedEmp = empQuery
              ? empresas.find(
                  (e) =>
                    e.nombre.toLowerCase().includes(empQuery) ||
                    empQuery.includes(e.nombre.toLowerCase())
                )
              : undefined;
            setCreatingContactoInitial({
              id: '',
              nombre: d.nombre || '',
              empresaId: matchedEmp?.id || '',
              cargo: d.cargo || '',
              reportaA: null,
              telefono: d.telefono || '',
              telefonosAdicionales: [],
              email: d.email || '',
              emailsAdicionales: [],
              linkedin: d.linkedin || '',
              foto: '',
              notas: d.notas || '',
              estado: 'activo',
              motivoInactivo: '',
              empresaDestinoId: '',
              empresaDestinoNombre: '',
              empresaConocido: [],
              empresasAnteriores: [],
              empresasAnterioresIds: [],
              intereses: [],
              relacionesPersonales: [],
              empresaIds: matchedEmp?.id ? [matchedEmp.id] : [],
              tags: Array.isArray(d.suggestedTags) ? d.suggestedTags : [],
              fecha_creacion: '',
            });
            setSelectedContactoId(null);
            setIsCreatingContacto(true);
            setExportNotice({
              message: matchedEmp
                ? `🎙️ Borrador de contacto vinculado a "${matchedEmp.nombre}". Revisa y guarda.`
                : '🎙️ Borrador de contacto rellenado con IA. Revisa y guarda.',
            });
          } else if (result.entityType === 'interaccion' && result.interaccion) {
            const d = result.interaccion;
            const cQuery = (d.contactoNombre || '').trim().toLowerCase();
            const eQuery = (d.empresaNombre || '').trim().toLowerCase();
            const matchedEmp = eQuery
              ? empresas.find(
                  (e) =>
                    e.nombre.toLowerCase().includes(eQuery) ||
                    eQuery.includes(e.nombre.toLowerCase())
                )
              : undefined;
            const matchedContacto =
              contactos.find((c) => {
                const nameMatch =
                  cQuery &&
                  (c.nombre.toLowerCase().includes(cQuery) ||
                    cQuery.includes(c.nombre.toLowerCase()));
                if (matchedEmp) {
                  return (
                    nameMatch &&
                    (c.empresaId === matchedEmp.id || (c.empresaIds || []).includes(matchedEmp.id))
                  );
                }
                return nameMatch;
              }) || (matchedEmp ? contactos.find((c) => c.empresaId === matchedEmp.id) : undefined);

            const today = new Date().toISOString().slice(0, 10);
            setCreatingInteraccionInitial({
              id: '',
              asunto: d.asunto || '',
              tipo:
                d.tipo && ['reunion', 'llamada', 'email', 'feria'].includes(d.tipo)
                  ? d.tipo
                  : 'reunion',
              fecha: d.fecha || today,
              estado: d.estado === 'completada' ? 'completada' : 'pendiente',
              fechaLimite: d.fechaLimite || '',
              lugar: d.lugar || '',
              contactoIds: matchedContacto ? [matchedContacto.id] : [],
              pasos: Array.isArray(d.pasos)
                ? d.pasos
                    .filter((p) => p?.texto?.trim())
                    .map((p) => ({
                      texto: p.texto.trim(),
                      fecha: p.fecha || d.fecha || today,
                      completado: Boolean(p.completado),
                    }))
                : [],
              tags: Array.isArray(d.suggestedTags) ? d.suggestedTags : [],
              descripcion: d.descripcion || '',
              resolucion: d.resolucion || '',
              fecha_creacion: '',
            });
            setSelectedInterId(null);
            setIsCreatingInteraccion(true);
            setExportNotice({ message: '🎙️ Borrador de interacción rellenado con IA. Revisa y guarda.' });
          }
        }}
      />

      {/* Calendar Modal Overlay */}
      {showCalendarModal && (
        <div
          className="fixed inset-0 md:left-16 bg-slate-900/35 backdrop-blur-[2px] z-50 flex overflow-hidden transition-opacity duration-300"
          onClick={() => setShowCalendarModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full h-full bg-white shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-transform duration-300"
          >
            {/* Header */}
            <div className="px-5 py-3 bg-indigo-600 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/50 flex items-center justify-center text-white shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-white leading-tight">Calendario de Interacciones</h3>
                  <p className="text-[11px] text-indigo-100 font-medium">Reuniones, pasos y compromisos con tus proveedores</p>
                </div>
              </div>
              <button
                onClick={() => setShowCalendarModal(false)}
                className="p-1.5 text-indigo-100 hover:text-white rounded-lg hover:bg-indigo-700 transition-colors cursor-pointer border-0 outline-none"
                title="Cerrar calendario"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content - full viewport height container without outer scrollbars */}
            <div className="p-2 sm:p-3 flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-50/50">
              <CustomCalendar
                interacciones={interacciones}
                contactos={contactos}
                empresas={empresas}
                onEventClick={(id) => {
                  handleOpenInteraccion(id);
                  setShowCalendarModal(false);
                }}
                onContactClick={(id) => {
                  handleOpenContacto(id);
                  setShowCalendarModal(false);
                }}
              />
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
              <span className="text-[11px] text-slate-400">Presiona ESC o haz clic en Cerrar para salir</span>
              <button
                onClick={() => setShowCalendarModal(false)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors cursor-pointer text-xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alerts Modal Overlay */}
      {showAlertsModal && (
        <div
          className="fixed inset-0 md:left-16 bg-slate-900/35 backdrop-blur-[2px] z-50 flex overflow-hidden transition-opacity duration-300"
          onClick={() => setShowAlertsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full h-full bg-white shadow-2xl flex flex-col border-l border-slate-200 overflow-hidden transition-transform duration-300"
          >
            {/* Header */}
            <div className="px-5 py-3.5 bg-amber-600 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/60 flex items-center justify-center text-white shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-white leading-tight">Alertas de Atención Pendiente</h3>
                  <p className="text-xs text-amber-100 font-medium">Revisa las tareas vencidas, documentos próximos a caducar y proveedores inactivos</p>
                </div>
              </div>
              <button
                onClick={() => setShowAlertsModal(false)}
                className="p-1.5 text-amber-100 hover:text-white rounded-lg hover:bg-amber-700 transition-colors cursor-pointer border-0 outline-none"
                title="Cerrar alertas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 sm:p-6 space-y-6 flex-1 min-h-0 overflow-y-auto">
              {overdueInteractions.length === 0 && expiringDocs.length === 0 && inactiveCompanies.length === 0 ? (
                <div className="text-center py-10 space-y-3">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-3xl">
                    ✓
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm">¡Todo al día!</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">No hay interacciones vencidas, documentos por caducar ni proveedores inactivos detectados.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Overdue Interactions */}
                  {overdueInteractions.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-rose-600 uppercase tracking-wider flex items-center gap-1.5 border-b border-rose-100 pb-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse"></span>
                        Reuniones y Tareas Vencidas ({overdueInteractions.length})
                      </h4>
                      <div className="space-y-2">
                        {overdueInteractions.map(inter => {
                          const ids = inter.contactoIds?.length ? inter.contactoIds : (inter.contactoId ? [inter.contactoId] : []);
                          const conts = ids.map(cid => contactos.find(c => c.id === cid)).filter(Boolean);
                          const empName = conts.length > 0 ? empresas.find(e => e.id === conts[0].empresaId)?.nombre || 'Empresa' : 'Empresa';
                          const contactNames = conts.map(c => c.nombre).join(', ') || 'Sin contactos';

                          return (
                            <div
                              key={inter.id}
                              className="bg-rose-50/40 border border-rose-100 hover:border-rose-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-rose-950">{inter.asunto}</span>
                                  <span className="text-[10px] bg-rose-100 text-rose-700 px-2 py-0.5 rounded font-mono font-semibold uppercase">
                                    Vencido
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Proveedor: <strong className="text-slate-700">{empName}</strong> • Contacto: <span className="text-slate-600">{contactNames}</span>
                                </p>
                                <div className="flex items-center gap-3 text-[10px] text-slate-400">
                                  <span>Fecha prevista: <strong className="text-slate-500">{inter.fecha}</strong></span>
                                  {inter.fechaLimite && (
                                    <span className="text-rose-600 font-semibold">Límite: {inter.fechaLimite}</span>
                                  )}
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  handleOpenInteraccion(inter.id!);
                                  setShowAlertsModal(false);
                                }}
                                className="self-start sm:self-center bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 hover:border-rose-300 font-bold text-xs px-3.5 py-2 rounded-lg shadow-sm flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                              >
                                Resolver <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Expiring Docs */}
                  {expiringDocs.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-amber-600 uppercase tracking-wider flex items-center gap-1.5 border-b border-amber-100 pb-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                        Documentos por Caducar / Caducados ({expiringDocs.length})
                      </h4>
                      <div className="space-y-2">
                        {expiringDocs.map(({ doc: d, companyName, dias }) => {
                          const isExpired = dias <= 0;
                          return (
                            <div
                              key={d.id}
                              className="bg-amber-50/40 border border-amber-100 hover:border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-amber-950">{d.nombre}</span>
                                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded font-mono uppercase ${isExpired ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                                    }`}>
                                    {isExpired ? `Caducado hace ${Math.abs(dias)}d` : `Caduca en ${dias} días`}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Proveedor: <strong className="text-slate-700">{companyName}</strong>
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  Fecha de caducidad: <strong className="text-slate-500">{d.fechaCaducidad}</strong>
                                </p>
                              </div>
                              <button
                                onClick={() => {
                                  handleOpenEmpresa(d.empresaId);
                                  setShowAlertsModal(false);
                                }}
                                className="self-start sm:self-center bg-white hover:bg-amber-50 text-amber-700 border border-amber-200 hover:border-amber-300 font-bold text-xs px-3.5 py-2 rounded-lg shadow-sm flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                              >
                                Ver Ficha <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Inactive Companies */}
                  {inactiveCompanies.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-500"></span>
                        Proveedores Sin Interacción Reciente (&gt;90 días) ({inactiveCompanies.length})
                      </h4>
                      <div className="space-y-2">
                        {inactiveCompanies.map(({ emp, dias }) => (
                          <div
                            key={emp.id}
                            className="bg-slate-50 border border-slate-200/85 hover:border-slate-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-800">{emp.nombre}</span>
                                <span className="text-[10px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded font-mono font-semibold uppercase">
                                  {emp.tipo}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Último contacto: {dias ? <strong className="text-slate-600">Hace {dias} días</strong> : <strong className="text-rose-600">Nunca</strong>}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                Estado: <span className="capitalize text-slate-500">{emp.estado}</span>
                              </p>
                            </div>
                            <button
                              onClick={() => {
                                handleOpenEmpresa(emp.id!);
                                setShowAlertsModal(false);
                              }}
                              className="self-start sm:self-center bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 hover:border-slate-300 font-bold text-xs px-3.5 py-2 rounded-lg shadow-sm flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
                            >
                              Ver Ficha <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0 text-xs">
              <span className="text-slate-500 font-medium">
                Total alertas activas: <strong>{overdueInteractions.length + expiringDocs.length + inactiveCompanies.length}</strong>
              </span>
              <button
                onClick={() => setShowAlertsModal(false)}
                className="px-4 py-1.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-100 transition-colors shadow-2xs cursor-pointer text-xs"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Search Modal overlay */}
      {showSearchModal && (
        <div className="fixed inset-0 md:left-16 bg-slate-900/60 backdrop-blur-sm z-50 flex items-start justify-center pt-3 sm:pt-[10vh] px-3 sm:px-4">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh]">
            {/* Search Header */}
            <div className="p-3.5 sm:p-4 bg-slate-50 border-b border-slate-100 flex items-center gap-2.5 sm:gap-3">
              <Search className="w-5 h-5 text-indigo-500 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Escribe para buscar proveedores, contactos o interacciones..."
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                className="w-full bg-transparent text-slate-800 outline-none placeholder-slate-400 text-xs sm:text-sm font-medium"
              />
              {globalSearch && (
                <button
                  onClick={() => setGlobalSearch('')}
                  className="text-xs text-slate-400 hover:text-slate-600 bg-slate-200/50 hover:bg-slate-200 px-2 py-1 rounded cursor-pointer shrink-0"
                >
                  Limpiar
                </button>
              )}
              <button
                onClick={() => {
                  setShowSearchModal(false);
                  setGlobalSearch('');
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/40 transition-colors cursor-pointer shrink-0"
                title="Cerrar buscador"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Results Area */}
            <div className="p-4 sm:p-5 max-h-[75vh] sm:max-h-[60vh] overflow-y-auto space-y-5 sm:space-y-6">
              {!globalSearch.trim() ? (
                <div className="text-center py-8 text-slate-400 space-y-2">
                  <div className="text-4xl">🔍</div>
                  <p className="text-xs font-medium">Introduce un término de búsqueda para comenzar.</p>
                  <p className="text-[10px] text-slate-300">Busca por nombre de empresa, cargo de contacto, asunto de reunión, etiquetas, etc.</p>
                </div>
              ) : (
                (() => {
                  const results = searchResults;
                  const hasEmpresas = results && results.empresas.length > 0;
                  const hasContactos = results && results.contactos.length > 0;
                  const hasInteracciones = results && results.interacciones.length > 0;
                  const totalResults = (results?.empresas.length || 0) + (results?.contactos.length || 0) + (results?.interacciones.length || 0);

                  if (totalResults === 0) {
                    return (
                      <div className="text-center py-8 text-slate-400 space-y-2">
                        <div className="text-3xl">😞</div>
                        <p className="text-xs font-bold text-slate-500">No se encontraron resultados para "{globalSearch}"</p>
                        <p className="text-[10px] text-slate-400">Intenta buscar con palabras más generales o revisa la ortografía.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-5">
                      {/* Empresas / Proveedores Category */}
                      {hasEmpresas && (
                        <div>
                          <h4 className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-slate-100 pb-1">
                            <Building2 className="w-3.5 h-3.5" /> Proveedores ({results.empresas.length})
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {results.empresas.map(emp => (
                              <div
                                key={emp.id}
                                onClick={() => {
                                  handleOpenEmpresa(emp.id!, { clearHistory: true });
                                  setShowSearchModal(false);
                                  setGlobalSearch('');
                                }}
                                className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/20 cursor-pointer transition-all"
                              >
                                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 shrink-0 font-bold text-xs uppercase">
                                  {emp.nombre.slice(0, 2)}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-800 truncate">{emp.nombre}</p>
                                  <div className="flex gap-1 mt-0.5">
                                    <span className="text-[9px] bg-slate-100 text-slate-500 px-1 py-0.5 rounded capitalize">
                                      {emp.tipo}
                                    </span>
                                    {emp.tags?.slice(0, 2).map((t, i) => (
                                      <span key={i} className="text-[9px] bg-indigo-50 text-indigo-600 px-1 py-0.5 rounded">
                                        {t}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Contactos Category */}
                      {hasContactos && (
                        <div>
                          <h4 className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-slate-100 pb-1">
                            <Users className="w-3.5 h-3.5" /> Contactos ({results.contactos.length})
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {results.contactos.map(cont => {
                              const empName = empresas.find(e => e.id === cont.empresaId)?.nombre || 'Sin empresa';
                              return (
                                <div
                                  key={cont.id}
                                  onClick={() => {
                                    handleOpenContacto(cont.id!, { clearHistory: true });
                                    setShowSearchModal(false);
                                    setGlobalSearch('');
                                  }}
                                  className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/20 cursor-pointer transition-all"
                                >
                                  <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-indigo-600 shrink-0 font-bold text-xs uppercase">
                                    {cont.nombre.slice(0, 2)}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 truncate">{cont.nombre}</p>
                                    <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                      {cont.cargo || 'Sin cargo'} en <strong className="text-slate-600 font-medium">{empName}</strong>
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Interacciones Category */}
                      {hasInteracciones && (
                        <div>
                          <h4 className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider mb-2 flex items-center gap-1.5 border-b border-slate-100 pb-1">
                            <MessageSquare className="w-3.5 h-3.5" /> Interacciones ({results.interacciones.length})
                          </h4>
                          <div className="space-y-1.5">
                            {results.interacciones.map(inter => (
                              <div
                                key={inter.id}
                                onClick={() => {
                                  handleOpenInteraccion(inter.id!, { clearHistory: true });
                                  setShowSearchModal(false);
                                  setGlobalSearch('');
                                }}
                                className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/20 cursor-pointer transition-all"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="text-xs">
                                    {inter.tipo === 'reunion' ? '🤝' : inter.tipo === 'videollamada' ? '📹' : inter.tipo === 'llamada' ? '📞' : inter.tipo === 'email' ? '✉️' : inter.tipo === 'visita' ? '🚶' : inter.tipo === 'feria' ? '🏢' : '📌'}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 truncate">{inter.asunto}</p>
                                    <p className="text-[10px] text-slate-400 truncate mt-0.5">{inter.descripcion || 'Sin descripción'}</p>
                                  </div>
                                </div>
                                <span className="text-[9px] text-slate-400 font-mono shrink-0 bg-slate-50 border border-slate-100 px-1.5 py-0.5 rounded">
                                  {inter.fecha}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              )}
            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-100 text-right text-[10px] text-slate-400">
              Presiona <span className="bg-white border border-slate-200 px-1.5 py-0.5 rounded font-mono shadow-sm">ESC</span> o haz clic en la X para salir.
            </div>
          </div>
        </div>
      )}


      {/* Manual Pin Location Map Modal */}
      {pinningEmpresa && (
        <PinLocationMapModal
          empresa={pinningEmpresa}
          onCancel={() => setPinningEmpresa(null)}
          onConfirm={async (lat, lon) => {
            const updatedEmp = { ...pinningEmpresa, _lat: lat, _lon: lon, _manual: true };
            await saveDocument('empresas', updatedEmp, pinningEmpresa.id);
            setPinningEmpresa(null);
          }}
        />
      )}

      {/* Excel Import Progress Overlay */}
      {isImporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 max-w-md w-full text-center">
            <div className="w-12 h-12 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-4 text-indigo-600">
              <RefreshCw className="w-6 h-6 animate-spin" />
            </div>
            <h3 className="font-extrabold text-slate-800 text-base">Importando datos desde Excel...</h3>
            <p className="text-slate-500 text-xs mt-1">
              {importProgress?.message || 'Procesando registros, por favor espere...'}
            </p>
            {importProgress && importProgress.total > 0 && (
              <div className="mt-4">
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-2 transition-all duration-200 rounded-full"
                    style={{ width: `${Math.min(100, Math.round((importProgress.current / importProgress.total) * 100))}%` }}
                  />
                </div>
                <p className="text-[11px] font-bold text-slate-400 mt-2">
                  {importProgress.current} de {importProgress.total} registros
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Excel Import Result Modal */}
      {importResultModal?.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 max-w-md w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${importResultModal.isSuccess ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                {importResultModal.isSuccess ? <CheckCircle2 className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
              </div>
              <div>
                <h3 className="font-extrabold text-slate-800 text-base">{importResultModal.title}</h3>
                <p className="text-slate-500 text-xs">{importResultModal.message}</p>
              </div>
            </div>

            {importResultModal.details && importResultModal.details.length > 0 && (
              <div className="my-4 p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5 text-xs text-slate-600">
                {importResultModal.details.map((detail, idx) => (
                  <p key={idx} className="font-medium">{detail}</p>
                ))}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportResultModal(null)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-100 transition-all cursor-pointer"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wipe Database Modal with Triple Validation */}
      <AiConfigModal
        isOpen={showAiConfigModal}
        onClose={() => setShowAiConfigModal(false)}
        userUid={user?.uid}
        onConfigSaved={() => setHasGeminiKey(Boolean((localStorage.getItem('gemini_api_key') || '').trim()))}
      />

      <WipeDatabaseModal
        isOpen={showWipeModal}
        onClose={() => setShowWipeModal(false)}
        userEmail={user?.email}
        counts={{
          empresas: empresas.length,
          contactos: contactos.length,
          interacciones: interacciones.length,
          relaciones: relaciones.length,
          documentos: documentos.length,
        }}
        onExportExcel={handleExportExcel}
        onConfirmWipe={handleWipeDatabase}
      />

      {/* Import Agenda Modal */}
      {showImportAgendaModal && (
        <ImportAgendaModal
          isOpen={showImportAgendaModal}
          onClose={() => setShowImportAgendaModal(false)}
          empresas={empresas}
          existingContactos={contactos}
          onImport={handleImportAgendaContacts}
          onAddEmpresaRapida={handleQuickAddEmpresa}
        />
      )}

      {/* Diálogo global de confirmación de cambios sin guardar */}
      <ConfirmDialog
        state={unsavedDialogState}
        onClose={() => setUnsavedDialogState((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Toast Notice for Export */}
      {exportNotice && (
        <div className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center justify-between gap-3 px-4 py-3 rounded-xl shadow-xl border text-xs font-bold transition-all animate-in slide-in-from-bottom duration-200 ${exportNotice.isError ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-900 border-slate-800 text-white'
          }`}>
          <div className="flex items-center gap-2.5 min-w-0">
            {exportNotice.isError ? <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            <span className="truncate">{exportNotice.message}</span>
          </div>
          <button type="button" onClick={() => setExportNotice(null)} className="ml-2 text-slate-400 hover:text-white font-bold shrink-0">✕</button>
        </div>
      )}
    </div>
  );
}
