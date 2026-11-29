/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Clock, ShieldAlert, LogOut, RefreshCw, Mail, CheckCircle2 } from 'lucide-react';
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

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 sm:p-8 text-center space-y-6 animate-scaleUp">
        {/* Icono de estado */}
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

        {/* Título y Mensaje */}
        <div className="space-y-2">
          <h2 className="text-xl font-extrabold text-slate-900">
            {isRejected ? 'Acceso No Autorizado' : 'Cuenta en Espera de Aprobación'}
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isRejected ? (
              <>
                Tu solicitud de acceso para la cuenta <strong className="text-slate-900">{user?.email}</strong> ha sido denegada o suspendida por el superadministrador.
              </>
            ) : (
              <>
                ¡Hola <strong className="text-slate-900">{user?.email}</strong>! Tu cuenta ha sido registrada con éxito y se encuentra en estado <span className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">Pendiente de Aprobación</span>.
              </>
            )}
          </p>
        </div>

        {/* Tarjeta informativa de seguridad */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-left space-y-2.5 text-xs text-slate-600">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-800">Supervisión y Seguridad Activa</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Por motivos de seguridad y control de acceso, un superusuario debe verificar y autorizar manualmente cada nueva cuenta antes de dar acceso a la base de datos.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60 text-[11px] text-slate-500">
            <Mail className="w-3.5 h-3.5 text-slate-400" />
            <span>ID de usuario: <code className="font-mono text-[10px] text-slate-700">{user?.uid?.slice(0, 12)}...</code></span>
          </div>
        </div>

        {/* Acciones */}
        <div className="space-y-2 pt-2">
          {!isRejected && (
            <button
              type="button"
              onClick={onRefresh}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md shadow-indigo-100 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Comprobar Estado de Aprobación</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-slate-400" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
};
