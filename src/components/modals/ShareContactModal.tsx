/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  X, 
  Share2, 
  Copy, 
  Check, 
  Download, 
  Mail, 
  MessageCircle, 
  ExternalLink,
  User,
  Briefcase,
  Building2,
  Phone,
  Linkedin,
  Smartphone
} from 'lucide-react';
import { Contacto } from '../../types';
import { 
  generateContactShareText, 
  downloadVCard, 
  shareContactNative, 
  copyContactToClipboard 
} from '../../utils/shareContact';

interface ShareContactModalProps {
  contacto: Partial<Contacto>;
  empresaNombre?: string;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareContactModal: React.FC<ShareContactModalProps> = ({
  contacto,
  empresaNombre,
  isOpen,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [nativeShared, setNativeShared] = useState(false);

  if (!isOpen || !contacto) return null;

  const shareText = generateContactShareText(contacto, empresaNombre);
  const canNativeShare = typeof navigator !== 'undefined' && !!navigator.share;

  const handleCopy = async () => {
    const success = await copyContactToClipboard(contacto, empresaNombre);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleNativeShare = async () => {
    const success = await shareContactNative(contacto, empresaNombre);
    if (success) {
      setNativeShared(true);
      setTimeout(() => {
        setNativeShared(false);
        onClose();
      }, 1500);
    }
  };

  const handleDownloadVCard = () => {
    downloadVCard(contacto, empresaNombre);
  };

  // WhatsApp share URL
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  // Email mailto URL
  const mailSubject = encodeURIComponent(`Contacto: ${contacto.nombre || 'Información de contacto'}`);
  const mailBody = encodeURIComponent(shareText);
  const emailUrl = `mailto:?subject=${mailSubject}&body=${mailBody}`;

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-scaleUp text-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Compartir Contacto</h3>
              <p className="text-xs text-slate-500">Elige cómo deseas enviar la información</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido / Vista previa */}
        <div className="p-6 space-y-4">
          {/* Tarjeta de previsualización */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-semibold text-slate-900 text-base border-b border-slate-200/60 pb-2">
              <User className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">{contacto.nombre || 'Sin nombre'}</span>
            </div>

            {contacto.cargo && (
              <div className="flex items-center gap-2 text-slate-600">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{contacto.cargo}</span>
              </div>
            )}

            {empresaNombre && (
              <div className="flex items-center gap-2 text-slate-600">
                <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate font-medium text-slate-700">{empresaNombre}</span>
              </div>
            )}

            {contacto.telefono && (
              <div className="flex items-center gap-2 text-slate-600">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{contacto.telefono}</span>
              </div>
            )}

            {contacto.email && (
              <div className="flex items-center gap-2 text-slate-600">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{contacto.email}</span>
              </div>
            )}

            {contacto.linkedin && (
              <div className="flex items-center gap-2 text-slate-600">
                <Linkedin className="w-3.5 h-3.5 text-[#0A66C2] shrink-0" />
                <span className="truncate text-blue-600">{contacto.linkedin}</span>
              </div>
            )}
          </div>

          {/* Acciones principales */}
          <div className="grid grid-cols-1 gap-2.5">
            {/* Opción 1: Compartir nativo (Móvil / Apps instaladas) si está disponible */}
            {canNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="w-full flex items-center justify-between px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium shadow-sm shadow-indigo-200 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Share2 className="w-5 h-5 text-indigo-100" />
                  <div className="text-left">
                    <div className="text-sm font-semibold">Compartir con aplicaciones</div>
                    <div className="text-xs text-indigo-100">WhatsApp, Telegram, Mensajes, etc.</div>
                  </div>
                </div>
                {nativeShared ? <Check className="w-5 h-5 text-emerald-300" /> : <ExternalLink className="w-4 h-4 text-indigo-200" />}
              </button>
            )}

            {/* Opción 2: Copiar datos formateados */}
            <button
              type="button"
              onClick={handleCopy}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl font-medium border transition-all ${
                copied 
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700' 
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-3">
                {copied ? <Check className="w-5 h-5 text-emerald-600" /> : <Copy className="w-5 h-5 text-slate-500" />}
                <div className="text-left">
                  <div className="text-sm font-semibold">
                    {copied ? '¡Datos copiados al portapapeles!' : 'Copiar datos de contacto'}
                  </div>
                  <div className="text-xs text-slate-500">Texto formateado listo para pegar</div>
                </div>
              </div>
              <span className="text-xs font-semibold px-2 py-1 rounded bg-slate-100 text-slate-600">
                {copied ? 'Listo' : 'Copiar'}
              </span>
            </button>

            {/* Opción 3: Guardar en la agenda telefónica (vCard .vcf) */}
            <button
              type="button"
              onClick={handleDownloadVCard}
              className="w-full flex items-center justify-between px-4 py-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-medium transition-colors"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="w-5 h-5 text-indigo-600" />
                <div className="text-left">
                  <div className="text-sm font-semibold">Guardar en la agenda del teléfono</div>
                  <div className="text-xs text-slate-500">Abre directamente la app Contactos en tu móvil o PC (.vcf)</div>
                </div>
              </div>
              <span className="text-xs font-semibold px-2 py-1 rounded bg-indigo-50 text-indigo-600">
                Agenda
              </span>
            </button>
          </div>

          {/* Accesos directos rápidos: WhatsApp y Correo */}
          <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl font-medium text-xs transition-colors border border-emerald-200/60"
            >
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>Enviar por WhatsApp</span>
            </a>

            <a
              href={emailUrl}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-xl font-medium text-xs transition-colors border border-slate-200"
            >
              <Mail className="w-4 h-4 text-slate-600" />
              <span>Enviar por Email</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
