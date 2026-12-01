/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Users, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Search, 
  Crown, 
  Eye, 
  EyeOff,
  UserCheck, 
  UserX, 
  AlertTriangle,
  RefreshCw,
  Mail,
  Calendar,
  Plus,
  Trash2,
  X,
  Copy,
  Check,
  Send,
  ExternalLink,
  Settings
} from 'lucide-react';
import { AppUser } from '../types';
import {
  DEFAULT_EMAIL_SECRET,
  SUPERADMIN_EMAIL,
  getAppsScriptTemplate,
  getEmailServiceConfig,
  saveEmailServiceConfig,
  sendTestEmail,
} from '../services/emailService';

export interface SuperAdminPanelProps {
  currentUserId?: string;
  currentAppUser?: AppUser | null;
  users?: AppUser[];
  allUsers?: AppUser[];
  supervisedUid?: string | null;
  onSetSupervisedUid?: (uid: string | null) => void;
  onSuperviseUser?: (uid: string | null) => void;
  onClearSupervision?: () => void;
  onUpdateUserStatus?: (uid: string, status: 'approved' | 'rejected') => Promise<void>;
  onUpdateStatus?: (uid: string, status: 'approved' | 'rejected') => Promise<void>;
  onUpdateUserRole?: (uid: string, role: 'superadmin' | 'user') => Promise<void>;
  onUpdateRole?: (uid: string, role: 'superadmin' | 'user') => Promise<void>;
  onAddUser?: (email: string, role: 'superadmin' | 'user', status: 'approved' | 'pending') => Promise<void>;
  onDeleteUser?: (uid: string) => Promise<void>;
  onUnblockAllEmails?: () => Promise<void>;
  onRefreshUsers?: () => void;
  totalEmpresasCount?: number;
  totalContactosCount?: number;
  totalInteraccionesCount?: number;
}

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = (props) => {
  const currentUserId = props.currentUserId || props.currentAppUser?.uid || '';
  const usersProp = props.users || props.allUsers || [];
  const safeUsers: AppUser[] = Array.isArray(usersProp) ? usersProp : [];
  const supervisedUid = props.supervisedUid || null;
  
  const handleSetSupervisedUid = (uid: string | null) => {
    if (props.onSetSupervisedUid) props.onSetSupervisedUid(uid);
    else if (props.onSuperviseUser && uid) props.onSuperviseUser(uid);
    else if (props.onClearSupervision && !uid) props.onClearSupervision();
  };

  const handleUpdateStatus = props.onUpdateUserStatus || props.onUpdateStatus || (async () => {});
  const handleUpdateRole = props.onUpdateUserRole || props.onUpdateRole || (async () => {});
  const handleRefresh = props.onRefreshUsers || (() => {});
  const handleAddUser = props.onAddUser;

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [actionLoadingUid, setActionLoadingUid] = useState<string | null>(null);

  // Modal para añadir usuario manualmente
  const [showAddModal, setShowAddModal] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'superadmin' | 'user'>('user');
  const [newStatus, setNewStatus] = useState<'approved' | 'pending'>('approved');
  const [isSavingUser, setIsSavingUser] = useState(false);

  // Modal y estado para Servicio de Correo (Google Apps Script / Gmail)
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailWebhookUrl, setEmailWebhookUrl] = useState('');
  const [emailSecret, setEmailSecret] = useState(DEFAULT_EMAIL_SECRET);
  const [isEmailConfigured, setIsEmailConfigured] = useState(false);
  const [isSavingEmailCfg, setIsSavingEmailCfg] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [emailCfgNotice, setEmailCfgNotice] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    getEmailServiceConfig().then((cfg) => {
      setEmailWebhookUrl(cfg.webhookUrl || '');
      setEmailSecret(cfg.secret || DEFAULT_EMAIL_SECRET);
      setIsEmailConfigured(Boolean(cfg.webhookUrl));
    });
  }, []);

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(getAppsScriptTemplate(emailSecret || DEFAULT_EMAIL_SECRET));
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      setEmailCfgNotice({
        text: 'No se pudo copiar automáticamente. Puedes encontrar el archivo en google-apps-script-mailer.gs.',
        type: 'error',
      });
    }
  };

  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEmailCfg(true);
    setEmailCfgNotice(null);
    try {
      const cleanUrl = emailWebhookUrl.trim();
      if (cleanUrl && !cleanUrl.startsWith('https://script.google.com/')) {
        setEmailCfgNotice({
          text: 'La URL debe empezar por https://script.google.com/macros/s/.../exec',
          type: 'error',
        });
        return;
      }
      const res = await saveEmailServiceConfig(
        cleanUrl,
        emailSecret.trim() || DEFAULT_EMAIL_SECRET,
        props.currentAppUser?.email || SUPERADMIN_EMAIL
      );
      setIsEmailConfigured(Boolean(cleanUrl));
      if (res.savedToFirestore) {
        setEmailCfgNotice({
          text: cleanUrl
            ? '✓ Configuración guardada en la nube. Pulsa «Enviar correo de prueba» para verificar que llegan los emails.'
            : 'Configuración de correo vaciada.',
          type: 'success',
        });
      } else {
        setEmailCfgNotice({
          text: `⚠️ Guardado localmente, pero Firestore rechazó escribir en app_config/email_service (${res.error}). Asegúrate de haber publicado firestore.rules en la Consola de Firebase.`,
          type: 'error',
        });
      }
    } finally {
      setIsSavingEmailCfg(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!emailWebhookUrl.trim()) {
      setEmailCfgNotice({ text: 'Pega primero la URL de Google Apps Script y guárdala.', type: 'error' });
      return;
    }
    setIsTestingEmail(true);
    setEmailCfgNotice(null);
    try {
      const res = await sendTestEmail(
        props.currentAppUser?.email || SUPERADMIN_EMAIL,
        emailWebhookUrl.trim(),
        emailSecret.trim() || DEFAULT_EMAIL_SECRET
      );
      if (res.ok) {
        setEmailCfgNotice({
          text: `✓ ¡Correo de prueba enviado con éxito a ${props.currentAppUser?.email || SUPERADMIN_EMAIL}! Revisa tu bandeja de entrada.`,
          type: 'success',
        });
      } else {
        setEmailCfgNotice({
          text: `⚠️ Error al enviar prueba: ${res.error || 'Error desconocido'}`,
          type: 'error',
        });
      }
    } finally {
      setIsTestingEmail(false);
    }
  };

  // Si safeUsers está vacío pero conocemos al usuario actual, mostrar al menos al usuario actual
  const effectiveUsers: AppUser[] = safeUsers.length > 0 
    ? safeUsers 
    : props.currentAppUser 
    ? [props.currentAppUser] 
    : [];

  const pendingCount = effectiveUsers.filter(u => u && u.status === 'pending').length;
  const approvedCount = effectiveUsers.filter(u => u && u.status === 'approved').length;
  const rejectedCount = effectiveUsers.filter(u => u && u.status === 'rejected').length;

  const filteredUsers = effectiveUsers.filter(u => {
    if (!u) return false;
    if (filterStatus !== 'all' && u.status !== filterStatus) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (u.email || '').toLowerCase().includes(q) || ((u.displayName || '').toLowerCase().includes(q));
  });

  const handleStatusChange = async (uid: string, newStatus: 'approved' | 'rejected') => {
    setActionLoadingUid(uid);
    try {
      await handleUpdateStatus(uid, newStatus);
    } finally {
      setActionLoadingUid(null);
    }
  };

  const handleRoleChange = async (uid: string, newRole: 'superadmin' | 'user') => {
    setActionLoadingUid(uid);
    try {
      await handleUpdateRole(uid, newRole);
    } finally {
      setActionLoadingUid(null);
    }
  };

  const supervisedUser = effectiveUsers.find(u => u && u.uid === supervisedUid);

  return (
    <div className="space-y-6">
      {/* Cabecera del Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-3xl shadow-lg border border-slate-800">
        <div className="flex items-center gap-3.5">
          <div className="p-3 bg-indigo-500/20 text-indigo-400 border border-indigo-400/30 rounded-2xl">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white">Panel de Supervisión y Administración</h2>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                👑 Superusuario
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Control de acceso global, validación de nuevos usuarios y supervisión de datos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
          <button
            type="button"
            onClick={() => {
              setEmailCfgNotice(null);
              setShowEmailModal(true);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer border ${
              isEmailConfigured
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/40'
                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/50 animate-pulse'
            }`}
            title="Configurar el envío real de correos vía Google Apps Script (Gmail)"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>{isEmailConfigured ? '✓ Correo Gmail activo' : 'Configurar Correo'}</span>
          </button>

          {handleAddUser && (
            <button
              type="button"
              onClick={() => {
                setNewEmail('');
                setNewRole('user');
                setNewStatus('approved');
                setShowAddModal(true);
              }}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir Usuario</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            className="px-3.5 py-2 bg-indigo-900/60 hover:bg-indigo-800/80 text-indigo-200 border border-indigo-700/50 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualizar Lista</span>
          </button>
        </div>
      </div>

      {/* Banner de Solicitudes Pendientes para el Superadmin */}
      {pendingCount > 0 && (
        <div className="p-4 bg-gradient-to-r from-amber-500/15 via-amber-50 to-orange-50 border-2 border-amber-400 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shadow-xs shrink-0 animate-bounce">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-amber-950 text-sm">
                Tienes {pendingCount} {pendingCount === 1 ? 'cuenta pendiente' : 'cuentas pendientes'} de aprobación
              </p>
              <p className="text-xs text-amber-900/80 mt-0.5">
                Los nuevos usuarios deben verificar su dirección de correo electrónico y ser activados por ti antes de poder acceder al sistema.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFilterStatus('pending')}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <Clock className="w-4 h-4" />
            <span>Ver solo pendientes ({pendingCount})</span>
          </button>
        </div>
      )}

      {/* Banner de Modo Supervisión si está activo */}
      {supervisedUid && supervisedUser && (
        <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-pulse">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 text-amber-800 rounded-xl">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-amber-950 text-sm">
                Modo Supervisión Activo sobre: <span className="underline">{supervisedUser.email}</span>
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Estás visualizando las empresas, contactos e interacciones de este usuario para su supervisión.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleSetSupervisedUid(null)}
            className="px-4 py-2 bg-amber-900 text-white rounded-xl text-xs font-bold hover:bg-amber-950 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <EyeOff className="w-4 h-4" />
            <span>Volver a mis datos personales</span>
          </button>
        </div>
      )}

      {/* Tarjetas de Métricas de Usuarios */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-slate-400" /> Total Usuarios
          </span>
          <p className="text-2xl font-extrabold text-slate-900">{effectiveUsers.length}</p>
        </div>

        <div className={`p-4 rounded-2xl border transition-all ${
          pendingCount > 0 
            ? 'bg-amber-50/70 border-amber-300 text-amber-900 ring-2 ring-amber-200/50' 
            : 'bg-white border-slate-200 text-slate-700'
        }`}>
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600" /> Pendientes
          </span>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-extrabold text-amber-950">{pendingCount}</p>
            {pendingCount > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-200 text-amber-900 animate-bounce">
                ¡Requiere acción!
              </span>
            )}
          </div>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Aprobados
          </span>
          <p className="text-2xl font-extrabold text-slate-900">{approvedCount}</p>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-rose-600 uppercase tracking-wider flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5 text-rose-500" /> Rechazados
          </span>
          <div className="flex items-center justify-between gap-2">
            <p className="text-2xl font-extrabold text-slate-900">{rejectedCount}</p>
            {rejectedCount > 0 && props.onUnblockAllEmails && (
              <button
                type="button"
                onClick={() => props.onUnblockAllEmails!()}
                className="px-2 py-1 text-[10px] font-bold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                title="Rehabilitar todos los correos rechazados o bloqueados"
              >
                Desbloquear todos
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Controles de búsqueda y filtrado de usuarios */}
      <div className="bg-white p-4 border border-slate-200 rounded-2xl shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full sm:w-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por email de usuario..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold w-full sm:w-auto justify-between sm:justify-start">
            {[
              { id: 'all', label: `Todos (${effectiveUsers.length})` },
              { id: 'pending', label: `Pendientes (${pendingCount})`, badge: pendingCount > 0 },
              { id: 'approved', label: `Aprobados (${approvedCount})` },
              { id: 'rejected', label: `Rechazados (${rejectedCount})` },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  filterStatus === tab.id
                    ? 'bg-white text-indigo-700 shadow-2xs font-extrabold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de Usuarios */}
        <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No se encontraron usuarios para los criterios seleccionados.
            </div>
          ) : (
            filteredUsers.map(u => {
              const isCurrentUser = u.uid === currentUserId;
              const isPrimarySuperadmin = u.email.toLowerCase() === 'antoniomartin@gmail.com';
              const isBeingSupervised = u.uid === supervisedUid;
              const isLoading = actionLoadingUid === u.uid;

              return (
                <div
                  key={u.uid}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isBeingSupervised ? 'bg-amber-50/40' : 'hover:bg-slate-50/60'
                  }`}
                >
                  {/* Datos del usuario */}
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      u.role === 'superadmin' || isPrimarySuperadmin
                        ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}>
                      {u.role === 'superadmin' || isPrimarySuperadmin ? '👑' : u.email.slice(0, 2).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                          {u.email}
                        </span>
                        {isCurrentUser && (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            Tú
                          </span>
                        )}
                        {(u.role === 'superadmin' || isPrimarySuperadmin) && (
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                            {isPrimarySuperadmin ? 'Superadmin Principal' : 'Superadmin'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1 flex-wrap">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          Registro: {new Date(u.createdAt).toLocaleDateString('es-ES')}
                        </span>
                        <span className={`flex items-center gap-1 font-semibold ${
                          u.emailVerified || isPrimarySuperadmin
                            ? 'text-emerald-600'
                            : 'text-amber-600'
                        }`}>
                          <Mail className="w-3 h-3" />
                          {u.emailVerified || isPrimarySuperadmin ? 'Email verificado' : 'Email pendiente de validación'}
                        </span>
                        <span>UID: {u.uid.slice(0, 8)}...</span>
                      </div>
                    </div>
                  </div>

                  {/* Estado y Acciones de gestión */}
                  <div className="flex items-center gap-2 flex-wrap self-end sm:self-center">
                    {/* Badge de estado actual */}
                    <span className={`px-2.5 py-1 text-xs font-bold rounded-xl border ${
                      u.status === 'approved' || isPrimarySuperadmin
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : u.status === 'pending'
                        ? 'bg-amber-50 text-amber-800 border-amber-300 animate-pulse'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      {u.status === 'approved' || isPrimarySuperadmin ? '✓ Aprobado' : u.status === 'pending' ? '⏳ Pendiente' : '✕ Rechazado'}
                    </span>

                    {/* Botón para cambiar estado: Aprobar */}
                    {u.status !== 'approved' && !isPrimarySuperadmin && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(u.uid, 'approved')}
                        disabled={isLoading}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center gap-1"
                        title="Aprobar usuario para que pueda acceder a la aplicación"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Aprobar</span>
                      </button>
                    )}

                    {/* Botón para cambiar estado: Rechazar / Suspender */}
                    {u.status === 'approved' && !isCurrentUser && !isPrimarySuperadmin && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(u.uid, 'rejected')}
                        disabled={isLoading}
                        className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                        title="Suspender acceso a este usuario"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Suspender</span>
                      </button>
                    )}

                    {/* Botón para cambiar rol a superadmin */}
                    {!isCurrentUser && !isPrimarySuperadmin && (
                      <button
                        type="button"
                        onClick={() => handleRoleChange(u.uid, u.role === 'superadmin' ? 'user' : 'superadmin')}
                        disabled={isLoading}
                        className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        title={u.role === 'superadmin' ? 'Quitar rol de superadmin' : 'Hacer superadministrador'}
                      >
                        <Crown className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Botón para eliminar usuario permanentemente */}
                    {!isCurrentUser && !isPrimarySuperadmin && props.onDeleteUser && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (window.confirm(`¿Estás seguro de que deseas eliminar permanentemente a ${u.email} del panel de supervisión y de la base de datos?`)) {
                            setActionLoadingUid(u.uid);
                            try {
                              await props.onDeleteUser!(u.uid);
                            } finally {
                              setActionLoadingUid(null);
                            }
                          }
                        }}
                        disabled={isLoading}
                        className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                        title="Eliminar usuario definitivamente"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* Botón de supervisión de datos (si el usuario está aprobado y no es uno mismo) */}
                    {u.status === 'approved' && !isCurrentUser && (
                      <button
                        type="button"
                        onClick={() => handleSetSupervisedUid(isBeingSupervised ? null : u.uid)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                          isBeingSupervised
                            ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                            : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                        }`}
                        title={isBeingSupervised ? 'Dejar de supervisar' : 'Acceder a los datos de este usuario para supervisión'}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isBeingSupervised ? 'Supervisando' : 'Supervisar'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal para Añadir / Pre-autorizar Usuario */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                  <Plus className="w-4 h-4" />
                </span>
                <h3 className="font-bold text-sm text-slate-800">Añadir o Autorizar Usuario</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newEmail.trim() || !handleAddUser) return;
                setIsSavingUser(true);
                try {
                  await handleAddUser(newEmail.trim(), newRole, newStatus);
                  setShowAddModal(false);
                } finally {
                  setIsSavingUser(false);
                }
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Correo Electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="usuario@empresa.com"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-medium"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Si el usuario ya tiene cuenta en Firebase o se registra más tarde, se vinculará con estos permisos.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Rol Asignado
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as any)}
                    className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-semibold"
                  >
                    <option value="user">👤 Usuario estándar</option>
                    <option value="superadmin">👑 Superadministrador</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Estado de Acceso
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as any)}
                    className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-semibold"
                  >
                    <option value="approved">✓ Aprobado (inmediato)</option>
                    <option value="pending">⏳ Pendiente</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingUser || !newEmail.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingUser ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <span>Registrar Usuario</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Configuración del Servicio de Correo (Google Apps Script / Gmail) */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50 sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                  <Mail className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-bold text-sm text-slate-800">Servicio de Correo (Google Apps Script + Gmail)</h3>
                  <p className="text-[11px] text-slate-500">Envía códigos de 6 dígitos, avisos de registro y aprobaciones desde tu Gmail</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Guía rápida en 3 pasos */}
              <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2.5 text-xs text-slate-700">
                <p className="font-extrabold text-indigo-950 text-xs">Configuración única (2 minutos, 100% gratis):</p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                  <li>
                    Abre{' '}
                    <a
                      href="https://script.google.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-700 font-bold underline inline-flex items-center gap-0.5"
                    >
                      script.google.com <ExternalLink className="w-3 h-3" />
                    </a>{' '}
                    con tu cuenta <strong>{SUPERADMIN_EMAIL}</strong> y pulsa <strong>Nuevo proyecto</strong>.
                  </li>
                  <li>
                    Pulsa <strong>Copiar código del Script</strong> aquí abajo y pégalo reemplazando todo el contenido del editor.
                  </li>
                  <li>
                    Pulsa <strong>Implementar → Nueva implementación → Aplicación web</strong>, elige Ejecutar como: <strong>Yo</strong> y Quién tiene acceso: <strong>Cualquier persona</strong>. Autoriza Gmail y pega abajo la URL resultante.
                  </li>
                </ol>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyAppsScript}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedScript ? '¡Código copiado!' : 'Copiar código del Script'}</span>
                  </button>
                  <span className="text-[10px] text-indigo-800/80">
                    (Incluye tu clave de seguridad actual)
                  </span>
                </div>
              </div>

              <form onSubmit={handleSaveEmailConfig} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    URL de la Aplicación Web (Google Apps Script)
                  </label>
                  <input
                    type="url"
                    value={emailWebhookUrl}
                    onChange={(e) => setEmailWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Clave de Seguridad (SECRET_TOKEN)
                  </label>
                  <input
                    type="text"
                    value={emailSecret}
                    onChange={(e) => setEmailSecret(e.target.value)}
                    placeholder={DEFAULT_EMAIL_SECRET}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Debe coincidir con la variable <code>SECRET_TOKEN</code> del script (por defecto <code>{DEFAULT_EMAIL_SECRET}</code>).
                  </p>
                </div>

                {emailCfgNotice && (
                  <p
                    className={`text-xs font-semibold p-3 rounded-xl border ${
                      emailCfgNotice.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : emailCfgNotice.type === 'error'
                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {emailCfgNotice.text}
                  </p>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSendTestEmail}
                    disabled={isTestingEmail || !emailWebhookUrl.trim()}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isTestingEmail ? 'Enviando prueba...' : 'Enviar correo de prueba'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmailModal(false)}
                      className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingEmailCfg}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      {isSavingEmailCfg ? 'Guardando...' : 'Guardar Configuración'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
