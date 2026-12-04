/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Building2,
  UserX,
  PhoneOff,
  Briefcase,
  FileWarning,
  MapPinOff,
  Tag,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { Empresa, Contacto } from '../types';

interface DataQualityPanelProps {
  empresas: Empresa[];
  contactos: Contacto[];
  onOpenEmpresa: (id: string) => void;
  onOpenContacto: (id: string) => void;
}

type AuditCategoryId =
  | 'contactosSinEmpresa'
  | 'empresasSinContacto'
  | 'contactosSinVia'
  | 'contactosSinCargo'
  | 'empresasSinFiscalDir'
  | 'empresasSinMapa'
  | 'empresasSinUnspsc';

interface AuditItem {
  id: string;
  entityType: 'empresa' | 'contacto';
  title: string;
  subtitle: string;
  badge?: string;
}

export const DataQualityPanel: React.FC<DataQualityPanelProps> = ({
  empresas,
  contactos,
  onOpenEmpresa,
  onOpenContacto,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<AuditCategoryId>('contactosSinEmpresa');

  const audit = useMemo(() => {
    const empresaById = new Map<string, Empresa>();
    empresas.forEach((e) => {
      if (e.id) empresaById.set(e.id, e);
    });

    const empresasWithContact = new Set<string>();
    contactos.forEach((c) => {
      if (c.empresaId && empresaById.has(c.empresaId)) {
        empresasWithContact.add(c.empresaId);
      }
      (c.empresaIds || []).forEach((eid) => {
        if (eid && empresaById.has(eid)) empresasWithContact.add(eid);
      });
    });

    const contactosSinEmpresa: AuditItem[] = contactos
      .filter((c) => c.id && (!c.empresaId || c.empresaId === 'sin_empresa' || !empresaById.has(c.empresaId)))
      .map((c) => ({
        id: c.id!,
        entityType: 'contacto',
        title: c.nombre || 'Contacto sin nombre',
        subtitle: [c.cargo, c.email || c.telefono].filter(Boolean).join(' · ') || 'Sin datos de contacto adicionales',
        badge: c.estado === 'inactivo' ? 'Inactivo' : undefined,
      }));

    const empresasSinContacto: AuditItem[] = empresas
      .filter(
        (e) =>
          e.id &&
          e.estado !== 'inactivo' &&
          e.estado !== 'no_apto' &&
          !empresasWithContact.has(e.id)
      )
      .map((e) => ({
        id: e.id!,
        entityType: 'empresa',
        title: e.nombre,
        subtitle: [e.tipo, e.ciudad || e.pais].filter(Boolean).join(' · '),
        badge: e.estado.replace('_', ' '),
      }));

    const contactosSinVia: AuditItem[] = contactos
      .filter((c) => {
        if (!c.id) return false;
        const hasPhone =
          Boolean((c.telefono || '').trim()) ||
          (c.telefonosAdicionales || []).some((t) => Boolean((t.valor || '').trim()));
        const hasEmail =
          Boolean((c.email || '').trim()) ||
          (c.emailsAdicionales || []).some((e) => Boolean((e.valor || '').trim()));
        return !hasPhone && !hasEmail;
      })
      .map((c) => ({
        id: c.id!,
        entityType: 'contacto',
        title: c.nombre,
        subtitle: (c.empresaId && empresaById.get(c.empresaId)?.nombre) || 'Sin empresa asignada',
        badge: c.cargo || undefined,
      }));

    const contactosSinCargo: AuditItem[] = contactos
      .filter((c) => c.id && !(c.cargo || '').trim())
      .map((c) => ({
        id: c.id!,
        entityType: 'contacto',
        title: c.nombre,
        subtitle:
          [(c.empresaId && empresaById.get(c.empresaId)?.nombre) || 'Sin empresa', c.email || c.telefono]
            .filter(Boolean)
            .join(' · '),
      }));

    const empresasSinFiscalDir: AuditItem[] = empresas
      .filter((e) => e.id && (!(e.nit || '').trim() || !(e.direccion || '').trim()))
      .map((e) => {
        const missing: string[] = [];
        if (!(e.nit || '').trim()) missing.push('Sin CIF/NIT');
        if (!(e.direccion || '').trim()) missing.push('Sin dirección');
        return {
          id: e.id!,
          entityType: 'empresa',
          title: e.nombre,
          subtitle: missing.join(' · '),
          badge: e.estado.replace('_', ' '),
        };
      });

    const empresasSinMapa: AuditItem[] = empresas
      .filter((e) => e.id && (e._lat === undefined || e._lon === undefined))
      .map((e) => ({
        id: e.id!,
        entityType: 'empresa',
        title: e.nombre,
        subtitle: [e.direccion, e.ciudad, e.pais].filter(Boolean).join(', ') || 'Sin dirección introducida',
      }));

    const empresasSinUnspsc: AuditItem[] = empresas
      .filter((e) => e.id && (!e.unspscCodes || e.unspscCodes.length === 0))
      .map((e) => ({
        id: e.id!,
        entityType: 'empresa',
        title: e.nombre,
        subtitle: [e.tipo, (e.tags || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ') || 'Sin etiquetas',
      }));

    const categories: {
      id: AuditCategoryId;
      label: string;
      icon: React.ReactNode;
      items: AuditItem[];
      emptyText: string;
    }[] = [
      {
        id: 'contactosSinEmpresa',
        label: 'Contactos sin empresa',
        icon: <UserX className="w-3.5 h-3.5" />,
        items: contactosSinEmpresa,
        emptyText: 'Todos los contactos tienen una empresa válida asignada.',
      },
      {
        id: 'empresasSinContacto',
        label: 'Empresas sin contactos',
        icon: <Building2 className="w-3.5 h-3.5" />,
        items: empresasSinContacto,
        emptyText: 'Todas las empresas activas tienen al menos un contacto vinculado.',
      },
      {
        id: 'contactosSinVia',
        label: 'Contactos sin tel/email',
        icon: <PhoneOff className="w-3.5 h-3.5" />,
        items: contactosSinVia,
        emptyText: 'Todos los contactos tienen al menos un teléfono o email.',
      },
      {
        id: 'contactosSinCargo',
        label: 'Contactos sin cargo',
        icon: <Briefcase className="w-3.5 h-3.5" />,
        items: contactosSinCargo,
        emptyText: 'Todos los contactos tienen un cargo definido.',
      },
      {
        id: 'empresasSinFiscalDir',
        label: 'Empresas sin CIF o dirección',
        icon: <FileWarning className="w-3.5 h-3.5" />,
        items: empresasSinFiscalDir,
        emptyText: 'Todas las empresas tienen CIF/NIT y dirección completos.',
      },
      {
        id: 'empresasSinMapa',
        label: 'Empresas sin ubicar en mapa',
        icon: <MapPinOff className="w-3.5 h-3.5" />,
        items: empresasSinMapa,
        emptyText: 'Todas las empresas están geolocalizadas en el mapa.',
      },
      {
        id: 'empresasSinUnspsc',
        label: 'Empresas sin UNSPSC',
        icon: <Tag className="w-3.5 h-3.5" />,
        items: empresasSinUnspsc,
        emptyText: 'Todas las empresas tienen al menos un código UNSPSC asignado.',
      },
    ];

    const totalIssues = categories.reduce((sum, cat) => sum + cat.items.length, 0);
    return { categories, totalIssues };
  }, [empresas, contactos]);

  const activeCategory =
    audit.categories.find((c) => c.id === selectedCategory) || audit.categories[0];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl border shrink-0 ${
              audit.totalIssues === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                : 'bg-amber-50 border-amber-200 text-amber-600'
            }`}
          >
            {audit.totalIssues === 0 ? (
              <ShieldCheck className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-slate-800 text-base">
                Auditoría y Calidad de Datos
              </h4>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                  audit.totalIssues === 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {audit.totalIssues === 0
                  ? '✓ Base de datos completa'
                  : `${audit.totalIssues} dato${audit.totalIssues !== 1 ? 's' : ''} por completar`}
              </span>
            </div>
            <p className="text-slate-500 text-xs mt-1">
              Detecta automáticamente fichas incompletas (contactos sin empresa, empresas sin contactos, datos fiscales o mapa pendientes) y ábrelas directamente para corregirlas.
            </p>
          </div>
        </div>
      </div>

      {/* Pills de categorías */}
      <div className="flex flex-wrap gap-2">
        {audit.categories.map((cat) => {
          const isSelected = cat.id === activeCategory.id;
          const hasItems = cat.items.length > 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : hasItems
                  ? 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100/70'
                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {cat.icon}
              <span>{cat.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  isSelected
                    ? 'bg-white/20 text-white'
                    : hasItems
                    ? 'bg-amber-200/80 text-amber-950'
                    : 'bg-slate-200/70 text-slate-600'
                }`}
              >
                {cat.items.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lista de registros de la categoría seleccionada */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        {activeCategory.items.length === 0 ? (
          <div className="p-6 text-center bg-emerald-50/30 flex flex-col items-center gap-1.5">
            <CheckCircle2 className="w-6 h-6 text-emerald-500" />
            <p className="text-xs font-bold text-emerald-800">{activeCategory.emptyText}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {activeCategory.items.map((item) => (
              <div
                key={`${item.entityType}_${item.id}`}
                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-800 text-xs truncate">
                      {item.title}
                    </span>
                    {item.badge && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 capitalize">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.subtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    item.entityType === 'empresa'
                      ? onOpenEmpresa(item.id)
                      : onOpenContacto(item.id)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg border border-indigo-200 transition-colors shrink-0 cursor-pointer"
                >
                  <span>Completar</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
