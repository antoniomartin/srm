/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Clock, ShieldAlert, LogOut, RefreshCw, Mail, CheckCircle2, 
  Send, ShieldCheck, AlertTriangle
} from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import { auth } from '../firebase';
import { AppUser } from '../types';

export interface EmailVerificationState {
  status: 'idle' | 'sending' | 'sent' | 'verified' | 'error';
  message?: string;
  code?: string;
}

interface PendingApprovalViewProps {
  user: any;
  appUser: AppUser | null;
  verificationState?: EmailVerificationState;
  onRefresh: () => Promise<{ emailVerified: boolean; status: string } | void> | void;
  onLogout: () => void;
}

export const PendingApprovalView: React.FC<PendingApprovalViewProps> = ({
  user,
  appUser,
  verificationState,
  onRefresh,
  onLogout,
}) => {
  const isRejected = appUser?.status === 'rejected';
  const [localEmailVerified, setLocalEmailVerified] = useState<boolean>(
    Boolean(auth.currentUser?.emailVerified || user?.emailVerified || appUser?.emailVerified)
  );
  const isEmailVerified = Boolean(
    localEmailVerified || auth.currentUser?.emailVerified || user?.emailVerified || appUser?.emailVerified
  );

  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendNotice, setResendNotice] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  // Sincronizar con props externas
  useEffect(() => {
    if (auth.currentUser?.emailVerified || user?.emailVerified || appUser?.emailVerified) {
      setLocalEmailVerified(true);
    }
  }, [user?.emailVerified, appUser?.emailVerified]);

  // Reflejar el estado inicial de envío desde handleRegister / applyActionCode
  useEffect(() => {
    if (!verificationState || verificationState.status === 'idle') return;
    if (verificationState.status === 'verified') {
      setLocalEmailVerified(true);
      setResendNotice({
        text: verificationState.message || '✓ ¡Tu correo electrónico ha sido validado correctamente!',
        type: 'success',
      });
    } else if (verificationState.status === 'sent' && verificationState.message) {
      setResendNotice({ text: verificationState.message, type: 'success' });
    } else if (verificationState.status === 'error' && verificationState.message) {
      setResendNotice({ text: verificationState.message, type: 'error' });
    }
  }, [verificationState]);

  // Temporizador de espera entre reenvíos para evitar auth/too-many-requests
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleResendEmail = async () => {
    const liveUser = auth.currentUser || user;
    if (!liveUser || resendCooldown > 0) return;
    setIsSendingEmail(true);
    setResendNotice(null);
    try {
      // Llamada estándar sin handleCodeInApp:true para usar siempre la página oficial verificada de Firebase Auth
      await sendEmailVerification(liveUser);
      setResendCooldown(60);
      setResendNotice({
        text: `✓ Correo de verificación enviado a ${liveUser.email}. Revisa tu bandeja de entrada y la carpeta de Spam/Correo no deseado (remitente: noreply@my-srm-82dfc.firebaseapp.com).`,
        type: 'success',
      });
    } catch (err: any) {
      console.error('Error resending verification email:', err);
      if (err?.code === 'auth/too-many-requests') {
        setResendCooldown(60);
        setResendNotice({
          text: '⚠️ Firebase limita los reenvíos seguidos por seguridad (auth/too-many-requests). Espera unos minutos antes de solicitar otro enlace y revisa si ya te llegó el anterior en Spam.',
          type: 'error',
        });
      } else {
        setResendNotice({
          text: `⚠️ No se pudo enviar el correo (${err?.code || err?.message || 'error desconocido'}).`,
          type: 'error',
        });
      }
    } finally {
      setIsSendingEmail(false);
    }
  };

  const checkVerificationSilently = useCallback(async () => {
    if (isRejected) return;
    const liveUser = auth.currentUser || user;
    if (!liveUser || typeof liveUser.reload !== 'function') return;
    try {
      await liveUser.reload();
      if ((auth.currentUser || liveUser)?.emailVerified) {
        setLocalEmailVerified(true);
        await onRefresh();
      }
    } catch {
      // Ignorar errores transitorios en sondeo silencioso
    }
  }, [isRejected, user, onRefresh]);

  // Comprobar automáticamente al volver a la pestaña del navegador y cada 8s mientras está pendiente de verificar
  useEffect(() => {
    if (isRejected || isEmailVerified) return;

    const handleFocus = () => {
      checkVerificationSilently();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkVerificationSilently();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = setInterval(checkVerificationSilently, 8000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, [isRejected, isEmailVerified, checkVerificationSilently]);

  const handleCheckAll = async () => {
    setIsCheckingStatus(true);
    try {
      const liveUser = auth.currentUser || user;
      if (liveUser && typeof liveUser.reload === 'function') {
        await liveUser.reload();
      }
      const result = await onRefresh();
      const verified = Boolean(
        (result && result.emailVerified) || (auth.currentUser || liveUser)?.emailVerified
      );
      if (verified) {
        setLocalEmailVerified(true);
        setResendNotice({
          text: '✓ ¡Correo electrónico verificado correctamente! Tu cuenta queda a la espera de la aprobación del superadministrador.',
          type: 'success',
        });
      } else {
        setResendNotice({
          text: 'ℹ️ Firebase todavía no detecta tu correo como verificado. Asegúrate de pulsar el enlace dentro del email (revisa Spam / Correo no deseado) o solicita un reenvío.',
          type: 'info',
        });
      }
    } catch (err: any) {
      setResendNotice({
        text: `⚠️ Error al comprobar el estado (${err?.code || err?.message || 'error de red'}).`,
        type: 'error',
      });
    } finally {
      setTimeout(() => setIsCheckingStatus(false), 300);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 sm:p-8 text-center space-y-6 animate-scaleUp">
        {/* Icono de estado principal */}
        <div className="w-16 h-16 mx-auto rounded-3xl flex items-center justify-center shadow-lg transition-transform hover:scale-105">
          {isRejected ? (
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-3xl flex items-center justify-center border border-rose-200">
              <ShieldAlert className="w-8 h-8" />
            </div>
          ) : (
            <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-3xl flex items-center justify-center border border-amber-200 animate-pulse">
              <Clock className="w-8 h-8" />
            </div>
          )}
        </div>

        {/* Título y Mensaje Principal */}
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {isRejected ? 'Acceso No Autorizado' : 'Cuenta Pendiente de Activación'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
            {isRejected ? (
              <>
                Tu solicitud de acceso para la cuenta <strong className="text-slate-900">{user?.email}</strong> ha sido denegada o suspendida por el superadministrador.
              </>
            ) : (
              <>
                ¡Hola <strong className="text-slate-900">{user?.email}</strong>! Tu cuenta ha sido registrada en el sistema. Para proteger la plataforma, se requiere la validación de tu correo y la aprobación del administrador.
              </>
            )}
          </p>
        </div>

        {!isRejected && (
          <div className="space-y-3 text-left">
            {/* Paso 1: Verificación del correo electrónico */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isEmailVerified 
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950' 
                : 'bg-amber-50/70 border-amber-200 text-amber-950'
            }`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`p-1.5 rounded-xl ${isEmailVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {isEmailVerified ? <CheckCircle2 className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
                  </span>
                  <div>
                    <p className="text-xs font-bold leading-tight">
                      Paso 1: Validación de Correo Electrónico
                    </p>
                    <p className="text-[11px] mt-0.5 opacity-80">
                      {isEmailVerified 
                        ? 'Tu dirección de correo ha sido validada correctamente.' 
                        : 'Busca el correo de noreply@my-srm-82dfc.firebaseapp.com en tu bandeja de entrada o carpeta de Spam y pulsa el enlace de verificación.'}
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${
                  isEmailVerified 
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300' 
                    : 'bg-amber-200 text-amber-900 border-amber-300'
                }`}>
                  {isEmailVerified ? '✓ Validado' : '⏳ Pendiente'}
                </span>
              </div>

              {!isEmailVerified && (
                <div className="mt-3 pt-3 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleResendEmail}
                    disabled={isSendingEmail || resendCooldown > 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    <span>
                      {isSendingEmail
                        ? 'Enviando enlace...'
                        : resendCooldown > 0
                        ? `Reenviar en ${resendCooldown}s`
                        : 'Reenviar correo de validación'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckAll}
                    disabled={isCheckingStatus}
                    className="text-[11px] font-bold text-amber-900 underline hover:text-amber-950 cursor-pointer"
                  >
                    {isCheckingStatus ? 'Comprobando...' : 'Ya he pulsado el enlace'}
                  </button>
                </div>
              )}

              {resendNotice && (
                <p className={`mt-2.5 text-[11px] font-semibold p-2.5 rounded-lg border flex items-start gap-1.5 ${
                  resendNotice.type === 'success'
                    ? 'text-emerald-800 bg-emerald-50/90 border-emerald-200'
                    : resendNotice.type === 'error'
                    ? 'text-rose-800 bg-rose-50/90 border-rose-200'
                    : 'text-amber-900 bg-white/80 border-amber-200'
                }`}>
                  {resendNotice.type === 'error' && <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  <span>{resendNotice.text}</span>
                </p>
              )}
            </div>

            {/* Paso 2: Aprobación por el Superadministrador */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-indigo-50 text-indigo-700 rounded-xl">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-tight">
                      Paso 2: Aprobación del Superadministrador
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tu solicitud queda registrada para revisión de <strong className="text-slate-800">antoniomartin@gmail.com</strong> en el panel de supervisión.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                  ⏳ En revisión
                </span>
              </div>
              <p className="text-[11px] text-slate-500 bg-white p-2.5 rounded-xl border border-slate-200/80 leading-relaxed">
                Por motivos de confidencialidad y control de proveedores, todas las cuentas requieren visto bueno del superadministrador antes de visualizar la base de datos.
              </p>
            </div>
          </div>
        )}

        {/* Acciones del pie */}
        <div className="space-y-2.5 pt-2">
          {!isRejected && (
            <button
              type="button"
              onClick={handleCheckAll}
              disabled={isCheckingStatus}
              className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-200 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isCheckingStatus ? 'animate-spin' : ''}`} />
              <span>{isCheckingStatus ? 'Comprobando estado...' : 'Comprobar Estado de Activación'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
          >
            <LogOut className="w-4 h-4 text-slate-400" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
};
