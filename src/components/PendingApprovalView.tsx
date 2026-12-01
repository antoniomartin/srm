/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Clock, ShieldAlert, LogOut, RefreshCw, Mail, CheckCircle2, 
  Send, ShieldCheck, AlertTriangle, KeyRound
} from 'lucide-react';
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
  onVerifyCode: (code: string) => Promise<{ ok: boolean; message: string }>;
  onResendCode: () => Promise<{ ok: boolean; message: string }>;
  onRefresh: () => Promise<{ emailVerified: boolean; status: string } | void> | void;
  onLogout: () => void;
}

export const PendingApprovalView: React.FC<PendingApprovalViewProps> = ({
  user,
  appUser,
  verificationState,
  onVerifyCode,
  onResendCode,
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

  const [codeInput, setCodeInput] = useState('');
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  // Sincronizar con props externas
  useEffect(() => {
    if (auth.currentUser?.emailVerified || user?.emailVerified || appUser?.emailVerified) {
      setLocalEmailVerified(true);
    }
  }, [user?.emailVerified, appUser?.emailVerified]);

  // Reflejar el estado inicial de envío desde handleRegister
  useEffect(() => {
    if (!verificationState || verificationState.status === 'idle') return;
    if (verificationState.status === 'verified') {
      setLocalEmailVerified(true);
      setNotice({
        text: verificationState.message || '✓ ¡Tu correo electrónico ha sido validado correctamente!',
        type: 'success',
      });
    } else if (verificationState.status === 'sending' && verificationState.message) {
      setNotice({ text: verificationState.message, type: 'info' });
    } else if (verificationState.status === 'sent' && verificationState.message) {
      setNotice({ text: verificationState.message, type: 'success' });
    } else if (verificationState.status === 'error' && verificationState.message) {
      setNotice({ text: verificationState.message, type: 'error' });
    }
  }, [verificationState]);

  // Temporizador entre reenvíos
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = codeInput.replace(/\D/g, '').slice(0, 6);
    if (digits.length !== 6) {
      setNotice({ text: 'Por favor introduce los 6 dígitos del código recibido en tu correo.', type: 'error' });
      return;
    }

    setIsVerifyingCode(true);
    setNotice(null);
    try {
      const res = await onVerifyCode(digits);
      if (res.ok) {
        setLocalEmailVerified(true);
        setCodeInput('');
        setNotice({ text: res.message, type: 'success' });
      } else {
        setNotice({ text: res.message, type: 'error' });
      }
    } catch (err: any) {
      setNotice({ text: `⚠️ Error al validar el código: ${err?.message || 'Error desconocido'}`, type: 'error' });
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isSendingEmail) return;
    setIsSendingEmail(true);
    setNotice(null);
    try {
      const res = await onResendCode();
      if (res.ok) {
        setResendCooldown(30);
        setNotice({ text: res.message, type: 'success' });
      } else {
        setNotice({ text: `⚠️ ${res.message}`, type: 'error' });
      }
    } catch (err: any) {
      setNotice({
        text: `⚠️ No se pudo enviar el código (${err?.message || 'error de red'}).`,
        type: 'error',
      });
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleCheckAll = async () => {
    setIsCheckingStatus(true);
    try {
      const res = await onRefresh();
      if (res && res.status === 'approved') {
        setNotice({ text: '✓ ¡Cuenta aprobada! Accediendo...', type: 'success' });
      } else if (res && res.emailVerified) {
        setLocalEmailVerified(true);
        setNotice({
          text: '✓ Correo verificado. Tu cuenta sigue pendiente de aprobación por el superadministrador.',
          type: 'info',
        });
      }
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
                ¡Hola <strong className="text-slate-900">{user?.email}</strong>! Tu cuenta ha sido registrada. Completa la validación de tu correo mientras el administrador revisa tu acceso.
              </>
            )}
          </p>
        </div>

        {!isRejected && (
          <div className="space-y-3 text-left">
            {/* Paso 1: Verificación del correo electrónico por código de 6 dígitos */}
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
                        : 'Introduce el código de 6 dígitos que te hemos enviado a tu bandeja de entrada.'}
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
                <div className="mt-3 pt-3 border-t border-amber-200/60 space-y-2.5">
                  <form onSubmit={handleSubmitCode} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <KeyRound className="w-4 h-4 text-amber-600 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full pl-9 pr-3 py-2 text-center text-sm font-black tracking-[0.35em] bg-white border border-amber-300 rounded-xl focus:outline-none focus:border-indigo-500 text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isVerifyingCode || codeInput.length !== 6}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer shrink-0"
                    >
                      {isVerifyingCode ? 'Validando...' : 'Verificar código'}
                    </button>
                  </form>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-amber-900/75">¿No lo has recibido?</span>
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={isSendingEmail || resendCooldown > 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      <span>
                        {isSendingEmail
                          ? 'Enviando código...'
                          : resendCooldown > 0
                          ? `Reenviar en ${resendCooldown}s`
                          : 'Enviar nuevo código'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {notice && (
                <p className={`mt-2.5 text-[11px] font-semibold p-2.5 rounded-lg border flex items-start gap-1.5 ${
                  notice.type === 'success'
                    ? 'text-emerald-800 bg-emerald-50/90 border-emerald-200'
                    : notice.type === 'error'
                    ? 'text-rose-800 bg-rose-50/90 border-rose-200'
                    : 'text-amber-900 bg-white/80 border-amber-200'
                }`}>
                  {notice.type === 'error' && <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  <span>{notice.text}</span>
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
                      Se ha notificado a <strong className="text-slate-800">antoniomartin@gmail.com</strong> para autorizar tu cuenta en el panel de supervisión.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                  ⏳ En revisión
                </span>
              </div>
              <p className="text-[11px] text-slate-500 bg-white p-2.5 rounded-xl border border-slate-200/80 leading-relaxed">
                Por motivos de confidencialidad y control de proveedores, todas las cuentas requieren visto bueno del superadministrador antes de acceder a la base de datos.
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
