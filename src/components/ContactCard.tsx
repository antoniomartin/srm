/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { User, Mail, Phone, ExternalLink, MessageCircle, ArrowDownRight, Linkedin, Tag, Share2 } from 'lucide-react';
import md5 from 'blueimp-md5';
import { Contacto } from '../types';
import { ShareContactModal } from './modals/ShareContactModal';

interface ContactCardProps {
  contacto: Contacto;
  empresaNombre: string;
  pendingCount: number;
  superiorNombre?: string | null;
  selectedTags?: string[];
  onTagClick?: (tag: string) => void;
  onClick: () => void;
}

export const ContactCard: React.FC<ContactCardProps> = ({
  contacto,
  empresaNombre,
  pendingCount,
  superiorNombre,
  selectedTags = [],
  onTagClick,
  onClick,
}) => {
  const isInactive = contacto.estado === 'inactivo';
  const [gravatarFailed, setGravatarFailed] = React.useState(false);
  const [showShareModal, setShowShareModal] = React.useState(false);

  React.useEffect(() => {
    setGravatarFailed(false);
  }, [contacto.email]);

  const gravatarUrl = React.useMemo(() => {
    if (!contacto.email || !contacto.email.trim()) return null;
    const hash = md5(contacto.email.trim().toLowerCase());
    return `https://www.gravatar.com/avatar/${hash}?s=150&d=404`;
  }, [contacto.email]);

  const getInitials = () => {
    const parts = (contacto.nombre || '?').trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return (parts[0][0] || '?').toUpperCase();
  };

  const getAvatarBg = () => {
    if (isInactive) return 'bg-slate-100 text-slate-400';
    const colors = [
      'bg-indigo-100 text-indigo-700',
      'bg-blue-100 text-blue-700',
      'bg-purple-100 text-purple-700',
      'bg-emerald-100 text-emerald-700',
      'bg-amber-100 text-amber-700',
      'bg-rose-100 text-rose-700',
    ];
    const code = (contacto.nombre || '').charCodeAt(0) || 0;
    return colors[code % colors.length];
  };

  // Primary & additional phones/emails helpers
  const primaryEmail = (contacto.email || '').trim() || (contacto.emailsAdicionales?.[0]?.valor || '').trim();
  const extraEmailsCount = (contacto.email?.trim() ? 0 : -1) + (contacto.emailsAdicionales?.filter(e => e.valor?.trim()).length || 0);
  const allEmailsTooltip = [
    ...(contacto.email?.trim() ? [contacto.email.trim()] : []),
    ...(contacto.emailsAdicionales || []).filter(e => e.valor?.trim()).map(e => `${e.etiqueta}: ${e.valor.trim()}`),
  ].join(' · ');

  const primaryPhone = (contacto.telefono || '').trim() || (contacto.telefonosAdicionales?.[0]?.valor || '').trim();
  const extraPhonesCount = (contacto.telefono?.trim() ? 0 : -1) + (contacto.telefonosAdicionales?.filter(t => t.valor?.trim()).length || 0);
  const allPhonesTooltip = [
    ...(contacto.telefono?.trim() ? [contacto.telefono.trim()] : []),
    ...(contacto.telefonosAdicionales || []).filter(t => t.valor?.trim()).map(t => `${t.etiqueta}: ${t.valor.trim()}`),
  ].join(' · ');

  // WhatsApp helper
  const cleanPhone = primaryPhone.replace(/\D/g, '');
  const finalWaPhone = cleanPhone.length === 9 && ['6', '7', '9'].includes(cleanPhone[0])
    ? '34' + cleanPhone
    : cleanPhone;

  return (
    <div
      onClick={onClick}
      className={`group bg-white rounded-2xl border border-slate-200/90 p-5 hover:shadow-lg hover:border-indigo-300 transition-all duration-200 cursor-pointer flex flex-col justify-between ${isInactive ? 'opacity-70 bg-slate-50/60' : ''
        }`}
    >
      <div>
        {/* Top Header: Avatar, Name & Status Pill */}
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            {contacto.foto ? (
              <img
                src={contacto.foto}
                alt={contacto.nombre}
                className={`w-11 h-11 rounded-2xl object-cover border border-slate-200 shadow-2xs ${isInactive ? 'grayscale' : ''
                  }`}
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : !gravatarFailed && gravatarUrl ? (
              <img
                src={gravatarUrl}
                alt={contacto.nombre}
                className={`w-11 h-11 rounded-2xl object-cover border border-slate-200 shadow-2xs ${isInactive ? 'grayscale' : ''
                  }`}
                onError={() => {
                  setGravatarFailed(true);
                }}
              />
            ) : (
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shadow-2xs ${getAvatarBg()}`}
              >
                {getInitials()}
              </div>
            )}

            <div className="min-w-0">
              <h3
                className={`font-extrabold text-slate-900 text-sm group-hover:text-indigo-600 transition-colors truncate ${isInactive ? 'line-through text-slate-400' : ''
                  }`}
              >
                {contacto.nombre}
              </h3>
              <p className="text-xs font-semibold text-slate-500 truncate mt-0.5">
                {contacto.cargo || 'Sin cargo definido'}
              </p>
            </div>
          </div>

          <div className="flex-shrink-0">
            {isInactive ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                Inactivo
              </span>
            ) : pendingCount > 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                ⏳ {pendingCount} pend.
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                ✓ Al día
              </span>
            )}
          </div>
        </div>

        {/* Company & Hierarchy */}
        <div className="space-y-1.5 text-xs text-slate-600 mb-3 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
          <p className="flex items-center justify-between">
            <span className="text-slate-400 font-medium">Empresa:</span>
            <span className="font-bold text-indigo-600 hover:underline truncate max-w-[170px]">
              {empresaNombre || 'Sin empresa'}
            </span>
          </p>
          {superiorNombre && (
            <p className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <ArrowDownRight className="w-3 h-3 text-slate-400" /> Reporta a:
              </span>
              <span className="font-semibold text-slate-700 truncate max-w-[170px]">{superiorNombre}</span>
            </p>
          )}
          {contacto.cumpleanos && /^\d{4}-\d{2}-\d{2}$/.test(contacto.cumpleanos) && (() => {
            const [, mStr, dStr] = contacto.cumpleanos.split('-');
            const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
            const mIdx = Number(mStr) - 1;
            const dNum = Number(dStr);
            if (mIdx < 0 || mIdx > 11 || isNaN(dNum)) return null;
            const now = new Date();
            const isToday = now.getMonth() === mIdx && now.getDate() === dNum;
            return (
              <p className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">🎂 Cumpleaños:</span>
                <span className={`font-semibold ${isToday ? 'text-pink-600 font-bold' : 'text-slate-700'}`}>
                  {isToday ? `¡Hoy! (${dNum} ${meses[mIdx]})` : `${dNum} ${meses[mIdx]}`}
                </span>
              </p>
            );
          })()}
        </div>
        {contacto.tags && contacto.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {contacto.tags.slice(0, 2).map((tag, idx) => (
              <span
                key={idx}
                onClick={(e) => {
                  if (onTagClick) {
                    e.stopPropagation();
                    onTagClick(tag);
                  }
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors border ${
                  onTagClick ? 'cursor-pointer' : ''
                } ${
                  selectedTags.includes(tag)
                    ? 'bg-indigo-600 text-white border-indigo-700'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
              >
                <Tag className="w-2.5 h-2.5" />
                {tag}
              </span>
            ))}
            {contacto.tags.length > 2 && (
              <span className="text-[10px] text-slate-400 font-bold self-center">
                +{contacto.tags.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Action Footer: Phone, WhatsApp, Mail, LinkedIn */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {primaryEmail ? (
            <a
              href={`mailto:${primaryEmail}`}
              onClick={(e) => e.stopPropagation()}
              className="relative p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
              title={`Enviar correo: ${allEmailsTooltip}`}
            >
              <Mail className="w-4 h-4" />
              {extraEmailsCount > 0 && (
                <span className="absolute -top-1 -right-1 text-[8px] font-bold bg-indigo-100 text-indigo-700 px-1 rounded-full leading-tight">
                  +{extraEmailsCount}
                </span>
              )}
            </a>
          ) : null}

          {primaryPhone ? (
            <a
              href={`tel:${primaryPhone}`}
              onClick={(e) => e.stopPropagation()}
              className="relative p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
              title={`Llamar: ${allPhonesTooltip}`}
            >
              <Phone className="w-4 h-4" />
              {extraPhonesCount > 0 && (
                <span className="absolute -top-1 -right-1 text-[8px] font-bold bg-indigo-100 text-indigo-700 px-1 rounded-full leading-tight">
                  +{extraPhonesCount}
                </span>
              )}
            </a>
          ) : null}

          {finalWaPhone ? (
            <a
              href={`https://wa.me/${finalWaPhone}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
              title="Abrir WhatsApp"
            >
              <MessageCircle className="w-4 h-4" />
            </a>
          ) : null}

          {contacto.linkedin ? (
            <a
              href={contacto.linkedin.startsWith('http') ? contacto.linkedin : `https://${contacto.linkedin}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
              title="Ver perfil de LinkedIn"
            >
              <Linkedin className="w-4 h-4" />
            </a>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowShareModal(true);
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
            title="Compartir contacto"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        {contacto.empresaIds && contacto.empresaIds.length > 0 && (
          <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
            +{contacto.empresaIds.length} vinc.
          </span>
        )}
      </div>

      {showShareModal && (
        <ShareContactModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          contacto={contacto}
          empresaNombre={empresaNombre}
        />
      )}
    </div>
  );
};
