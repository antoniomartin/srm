/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Clock, ShieldAlert, LogOut, RefreshCw, Mail, CheckCircle2, 
  Send, ShieldCheck, AlertTriangle, Sparkles 
} from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import { AppUser } from '../types';

interface PendingApprovalViewProps {
  user: any;
  appUser: AppUser | null;
  onRefresh: () => void;
  onLogout: () => void;
}

export const PendingApprovalView: React.FC<PendingApprovalViewProps> = ({
  user,
  appUser,
  onRefresh,
  onLogout,
}) => {
  const isRejected = appUser?.status === 'rejected';
  const isEmailVerified = Boolean(user?.emailVerified || appUser?.emailVerified);

  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  const handleResendEmail = async () => {
    if (!user) return;
    setIsSendingEmail(true);
    setResendNotice(null);
    try {
      const actionCodeSettings = {
        url: window.location.origin,
        handleCodeInApp: true,
      };
      try {
        await sendEmailVerification(user, actionCodeSettings);
      } catch (errFirst) {
        await sendEmailVerification(user);
      }
      setResendNotice('✓ Correo de verificación enviado con éxito. Revisa tu bandeja de entrada y la carpeta de Correo no deseado (Spam).');
    } catch (err: any) {
      if (err.code === 'auth/too-many-requests') {
        setResendNotice('⚠️ Demasiadas solicitudes recientes. Firebase limita los reenvíos seguidos. Por favor espera unos minutos antes de volver a intentarlo.');
      } else {
        setResendNotice(`⚠️ ${err.message || 'No se pudo reenviar el correo de verificación.'}`);
      }
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleCheckAll = async () => {
    setIsCheckingStatus(true);
    try {
      if (user && typeof user.reload === 'function') {
        await user.reload();
      }
      onRefresh();
    } finally {
      setTimeout(() => setIsCheckingStatus(false), 500);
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
                        : 'Firebase Auth ha enviado un enlace de confirmación a tu correo. Por favor revisa la bandeja de entrada, la carpeta de Spam/Correo no deseado y la pestaña de Promociones.'}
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
                    disabled={isSendingEmail}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" />
                    <span>{isSendingEmail ? 'Enviando enlace...' : 'Reenviar correo de validación'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckAll}
                    disabled={isCheckingStatus}
                    className="text-[11px] font-bold text-amber-900 underline hover:text-amber-950 cursor-pointer"
                  >
                    Ya he pulsado el enlace
                  </button>
                </div>
              )}

              {resendNotice && (
                <p className="mt-2 text-[11px] font-semibold text-amber-800 bg-white/70 p-2 rounded-lg border border-amber-200/60">
                  {resendNotice}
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
                      Se ha enviado un aviso a <strong className="text-slate-800">antoniomartin@gmail.com</strong> para autorizar tu cuenta en el panel de supervisión.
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
