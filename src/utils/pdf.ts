/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import {
  Empresa,
  Contacto,
  Interaccion,
  Documento,
  Relacion,
  RelacionPersonalTipo,
} from '../types';
import { normalizePasosArray, deduplicateRepeatedTextBlock } from './excel';

type Rgb = [number, number, number];

const PALETTE = {
  navy: [15, 23, 42] as Rgb, // slate-900
  navySoft: [30, 41, 59] as Rgb, // slate-800
  indigoDark: [49, 46, 129] as Rgb, // indigo-900
  indigo: [79, 70, 229] as Rgb, // indigo-600
  indigoSoft: [238, 242, 255] as Rgb, // indigo-50
  indigoBorder: [199, 210, 254] as Rgb, // indigo-200
  emerald: [5, 150, 105] as Rgb, // emerald-600
  emeraldSoft: [236, 253, 245] as Rgb, // emerald-50
  emeraldBorder: [167, 243, 208] as Rgb, // emerald-200
  amber: [217, 119, 6] as Rgb, // amber-600
  amberSoft: [255, 251, 235] as Rgb, // amber-50
  amberBorder: [253, 230, 138] as Rgb, // amber-200
  rose: [225, 29, 72] as Rgb, // rose-600
  roseSoft: [255, 241, 242] as Rgb, // rose-50
  roseBorder: [254, 205, 211] as Rgb, // rose-200
  slate700: [51, 65, 85] as Rgb,
  slate600: [71, 85, 105] as Rgb,
  slate500: [100, 116, 139] as Rgb,
  slate400: [148, 163, 184] as Rgb,
  slate200: [226, 232, 240] as Rgb,
  slate100: [241, 245, 249] as Rgb,
  slate50: [248, 250, 252] as Rgb,
  white: [255, 255, 255] as Rgb,
};

const RELACION_PERSONAL_LABELS: Record<RelacionPersonalTipo, string> = {
  pareja: 'Pareja',
  hijo_a: 'Hijo/a',
  padre_madre: 'Padre / Madre',
  hermano_a: 'Hermano/a',
  familiar: 'Familiar',
  amigo: 'Amigo/a',
  otro: 'Entorno',
};

const INTERACCION_TIPO_LABELS: Record<string, string> = {
  reunion: 'Reunión',
  videollamada: 'Videollamada',
  llamada: 'Llamada',
  email: 'Email',
  visita: 'Visita',
  feria: 'Feria / Evento',
  otro: 'Otro',
};

const EMPRESA_ESTADO_META: Record<
  string,
  { label: string; bg: Rgb; fg: Rgb; border: Rgb }
> = {
  homologado: {
    label: 'HOMOLOGADO',
    bg: PALETTE.emeraldSoft,
    fg: PALETTE.emerald,
    border: PALETTE.emeraldBorder,
  },
  validado: {
    label: 'VALIDADO',
    bg: PALETTE.emeraldSoft,
    fg: PALETTE.emerald,
    border: PALETTE.emeraldBorder,
  },
  en_proceso: {
    label: 'EN PROCESO',
    bg: PALETTE.indigoSoft,
    fg: PALETTE.indigo,
    border: PALETTE.indigoBorder,
  },
  prospecto: {
    label: 'PROSPECTO',
    bg: PALETTE.slate100,
    fg: PALETTE.slate700,
    border: PALETTE.slate200,
  },
  en_cuarentena: {
    label: 'EN CUARENTENA',
    bg: PALETTE.amberSoft,
    fg: PALETTE.amber,
    border: PALETTE.amberBorder,
  },
  no_apto: {
    label: 'NO APTO',
    bg: PALETTE.roseSoft,
    fg: PALETTE.rose,
    border: PALETTE.roseBorder,
  },
  inactivo: {
    label: 'INACTIVO',
    bg: PALETTE.slate100,
    fg: PALETTE.slate500,
    border: PALETTE.slate200,
  },
};

/**
 * Sanitizes text to WinAnsi / Latin-1 range supported natively by jsPDF Helvetica,
 * preserving all Spanish characters while preventing broken 4-byte emoji glyphs.
 */
const cleanPdfText = (val?: string | number | null): string => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '·')
    .replace(/\u2026/g, '...')
    .replace(/\u20AC/g, 'EUR')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x20-\xFF]/g, '')
    .trim();
};

const formatDateEs = (iso?: string | null): string => {
  if (!iso) return '';
  const clean = String(iso).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(clean);
  if (!isNaN(dt.getTime())) {
    return dt.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  return cleanPdfText(clean);
};

const computeAge = (isoDate?: string): number | null => {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (y <= 1905) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const mDiff = today.getMonth() - (m - 1);
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age < 125 ? age : null;
};

// ─── MAP THUMBNAIL ENGINE (Real Carto/OSM Slippy Tiles + Stylized Fallback) ──

const STORAGE_GEO_CACHE_KEY = 'srm_geocache_v2';

const resolveCompanyCoords = async (
  emp: Empresa
): Promise<{ lat: number; lon: number } | null> => {
  if (
    typeof emp._lat === 'number' &&
    typeof emp._lon === 'number' &&
    isFinite(emp._lat) &&
    isFinite(emp._lon)
  ) {
    return { lat: emp._lat, lon: emp._lon };
  }

  const queries = [
    [emp.direccion, emp.cp, emp.ciudad, emp.provincia, emp.pais]
      .filter(Boolean)
      .join(', '),
    [emp.direccion, emp.ciudad, emp.provincia, emp.pais].filter(Boolean).join(', '),
    [emp.ciudad, emp.provincia, emp.pais].filter(Boolean).join(', '),
  ].filter((q) => q.trim().length > 2);

  if (typeof window !== 'undefined') {
    try {
      const rawCache = window.localStorage.getItem(STORAGE_GEO_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        for (const q of queries) {
          if (parsed[q] && isFinite(parsed[q].lat) && isFinite(parsed[q].lon)) {
            return { lat: parsed[q].lat, lon: parsed[q].lon };
          }
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  if (typeof fetch === 'undefined' || queries.length === 0) return null;

  for (const q of queries.slice(0, 2)) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2400);
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
          q
        )}&format=json&limit=1`,
        {
          headers: { 'Accept-Language': 'es' },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data) && data[0]) {
          const lat = parseFloat(data[0].lat);
          const lon = parseFloat(data[0].lon);
          if (isFinite(lat) && isFinite(lon)) {
            try {
              const rawCache = window.localStorage.getItem(STORAGE_GEO_CACHE_KEY);
              const cache = rawCache ? JSON.parse(rawCache) : {};
              cache[q] = { lat, lon };
              window.localStorage.setItem(
                STORAGE_GEO_CACHE_KEY,
                JSON.stringify(cache)
              );
            } catch {
              // ignore
            }
            return { lat, lon };
          }
        }
      }
    } catch {
      // network/timeout fallback
    }
  }

  return null;
};

const loadTileImage = (url: string, timeoutMs = 2200): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      img.src = '';
      resolve(null);
    }, timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });

const drawMapPinOnCanvas = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number
) => {
  // Outer translucent pulse halo
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(79, 70, 229, 0.20)';
  ctx.fill();

  // Ground shadow
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 9, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.fill();

  // Teardrop marker body pointing to (cx, cy)
  const r = 14;
  const topY = cy - 26;
  ctx.beginPath();
  ctx.arc(cx, topY, r, Math.PI * 0.82, Math.PI * 0.18, false);
  ctx.quadraticCurveTo(cx + 6, cy - 10, cx, cy);
  ctx.quadraticCurveTo(cx - 6, cy - 10, cx + r * Math.cos(Math.PI * 0.82), topY + r * Math.sin(Math.PI * 0.82));
  ctx.closePath();

  ctx.fillStyle = '#4F46E5';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  // Inner white dot
  ctx.beginPath();
  ctx.arc(cx, topY, 5.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();
};

const renderMapThumbnailDataUrl = async (
  emp: Empresa,
  coords: { lat: number; lon: number } | null
): Promise<string | null> => {
  if (typeof document === 'undefined') return null;
  const width = 640;
  const height = 380;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Stylized base background (also serves as fallback if tiles are offline)
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#EEF2FF');
  grad.addColorStop(1, '#E2E8F0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle cartographic grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < width; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 36; gy < height; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  let tilesDrawn = 0;

  if (coords) {
    const zoom = emp.direccion?.trim() ? 14 : 11;
    const n = Math.pow(2, zoom);
    const latRad = (coords.lat * Math.PI) / 180;
    const exactTileX = ((coords.lon + 180) / 360) * n;
    const exactTileY =
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

    const centerTileX = Math.floor(exactTileX);
    const centerTileY = Math.floor(exactTileY);
    const offsetX = (exactTileX - centerTileX) * 256;
    const offsetY = (exactTileY - centerTileY) * 256;

    const tileJobs: Promise<{ img: HTMLImageElement | null; dx: number; dy: number }>[] = [];

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = ((centerTileX + dx) % n + n) % n;
        const ty = centerTileY + dy;
        if (ty < 0 || ty >= n) continue;

        const drawX = Math.round(width / 2 - offsetX + dx * 256);
        const drawY = Math.round(height / 2 - offsetY + dy * 256);
        if (drawX + 256 < 0 || drawX > width || drawY + 256 < 0 || drawY > height) {
          continue;
        }

        const sub = ['a', 'b', 'c'][Math.abs(tx + ty) % 3];
        const cartoUrl = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${tx}/${ty}.png`;
        const osmUrl = `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;

        tileJobs.push(
          loadTileImage(cartoUrl, 2000).then(async (img) => {
            if (img) return { img, dx: drawX, dy: drawY };
            const fallbackImg = await loadTileImage(osmUrl, 2000);
            return { img: fallbackImg, dx: drawX, dy: drawY };
          })
        );
      }
    }

    const loadedTiles = await Promise.all(tileJobs);
    for (const t of loadedTiles) {
      if (t.img) {
        ctx.drawImage(t.img, t.dx, t.dy, 256, 256);
        tilesDrawn++;
      }
    }

    drawMapPinOnCanvas(ctx, width / 2, height / 2 + 6);
  } else {
    // Clean stylized pin placeholder when company has no geocodable address
    drawMapPinOnCanvas(ctx, width / 2, height / 2 - 12);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Ubicación sin coordenadas GPS', width / 2, height / 2 + 34);
  }

  // Bottom translucent caption bar on map thumbnail
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(0, height - 42, width, 42);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  const locText =
    [emp.ciudad, emp.provincia, emp.pais].filter(Boolean).join(', ') ||
    emp.direccion ||
    'Sede principal';
  ctx.fillText(locText.slice(0, 48), 16, height - 16);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'right';
  const rightCaption = coords
    ? `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}${
        tilesDrawn > 0 ? ' · © OpenStreetMap' : ''
      }`
    : 'Sin geolocalizar';
  ctx.fillText(rightCaption, width - 14, height - 16);

  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
};

// ─── CONTACT HIERARCHY TREE BUILDER ──────────────────────────────────────────

interface ContactTreeNode {
  contacto: Contacto;
  depth: number;
  managerName?: string;
}

const buildOrderedContactTree = (
  companyContacts: Contacto[],
  allContactos: Contacto[]
): ContactTreeNode[] => {
  if (companyContacts.length === 0) return [];
  const inSet = new Set(companyContacts.map((c) => c.id).filter(Boolean));
  const byParent = new Map<string, Contacto[]>();
  const roots: Contacto[] = [];

  const sorted = [...companyContacts].sort((a, b) =>
    (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' })
  );

  for (const c of sorted) {
    if (c.reportaA && inSet.has(c.reportaA) && c.reportaA !== c.id) {
      const list = byParent.get(c.reportaA) || [];
      list.push(c);
      byParent.set(c.reportaA, list);
    } else {
      roots.push(c);
    }
  }

  const ordered: ContactTreeNode[] = [];
  const visited = new Set<string>();

  const visit = (node: Contacto, depth: number) => {
    if (node.id && visited.has(node.id)) return;
    if (node.id) visited.add(node.id);

    const manager = node.reportaA
      ? allContactos.find((x) => x.id === node.reportaA)
      : undefined;

    ordered.push({
      contacto: node,
      depth,
      managerName: manager?.nombre,
    });

    if (node.id) {
      const children = byParent.get(node.id) || [];
      for (const child of children) {
        visit(child, Math.min(depth + 1, 5));
      }
    }
  };

  for (const r of roots) {
    visit(r, 0);
  }
  // Any remaining cyclic nodes
  for (const c of sorted) {
    if (!c.id || !visited.has(c.id)) {
      visit(c, 0);
    }
  }

  return ordered;
};

// ─── INTERACTIONS PRIORITIZATION ("priorizando las abiertas") ────────────────

const sortInteractionsPrioritizingOpen = (
  list: Interaccion[],
  limit = 12
): { prioritized: Interaccion[]; openCount: number; totalCount: number } => {
  const open = list
    .filter((i) => i.estado === 'pendiente')
    .sort((a, b) => {
      const aLim = a.fechaLimite || '9999-99-99';
      const bLim = b.fechaLimite || '9999-99-99';
      if (aLim !== bLim) return aLim.localeCompare(bLim);
      return (b.fecha || '').localeCompare(a.fecha || '');
    });

  const closed = list
    .filter((i) => i.estado !== 'pendiente')
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));

  return {
    prioritized: [...open, ...closed].slice(0, limit),
    openCount: open.length,
    totalCount: list.length,
  };
};

// ─── SHARED PDF LAYOUT & DRAWING HELPERS ─────────────────────────────────────

interface PdfLayoutCtx {
  doc: jsPDF;
  W: number;
  H: number;
  M: number;
  contentW: number;
  y: number;
  runningTitle: string;
  accentColor: Rgb;
  ensureSpace: (neededMm: number) => void;
}

const createPdfLayout = (runningTitle: string, accentColor: Rgb): PdfLayoutCtx => {
  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const W = 210;
  const H = 297;
  const M = 13;
  const contentW = W - M * 2;

  const ctx: PdfLayoutCtx = {
    doc,
    W,
    H,
    M,
    contentW,
    y: 16,
    runningTitle: cleanPdfText(runningTitle),
    accentColor,
    ensureSpace: (neededMm: number) => {
      if (ctx.y + neededMm > H - 15) {
        doc.addPage();
        // Sleek running header on continuation pages
        doc.setFillColor(...PALETTE.navy);
        doc.rect(0, 0, W, 11, 'F');
        doc.setFillColor(...ctx.accentColor);
        doc.rect(0, 11, W, 0.9, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...PALETTE.white);
        doc.text('SRM AURA', M, 7.2);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(203, 213, 225);
        doc.text(ctx.runningTitle.slice(0, 85), W - M, 7.2, { align: 'right' });

        ctx.y = 17;
      }
    },
  };

  return ctx;
};

const finalizeFooters = (ctx: PdfLayoutCtx, subjectName: string) => {
  const { doc, W, H, M } = ctx;
  const totalPages = (doc as any).internal.getNumberOfPages();
  const dateStr = new Date().toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const safeSubject = cleanPdfText(subjectName);

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...PALETTE.slate200);
    doc.setLineWidth(0.25);
    doc.line(M, H - 10.5, W - M, H - 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.slate400);
    doc.text(`SRM Aura · ${safeSubject} · Generado el ${cleanPdfText(dateStr)}`, M, H - 6.3);
    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${p} de ${totalPages}`, W - M, H - 6.3, { align: 'right' });
  }
};

const drawPill = (
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  bg: Rgb,
  fg: Rgb,
  border?: Rgb,
  fontSize = 7.2
): number => {
  const clean = cleanPdfText(text);
  if (!clean) return 0;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  const tw = doc.getTextWidth(clean);
  const pw = tw + 5;
  const ph = 4.8;

  doc.setFillColor(...bg);
  if (border) {
    doc.setDrawColor(...border);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, y, pw, ph, 1.4, 1.4, 'FD');
  } else {
    doc.roundedRect(x, y, pw, ph, 1.4, 1.4, 'F');
  }

  doc.setTextColor(...fg);
  doc.text(clean, x + 2.5, y + 3.35);
  return pw;
};

const drawSectionTitle = (
  ctx: PdfLayoutCtx,
  title: string,
  badgeText?: string
) => {
  ctx.ensureSpace(14);
  ctx.y += 3;
  const { doc, M, contentW, accentColor } = ctx;

  doc.setFillColor(...PALETTE.slate100);
  doc.roundedRect(M, ctx.y, contentW, 7.5, 1.6, 1.6, 'F');

  doc.setFillColor(...accentColor);
  doc.roundedRect(M, ctx.y, 2.2, 7.5, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...PALETTE.navy);
  doc.text(cleanPdfText(title).toUpperCase(), M + 5, ctx.y + 5.1);

  if (badgeText) {
    const cleanB = cleanPdfText(badgeText);
    doc.setFontSize(7.5);
    const bw = doc.getTextWidth(cleanB) + 5;
    drawPill(
      doc,
      cleanB,
      M + contentW - bw - 2,
      ctx.y + 1.35,
      PALETTE.white,
      accentColor,
      PALETTE.slate200,
      7.2
    );
  }

  ctx.y += 10.2;
};

const drawContactTreeSection = (
  ctx: PdfLayoutCtx,
  treeNodes: ContactTreeNode[],
  empresas: Empresa[],
  highlightContactId?: string,
  contextCompanyId?: string
) => {
  const { doc, M, contentW } = ctx;

  if (treeNodes.length === 0) {
    ctx.ensureSpace(10);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.slate500);
    doc.text('No hay contactos registrados en este árbol.', M + 2, ctx.y + 3);
    ctx.y += 7;
    return;
  }

  for (const node of treeNodes) {
    const c = node.contacto;
    const indent = Math.min(node.depth * 6.5, 26);
    const cardX = M + indent;
    const cardW = contentW - indent;
    const isHighlighted = Boolean(highlightContactId && c.id === highlightContactId);

    // Pre-build lines to compute exact card height
    const contactChannels: string[] = [];
    if (c.telefono) contactChannels.push(`Tel: ${cleanPdfText(c.telefono)}`);
    (c.telefonosAdicionales || []).forEach((t) => {
      if (t.valor?.trim()) {
        contactChannels.push(`${cleanPdfText(t.etiqueta || 'Tel')}: ${cleanPdfText(t.valor)}`);
      }
    });
    if (c.email) contactChannels.push(`Email: ${cleanPdfText(c.email)}`);
    (c.emailsAdicionales || []).forEach((e) => {
      if (e.valor?.trim()) {
        contactChannels.push(`${cleanPdfText(e.etiqueta || 'Email')}: ${cleanPdfText(e.valor)}`);
      }
    });
    if (c.linkedin) contactChannels.push(`LinkedIn: ${cleanPdfText(c.linkedin)}`);
    if (c.cumpleanos) {
      const age = computeAge(c.cumpleanos);
      contactChannels.push(
        `Cumpleaños: ${formatDateEs(c.cumpleanos)}${age !== null ? ` (${age} años)` : ''}`
      );
    }

    const relsLines: string[] = (c.relacionesPersonales || []).map((r) => {
      const tipoLbl =
        r.tipo === 'otro' && r.etiquetaPersonalizada
          ? r.etiquetaPersonalizada
          : RELACION_PERSONAL_LABELS[r.tipo] || 'Relación';
      const parts = [`${cleanPdfText(tipoLbl)}: ${cleanPdfText(r.nombre)}`];
      if (r.fechaNacimiento) {
        const rAge = computeAge(r.fechaNacimiento);
        parts.push(
          `Nac: ${formatDateEs(r.fechaNacimiento)}${rAge !== null ? ` (${rAge}a)` : ''}`
        );
      }
      if (r.notas) parts.push(cleanPdfText(r.notas));
      return parts.join(' · ');
    });

    const otherEmpNames = Array.from(
      new Set([c.empresaId, ...(c.empresaIds || [])].filter((id) => id && id !== contextCompanyId))
    )
      .map((id) => empresas.find((e) => e.id === id)?.nombre)
      .filter(Boolean) as string[];

    const extraMetaParts: string[] = [];
    if (otherEmpNames.length > 0) {
      extraMetaParts.push(`Otras empresas vinculadas: ${cleanPdfText(otherEmpNames.join(', '))}`);
    }
    if (c.empresasAnteriores && c.empresasAnteriores.length > 0) {
      extraMetaParts.push(`Empresas anteriores: ${cleanPdfText(c.empresasAnteriores.join(', '))}`);
    }
    if (c.intereses && c.intereses.length > 0) {
      extraMetaParts.push(`Intereses: ${cleanPdfText(c.intereses.join(', '))}`);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const channelsWrapped =
      contactChannels.length > 0
        ? doc.splitTextToSize(contactChannels.join('   |   '), cardW - 9)
        : [];
    const metaWrapped =
      extraMetaParts.length > 0
        ? doc.splitTextToSize(extraMetaParts.join('   ·   '), cardW - 9)
        : [];
    const relsWrapped =
      relsLines.length > 0
        ? doc.splitTextToSize(
            `Relaciones personales: ${relsLines.join('   ;   ')}`,
            cardW - 9
          )
        : [];

    const cardH =
      8.5 +
      (channelsWrapped.length > 0 ? channelsWrapped.length * 3.5 + 1 : 0) +
      (relsWrapped.length > 0 ? relsWrapped.length * 3.5 + 1.2 : 0) +
      (metaWrapped.length > 0 ? metaWrapped.length * 3.4 + 1 : 0);

    ctx.ensureSpace(cardH + 3);

    // Draw vector tree connector elbow for child nodes
    if (node.depth > 0) {
      const elbowX = cardX - 3.5;
      const midY = ctx.y + 4.5;
      doc.setDrawColor(...PALETTE.indigoBorder);
      doc.setLineWidth(0.45);
      doc.line(elbowX, ctx.y - 1.5, elbowX, midY);
      doc.line(elbowX, midY, cardX - 0.8, midY);
      doc.setFillColor(...PALETTE.indigo);
      doc.circle(cardX - 0.8, midY, 0.65, 'F');
    }

    // Card surface
    doc.setFillColor(...(isHighlighted ? PALETTE.indigoSoft : PALETTE.white));
    doc.setDrawColor(...(isHighlighted ? PALETTE.indigo : PALETTE.slate200));
    doc.setLineWidth(isHighlighted ? 0.45 : 0.25);
    doc.roundedRect(cardX, ctx.y, cardW, cardH, 1.8, 1.8, 'FD');

    // Left depth color strip
    doc.setFillColor(
      ...(isHighlighted
        ? PALETTE.indigo
        : node.depth === 0
        ? PALETTE.navy
        : PALETTE.slate400)
    );
    doc.roundedRect(cardX, ctx.y, 1.5, cardH, 0.8, 0.8, 'F');

    let rowY = ctx.y + 4.8;

    // Name + Cargo
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...PALETTE.navy);
    const nameStr = cleanPdfText(c.nombre);
    doc.text(nameStr, cardX + 4, rowY);

    let cursorX = cardX + 4 + doc.getTextWidth(nameStr) + 2.5;
    if (c.cargo) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...PALETTE.slate600);
      const cargoStr = `- ${cleanPdfText(c.cargo)}`;
      doc.text(cargoStr, cursorX, rowY);
      cursorX += doc.getTextWidth(cargoStr) + 2.5;
    }

    // Right-side status / hierarchy pills
    let rightX = cardX + cardW - 2.5;
    if (isHighlighted) {
      const lbl = 'FICHA ACTUAL';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      const w = doc.getTextWidth(lbl) + 5;
      rightX -= w;
      drawPill(doc, lbl, rightX, ctx.y + 1.5, PALETTE.indigo, PALETTE.white, undefined, 6.8);
      rightX -= 1.5;
    }
    if (c.estado === 'inactivo') {
      const lbl = c.motivoInactivo ? `INACTIVO: ${c.motivoInactivo}` : 'INACTIVO';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      const w = doc.getTextWidth(cleanPdfText(lbl).slice(0, 26)) + 5;
      rightX -= w;
      drawPill(
        doc,
        lbl.slice(0, 26),
        rightX,
        ctx.y + 1.5,
        PALETTE.amberSoft,
        PALETTE.amber,
        PALETTE.amberBorder,
        6.8
      );
      rightX -= 1.5;
    }
    if (node.managerName) {
      const repStr = `Reporta a: ${cleanPdfText(node.managerName)}`;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...PALETTE.slate500);
      doc.text(repStr, rightX, rowY, { align: 'right' });
    }

    rowY += 4;

    if (channelsWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(...PALETTE.slate600);
      doc.text(channelsWrapped, cardX + 4, rowY);
      rowY += channelsWrapped.length * 3.5 + 0.8;
    }

    if (relsWrapped.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...PALETTE.indigo);
      doc.text(relsWrapped, cardX + 4, rowY);
      rowY += relsWrapped.length * 3.5 + 0.8;
    }

    if (metaWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...PALETTE.slate500);
      doc.text(metaWrapped, cardX + 4, rowY);
    }

    ctx.y += cardH + 2.2;
  }
};

const drawPrioritizedInteractionsSection = (
  ctx: PdfLayoutCtx,
  interaccionesList: Interaccion[],
  empresas: Empresa[],
  contactos: Contacto[]
) => {
  const { doc, M, contentW } = ctx;
  const { prioritized, openCount, totalCount } =
    sortInteractionsPrioritizingOpen(interaccionesList, 12);

  const badge =
    totalCount > 0
      ? `${openCount} abiertas · ${totalCount} totales`
      : '0 registradas';
  drawSectionTitle(
    ctx,
    'Últimas Interacciones (Priorizando Abiertas)',
    badge
  );

  if (prioritized.length === 0) {
    ctx.ensureSpace(9);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...PALETTE.slate500);
    doc.text('No hay interacciones registradas todavía.', M + 2, ctx.y + 3);
    ctx.y += 7;
    return;
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  for (const inter of prioritized) {
    const isOpen = inter.estado === 'pendiente';
    const isOverdue = Boolean(isOpen && inter.fechaLimite && inter.fechaLimite < todayIso);
    const stripeColor = isOverdue
      ? PALETTE.rose
      : isOpen
      ? PALETTE.amber
      : PALETTE.emerald;

    const cleanDesc = cleanPdfText(deduplicateRepeatedTextBlock(inter.descripcion));
    const cleanRes = cleanPdfText(deduplicateRepeatedTextBlock(inter.resolucion));
    const pasos = normalizePasosArray(inter.pasos, inter.fecha);

    const contIds = inter.contactoIds?.length
      ? inter.contactoIds
      : inter.contactoId
      ? [inter.contactoId]
      : [];
    const participantNames = contIds
      .map((id) => contactos.find((c) => c.id === id)?.nombre)
      .filter(Boolean) as string[];
    const empNames = Array.from(
      new Set([
        ...(inter.empresaIds || []).map((id) => empresas.find((e) => e.id === id)?.nombre),
        ...contIds
          .map((cid) => contactos.find((c) => c.id === cid)?.empresaId)
          .map((eid) => empresas.find((e) => e.id === eid)?.nombre),
      ])
    ).filter(Boolean) as string[];

    const metaSegments: string[] = [];
    if (inter.lugar) metaSegments.push(`Lugar: ${cleanPdfText(inter.lugar)}`);
    if (participantNames.length > 0) {
      metaSegments.push(`Participantes: ${cleanPdfText(participantNames.join(', '))}`);
    }
    if (empNames.length > 0) {
      metaSegments.push(`Empresas: ${cleanPdfText(empNames.join(', '))}`);
    }
    if (inter.tags && inter.tags.length > 0) {
      metaSegments.push(`Tags: ${cleanPdfText(inter.tags.join(', '))}`);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    const metaLines =
      metaSegments.length > 0
        ? doc.splitTextToSize(metaSegments.join('   ·   '), contentW - 10)
        : [];

    doc.setFontSize(8);
    const descLines = cleanDesc
      ? doc.splitTextToSize(cleanDesc, contentW - 10).slice(0, 6)
      : [];
    const resLines = cleanRes
      ? doc.splitTextToSize(`Resolución: ${cleanRes}`, contentW - 14).slice(0, 4)
      : [];

    const pasosHeight = pasos.length > 0 ? 5.2 + pasos.length * 4.4 : 0;
    const cardH =
      9.2 +
      (metaLines.length > 0 ? metaLines.length * 3.4 + 1 : 0) +
      (descLines.length > 0 ? descLines.length * 3.7 + 1.5 : 0) +
      (resLines.length > 0 ? resLines.length * 3.7 + 3.2 : 0) +
      pasosHeight;

    ctx.ensureSpace(cardH + 3);

    // Card background
    doc.setFillColor(...(isOpen ? PALETTE.white : PALETTE.slate50));
    doc.setDrawColor(
      ...(isOverdue
        ? PALETTE.roseBorder
        : isOpen
        ? PALETTE.amberBorder
        : PALETTE.slate200)
    );
    doc.setLineWidth(isOpen ? 0.35 : 0.25);
    doc.roundedRect(M, ctx.y, contentW, cardH, 2, 2, 'FD');

    // Left status accent stripe
    doc.setFillColor(...stripeColor);
    doc.roundedRect(M, ctx.y, 1.8, cardH, 0.9, 0.9, 'F');

    // Top row: Status pill + Tipo pill + Asunto + Dates on right
    let pillX = M + 4;
    const statusText = isOverdue
      ? 'ABIERTA · VENCIDA'
      : isOpen
      ? 'ABIERTA'
      : 'COMPLETADA';
    pillX +=
      drawPill(
        doc,
        statusText,
        pillX,
        ctx.y + 1.9,
        isOverdue
          ? PALETTE.roseSoft
          : isOpen
          ? PALETTE.amberSoft
          : PALETTE.emeraldSoft,
        stripeColor,
        isOverdue
          ? PALETTE.roseBorder
          : isOpen
          ? PALETTE.amberBorder
          : PALETTE.emeraldBorder,
        6.8
      ) + 1.8;

    const tipoLbl = INTERACCION_TIPO_LABELS[inter.tipo] || inter.tipo;
    pillX +=
      drawPill(
        doc,
        tipoLbl,
        pillX,
        ctx.y + 1.9,
        PALETTE.slate100,
        PALETTE.slate700,
        PALETTE.slate200,
        6.8
      ) + 2.5;

    // Right dates
    const dateInfo = [
      `Fecha: ${formatDateEs(inter.fecha)}`,
      ...(inter.fechaLimite ? [`Límite: ${formatDateEs(inter.fechaLimite)}`] : []),
    ].join('  |  ');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...(isOverdue ? PALETTE.rose : PALETTE.slate600));
    doc.text(dateInfo, M + contentW - 3.5, ctx.y + 5.2, { align: 'right' });

    const maxTitleW = Math.max(40, M + contentW - doc.getTextWidth(dateInfo) - pillX - 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...PALETTE.navy);
    const shortTitle = doc.splitTextToSize(cleanPdfText(inter.asunto), maxTitleW)[0] || '';
    doc.text(shortTitle, pillX, ctx.y + 5.3);

    let iy = ctx.y + 9.2;

    if (metaLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...PALETTE.slate500);
      doc.text(metaLines, M + 4.5, iy);
      iy += metaLines.length * 3.4 + 1;
    }

    if (descLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.slate700);
      doc.text(descLines, M + 4.5, iy);
      iy += descLines.length * 3.7 + 1.2;
    }

    if (resLines.length > 0) {
      const boxH = resLines.length * 3.7 + 2.2;
      doc.setFillColor(...PALETTE.emeraldSoft);
      doc.setDrawColor(...PALETTE.emeraldBorder);
      doc.setLineWidth(0.2);
      doc.roundedRect(M + 4, iy - 2.6, contentW - 8, boxH, 1.2, 1.2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...PALETTE.emerald);
      doc.text(resLines, M + 6, iy + 0.3);
      iy += boxH + 1.2;
    }

    if (pasos.length > 0) {
      const doneCount = pasos.filter((p) => p.completado).length;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(...PALETTE.slate500);
      doc.text(
        `PRÓXIMAS ACCIONES (${doneCount}/${pasos.length} COMPLETADAS):`,
        M + 4.5,
        iy + 0.8
      );
      iy += 4.3;

      for (const paso of pasos) {
        const boxX = M + 5;
        const boxY = iy - 2.5;
        if (paso.completado) {
          doc.setFillColor(...PALETTE.emerald);
          doc.roundedRect(boxX, boxY, 3, 3, 0.6, 0.6, 'F');
          // Vector checkmark
          doc.setDrawColor(...PALETTE.white);
          doc.setLineWidth(0.45);
          doc.line(boxX + 0.65, boxY + 1.55, boxX + 1.25, boxY + 2.2);
          doc.line(boxX + 1.25, boxY + 2.2, boxX + 2.4, boxY + 0.85);
        } else {
          doc.setFillColor(...PALETTE.white);
          doc.setDrawColor(...PALETTE.slate400);
          doc.setLineWidth(0.3);
          doc.roundedRect(boxX, boxY, 3, 3, 0.6, 0.6, 'FD');
        }

        const stepDate = paso.fecha ? formatDateEs(paso.fecha) : '';
        if (stepDate) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(...PALETTE.slate500);
          doc.text(stepDate, M + contentW - 4.5, iy, { align: 'right' });
        }

        doc.setFont('helvetica', paso.completado ? 'normal' : 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(
          ...(paso.completado ? PALETTE.slate400 : PALETTE.navySoft)
        );
        const maxStepW = contentW - 16 - (stepDate ? 22 : 0);
        const stepLine =
          doc.splitTextToSize(cleanPdfText(paso.texto), maxStepW)[0] || '';
        doc.text(stepLine, boxX + 4.5, iy);
        iy += 4.3;
      }
    }

    ctx.y += cardH + 2.6;
  }
};

const drawKeyValueGridCard = (
  ctx: PdfLayoutCtx,
  items: { label: string; value: string }[],
  columns: 2 | 3 = 3
) => {
  const valid = items.filter((i) => cleanPdfText(i.value).length > 0);
  if (valid.length === 0) return;

  const { doc, M, contentW } = ctx;
  const colW = (contentW - 8) / columns;
  const rowsCount = Math.ceil(valid.length / columns);
  const cardH = rowsCount * 9.5 + 4;

  ctx.ensureSpace(cardH + 2);
  doc.setFillColor(...PALETTE.slate50);
  doc.setDrawColor(...PALETTE.slate200);
  doc.setLineWidth(0.25);
  doc.roundedRect(M, ctx.y, contentW, cardH, 2, 2, 'FD');

  valid.forEach((item, idx) => {
    const r = Math.floor(idx / columns);
    const c = idx % columns;
    const x = M + 4 + c * colW;
    const y = ctx.y + 5 + r * 9.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...PALETTE.slate400);
    doc.text(cleanPdfText(item.label).toUpperCase(), x, y);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...PALETTE.navy);
    const line = doc.splitTextToSize(cleanPdfText(item.value), colW - 3)[0] || '';
    doc.text(line, x, y + 3.9);
  });

  ctx.y += cardH + 2.5;
};

const drawNotesSection = (
  ctx: PdfLayoutCtx,
  notas?: string,
  notasHistorial?: { texto: string; fecha: string; anulada?: boolean }[]
) => {
  const cleanMain = cleanPdfText(deduplicateRepeatedTextBlock(notas));
  const activeHistory = (notasHistorial || []).filter(
    (n) => !n.anulada && cleanPdfText(n.texto).length > 0
  );
  if (!cleanMain && activeHistory.length === 0) return;

  drawSectionTitle(ctx, 'Notas y Observaciones');
  const { doc, M, contentW } = ctx;

  if (cleanMain) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const lines = doc.splitTextToSize(cleanMain, contentW - 8);
    const boxH = lines.length * 4 + 4.5;
    ctx.ensureSpace(boxH + 2);

    doc.setFillColor(...PALETTE.slate50);
    doc.setDrawColor(...PALETTE.slate200);
    doc.setLineWidth(0.25);
    doc.roundedRect(M, ctx.y, contentW, boxH, 1.8, 1.8, 'FD');

    doc.setTextColor(...PALETTE.slate700);
    doc.text(lines, M + 4, ctx.y + 4.8);
    ctx.y += boxH + 2.2;
  }

  for (const h of activeHistory.slice(0, 8)) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    const prefix = `[${formatDateEs(h.fecha)}] `;
    const lines = doc.splitTextToSize(prefix + cleanPdfText(h.texto), contentW - 8);
    const hBox = lines.length * 3.7 + 3;
    ctx.ensureSpace(hBox + 1.5);

    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.slate200);
    doc.roundedRect(M, ctx.y, contentW, hBox, 1.4, 1.4, 'FD');
    doc.setTextColor(...PALETTE.slate600);
    doc.text(lines, M + 4, ctx.y + 3.9);
    ctx.y += hBox + 1.5;
  }
};

// ═════════════════════════════════════════════════════════════════════════════
// 1. EXPORTAR FICHA EJECUTIVA DE PROVEEDOR / EMPRESA EN PDF
// ═════════════════════════════════════════════════════════════════════════════

export const generateCompanyReportPDF = async (
  emp: Empresa,
  allEmpresas: Empresa[],
  allContactos: Contacto[],
  allInteracciones: Interaccion[],
  allRelaciones: Relacion[],
  docsEmp: Documento[],
  scoreInfo?: { nivel: string; label: string; dias: number | null }
): Promise<void> => {
  // 1. Resolve coordinates & render high-DPI map thumbnail in background
  const coords = await resolveCompanyCoords(emp);
  const mapDataUrl = await renderMapThumbnailDataUrl(emp, coords);

  // 2. Collect related entities
  const contactosEmp = allContactos.filter(
    (c) => c.empresaId === emp.id || (emp.id && c.empresaIds?.includes(emp.id))
  );
  const contactIdSet = new Set(contactosEmp.map((c) => c.id).filter(Boolean));

  const interaccionesEmp = allInteracciones.filter((i) => {
    if (emp.id && i.empresaIds?.includes(emp.id)) return true;
    const cIds = i.contactoIds?.length
      ? i.contactoIds
      : i.contactoId
      ? [i.contactoId]
      : [];
    return cIds.some((cid) => contactIdSet.has(cid));
  });

  const relacionesEmp = allRelaciones.filter(
    (r) => r.fabricanteId === emp.id || r.distribuidorId === emp.id
  );
  const groupPeers = emp.grupo?.trim()
    ? allEmpresas.filter(
        (e) =>
          e.id !== emp.id &&
          e.grupo?.trim().toLowerCase() === emp.grupo!.trim().toLowerCase()
      )
    : [];

  const ctx = createPdfLayout(
    `Ficha de Proveedor · ${emp.nombre}`,
    PALETTE.indigo
  );
  const { doc, W, M, contentW } = ctx;

  // ── HERO HEADER BANNER ──
  doc.setFillColor(...PALETTE.navy);
  doc.rect(0, 0, W, 33, 'F');
  doc.setFillColor(...PALETTE.indigo);
  doc.rect(0, 33, W, 1.3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(165, 180, 252); // indigo-300
  doc.text('FICHA EJECUTIVA DE PROVEEDOR · SRM AURA', M, 8.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...PALETTE.white);
  const titleLine = doc.splitTextToSize(cleanPdfText(emp.nombre), contentW - 45)[0] || '';
  doc.text(titleLine, M, 17);

  // Header badges row
  let hx = M;
  const estadoMeta = EMPRESA_ESTADO_META[emp.estado] || EMPRESA_ESTADO_META.prospecto;
  hx += drawPill(doc, estadoMeta.label, hx, 21.5, estadoMeta.bg, estadoMeta.fg, undefined, 7.2) + 2;

  const rolesText = [emp.tipo, ...(emp.esTambien || [])]
    .filter(Boolean)
    .map((r) => r.toUpperCase())
    .join(' + ');
  hx +=
    drawPill(
      doc,
      rolesText,
      hx,
      21.5,
      PALETTE.navySoft,
      PALETTE.white,
      undefined,
      7.2
    ) + 2;

  if (emp.grupo) {
    hx +=
      drawPill(
        doc,
        `GRUPO: ${emp.grupo}`,
        hx,
        21.5,
        PALETTE.indigoDark,
        [224, 231, 255],
        undefined,
        7.2
      ) + 2;
  }

  if (scoreInfo?.label) {
    drawPill(
      doc,
      `Actividad: ${scoreInfo.label}`,
      hx,
      21.5,
      PALETTE.navySoft,
      [203, 213, 225],
      undefined,
      7
    );
  }

  // Top-right KPI summary box in header
  const openIntersCount = interaccionesEmp.filter((i) => i.estado === 'pendiente').length;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PALETTE.white);
  doc.text(
    `${contactosEmp.length} Contactos · ${interaccionesEmp.length} Interacciones`,
    W - M,
    15,
    { align: 'right' }
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${openIntersCount} abiertas · ${docsEmp.length} documentos`,
    W - M,
    20,
    { align: 'right' }
  );

  ctx.y = 39;

  // ── TOP BLOCK: IDENTIFICACIÓN & CONTACTO (Left) + MINIATURA DEL MAPA (Right) ──
  const mapW = 74;
  const leftW = contentW - mapW - 4;
  const topBlockH = 46;

  doc.setFillColor(...PALETTE.slate50);
  doc.setDrawColor(...PALETTE.slate200);
  doc.setLineWidth(0.25);
  doc.roundedRect(M, ctx.y, leftW, topBlockH, 2.2, 2.2, 'FD');

  let ly = ctx.y + 5.5;
  const drawLeftRow = (lbl: string, val?: string | null) => {
    const cleanV = cleanPdfText(val);
    if (!cleanV || ly > ctx.y + topBlockH - 3) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PALETTE.slate500);
    doc.text(`${lbl}:`, M + 4, ly);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PALETTE.navy);
    const wrapped = doc.splitTextToSize(cleanV, leftW - 30).slice(0, 2);
    doc.text(wrapped, M + 27, ly);
    ly += wrapped.length * 3.8 + 1.2;
  };

  const nitAndVies = [
    emp.nit || 'Sin CIF/NIF',
    emp.viesValido === true
      ? '(VIES Validado)'
      : emp.viesValido === false
      ? '(VIES No válido)'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  drawLeftRow('CIF / VAT', nitAndVies);
  if (emp.duns) drawLeftRow('D-U-N-S', emp.duns);
  drawLeftRow(
    'Dirección',
    [emp.direccion, emp.cp, emp.ciudad, emp.provincia, emp.pais]
      .filter(Boolean)
      .join(', ')
  );
  drawLeftRow('Teléfono', emp.telefono);
  drawLeftRow('Email', emp.email);
  drawLeftRow('Web', emp.web);
  if (emp.fecha_creacion) {
    drawLeftRow('Alta SRM', formatDateEs(emp.fecha_creacion.slice(0, 10)));
  }

  // Right Map Card
  const mapX = M + leftW + 4;
  doc.setFillColor(...PALETTE.white);
  doc.setDrawColor(...PALETTE.slate200);
  doc.setLineWidth(0.3);
  doc.roundedRect(mapX, ctx.y, mapW, topBlockH, 2.2, 2.2, 'FD');

  if (mapDataUrl) {
    try {
      doc.addImage(mapDataUrl, 'PNG', mapX + 1, ctx.y + 1, mapW - 2, topBlockH - 2);
    } catch {
      // ignore image embed error
    }
  }

  ctx.y += topBlockH + 3.5;

  // ── CORPORATE, FINANCIAL & COMMERCIAL TERMS GRID ──
  const corpItems = [
    { label: 'Forma Jurídica', value: emp.formaJuridica || '' },
    { label: 'Año Fundación', value: emp.anoFundacion || '' },
    { label: 'Plantilla / Empleados', value: emp.empleados || '' },
    { label: 'Facturación Anual', value: emp.facturacion || '' },
    { label: 'Capital Social', value: emp.capitalSocial || '' },
    { label: 'Actividad CNAE', value: emp.cnae || '' },
    { label: 'Plazo de Pago', value: emp.plazoPago || '' },
    { label: 'Método de Pago', value: emp.metodoPago || '' },
    { label: 'Cuenta / IBAN', value: emp.iban || '' },
    ...(emp.viesNombreOficial
      ? [{ label: 'Razón Social VIES', value: emp.viesNombreOficial }]
      : []),
    ...(emp.viesFechaConsulta
      ? [{ label: 'Consulta VIES', value: formatDateEs(emp.viesFechaConsulta.slice(0, 10)) }]
      : []),
  ];

  if (corpItems.some((i) => cleanPdfText(i.value).length > 0)) {
    drawSectionTitle(ctx, 'Datos Corporativos, Financieros y Condiciones Comerciales');
    drawKeyValueGridCard(ctx, corpItems, 3);
  }

  // ── PERFORMANCE EVALUATION (OTIF / Calidad / Flexibilidad) ──
  if (emp.evaluacion) {
    const ev = emp.evaluacion;
    const avg = ((ev.plazos + ev.calidad + ev.flexibilidad) / 3).toFixed(1);
    drawSectionTitle(ctx, 'Evaluación de Desempeño y Homologación', `Media: ${avg} / 5.0`);

    const commentLines = ev.comentarios
      ? doc.splitTextToSize(cleanPdfText(ev.comentarios), contentW - 10)
      : [];
    const evalH = 14 + (commentLines.length > 0 ? commentLines.length * 3.6 + 3 : 0);
    ctx.ensureSpace(evalH + 2);

    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.slate200);
    doc.roundedRect(M, ctx.y, contentW, evalH, 2, 2, 'FD');

    const metrics = [
      { name: 'Plazos (OTIF)', score: ev.plazos },
      { name: 'Calidad', score: ev.calidad },
      { name: 'Flexibilidad', score: ev.flexibilidad },
    ];
    const mColW = (contentW - 10) / 3;

    metrics.forEach((m, idx) => {
      const mx = M + 4 + idx * mColW;
      const my = ctx.y + 5.2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...PALETTE.slate700);
      doc.text(`${m.name}: ${m.score}/5`, mx, my);

      // Progress bar background
      const barW = mColW - 8;
      doc.setFillColor(...PALETTE.slate200);
      doc.roundedRect(mx, my + 2, barW, 2.4, 1, 1, 'F');

      const fillCol =
        m.score >= 4
          ? PALETTE.emerald
          : m.score >= 3
          ? PALETTE.indigo
          : PALETTE.rose;
      doc.setFillColor(...fillCol);
      doc.roundedRect(
        mx,
        my + 2,
        Math.max(3, (Math.min(5, Math.max(0, m.score)) / 5) * barW),
        2.4,
        1,
        1,
        'F'
      );
    });

    if (commentLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...PALETTE.slate600);
      doc.text(commentLines, M + 4, ctx.y + 14.5);
    }

    ctx.y += evalH + 2.5;
  }

  // ── TAGS, UNSPSC & SECONDARY LOCATIONS ──
  const hasTags = Boolean(emp.tags && emp.tags.length > 0);
  const hasUnspsc = Boolean(emp.unspscCodes && emp.unspscCodes.length > 0);
  const hasOtherDirs = Boolean(emp.otrasDirecciones && emp.otrasDirecciones.length > 0);

  if (hasTags || hasUnspsc || hasOtherDirs) {
    drawSectionTitle(ctx, 'Clasificación, Categorías UNSPSC y Sedes Adicionales');

    if (hasTags || hasUnspsc) {
      const lines: string[] = [];
      if (hasTags) {
        lines.push(`Etiquetas / Materiales: ${cleanPdfText(emp.tags.join(', '))}`);
      }
      if (hasUnspsc) {
        const unspscStr = (emp.unspscCodes || [])
          .map((u) => `${u.code} - ${u.name}`)
          .join('  ;  ');
        lines.push(`Códigos UNSPSC: ${cleanPdfText(unspscStr)}`);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      const wrapped = doc.splitTextToSize(lines.join('\n'), contentW - 8);
      const h = wrapped.length * 3.8 + 4.5;
      ctx.ensureSpace(h + 2);

      doc.setFillColor(...PALETTE.slate50);
      doc.setDrawColor(...PALETTE.slate200);
      doc.roundedRect(M, ctx.y, contentW, h, 1.8, 1.8, 'FD');
      doc.setTextColor(...PALETTE.slate700);
      doc.text(wrapped, M + 4, ctx.y + 4.5);
      ctx.y += h + 2;
    }

    if (hasOtherDirs) {
      for (const dir of emp.otrasDirecciones || []) {
        const addrLine = [
          dir.direccion,
          dir.cp,
          dir.ciudad,
          dir.provincia,
          dir.pais,
          dir.telefono ? `Tel: ${dir.telefono}` : '',
          dir.notas ? `(${dir.notas})` : '',
        ]
          .filter(Boolean)
          .join(', ');
        ctx.ensureSpace(8.5);
        doc.setFillColor(...PALETTE.white);
        doc.setDrawColor(...PALETTE.slate200);
        doc.roundedRect(M, ctx.y, contentW, 7.2, 1.4, 1.4, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(...PALETTE.indigo);
        const sedeLbl = cleanPdfText(dir.nombre || 'Sede secundaria');
        doc.text(sedeLbl, M + 3.5, ctx.y + 4.8);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...PALETTE.slate700);
        const maxW = contentW - doc.getTextWidth(sedeLbl) - 10;
        const shortAddr = doc.splitTextToSize(cleanPdfText(addrLine), maxW)[0] || '';
        doc.text(shortAddr, M + 6 + doc.getTextWidth(sedeLbl), ctx.y + 4.8);
        ctx.y += 8.6;
      }
    }
  }

  // ── COMMERCIAL B2B RELATIONSHIPS & GROUP PEERS ──
  if (relacionesEmp.length > 0 || groupPeers.length > 0) {
    drawSectionTitle(
      ctx,
      'Red de Relaciones Comerciales y Grupo Empresarial',
      `${relacionesEmp.length + groupPeers.length} vínculos`
    );

    for (const rel of relacionesEmp) {
      const isFab = rel.fabricanteId === emp.id;
      const partnerId = isFab ? rel.distribuidorId : rel.fabricanteId;
      const partner = allEmpresas.find((e) => e.id === partnerId);
      const roleDesc = isFab ? 'Distribuidor vinculado' : 'Fabricante representado';

      ctx.ensureSpace(9);
      doc.setFillColor(...PALETTE.white);
      doc.setDrawColor(...PALETTE.slate200);
      doc.roundedRect(M, ctx.y, contentW, 7.8, 1.5, 1.5, 'FD');

      let rx = M + 3.5;
      rx +=
        drawPill(
          doc,
          roleDesc,
          rx,
          ctx.y + 1.5,
          PALETTE.indigoSoft,
          PALETTE.indigo,
          PALETTE.indigoBorder,
          6.8
        ) + 2;

      if (rel.preferente === 'si') {
        rx +=
          drawPill(
            doc,
            'PREFERENTE',
            rx,
            ctx.y + 1.5,
            PALETTE.emeraldSoft,
            PALETTE.emerald,
            PALETTE.emeraldBorder,
            6.8
          ) + 2;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...PALETTE.navy);
      const pName = cleanPdfText(partner?.nombre || 'Empresa asociada');
      doc.text(pName, rx, ctx.y + 5.1);

      if (rel.notas) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...PALETTE.slate500);
        const noteShort =
          doc.splitTextToSize(cleanPdfText(rel.notas), 75)[0] || '';
        doc.text(noteShort, M + contentW - 3.5, ctx.y + 5.1, { align: 'right' });
      }
      ctx.y += 9.2;
    }

    if (groupPeers.length > 0) {
      ctx.ensureSpace(8.5);
      const peersText = `Empresas del mismo grupo (${cleanPdfText(emp.grupo)}): ${cleanPdfText(
        groupPeers.map((g) => g.nombre).join(', ')
      )}`;
      const lines = doc.splitTextToSize(peersText, contentW - 8);
      const bh = lines.length * 3.7 + 4;
      doc.setFillColor(...PALETTE.indigoSoft);
      doc.setDrawColor(...PALETTE.indigoBorder);
      doc.roundedRect(M, ctx.y, contentW, bh, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...PALETTE.indigoDark);
      doc.text(lines, M + 4, ctx.y + 4.3);
      ctx.y += bh + 2;
    }
  }

  // ── HIERARCHICAL CONTACT TREE & THEIR RELATIONSHIPS ──
  const treeNodes = buildOrderedContactTree(contactosEmp, allContactos);
  drawSectionTitle(
    ctx,
    'Árbol de Contactos (Organigrama) y sus Relaciones',
    `${contactosEmp.length} contactos`
  );
  drawContactTreeSection(ctx, treeNodes, allEmpresas, undefined, emp.id);

  // ── PRIORITIZED INTERACTIONS (OPEN FIRST) ──
  drawPrioritizedInteractionsSection(
    ctx,
    interaccionesEmp,
    allEmpresas,
    allContactos
  );

  // ── NOTES & HISTORY ──
  drawNotesSection(ctx, emp.notas, emp.notasHistorial);

  // ── DOCUMENTS & CERTIFICATIONS ──
  if (docsEmp.length > 0) {
    drawSectionTitle(
      ctx,
      'Documentación y Certificaciones Vinculadas',
      `${docsEmp.length} archivos`
    );
    for (const d of docsEmp) {
      ctx.ensureSpace(8.5);
      doc.setFillColor(...PALETTE.white);
      doc.setDrawColor(...PALETTE.slate200);
      doc.roundedRect(M, ctx.y, contentW, 7.2, 1.4, 1.4, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.navy);
      doc.text(cleanPdfText(d.nombre), M + 3.5, ctx.y + 4.7);

      if (d.fechaCaducidad) {
        const fCad = new Date(d.fechaCaducidad + 'T12:00:00');
        const dias = Math.ceil((fCad.getTime() - Date.now()) / 86400000);
        const fStr = formatDateEs(d.fechaCaducidad);
        const statusStr =
          dias < 0
            ? `CADUCADO (${fStr})`
            : dias <= 30
            ? `CADUCA EN ${dias}D (${fStr})`
            : `Vigente hasta ${fStr}`;
        const col =
          dias < 0 ? PALETTE.rose : dias <= 30 ? PALETTE.amber : PALETTE.emerald;
        const bg =
          dias < 0
            ? PALETTE.roseSoft
            : dias <= 30
            ? PALETTE.amberSoft
            : PALETTE.emeraldSoft;
        const sw = doc.getTextWidth(statusStr) + 6;
        drawPill(doc, statusStr, M + contentW - sw - 2, ctx.y + 1.2, bg, col, undefined, 6.8);
      }
      ctx.y += 8.6;
    }
  }

  finalizeFooters(ctx, emp.nombre);
  const safeFile =
    cleanPdfText(emp.nombre)
      .replace(/[^a-zA-Z0-9ÁÉÍÓÚáéíóúñÑ]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'proveedor';
  doc.save(`ficha_proveedor_${safeFile}.pdf`);
};

// ═════════════════════════════════════════════════════════════════════════════
// 2. EXPORTAR FICHA EJECUTIVA DE CONTACTO EN PDF
// ═════════════════════════════════════════════════════════════════════════════

export const generateContactReportPDF = async (
  contacto: Contacto,
  allEmpresas: Empresa[],
  allContactos: Contacto[],
  allInteracciones: Interaccion[],
  allRelaciones: Relacion[]
): Promise<void> => {
  const primaryEmpresa = allEmpresas.find((e) => e.id === contacto.empresaId);
  const extraEmpresas = (contacto.empresaIds || [])
    .filter((id) => id && id !== contacto.empresaId)
    .map((id) => allEmpresas.find((e) => e.id === id))
    .filter(Boolean) as Empresa[];

  // Build org-chart tree for the contact's primary company (or direct lineage if no company)
  const companyPeers = primaryEmpresa?.id
    ? allContactos.filter(
        (c) =>
          c.empresaId === primaryEmpresa.id ||
          c.empresaIds?.includes(primaryEmpresa.id!)
      )
    : allContactos.filter(
        (c) =>
          c.id === contacto.id ||
          c.id === contacto.reportaA ||
          (contacto.id && c.reportaA === contacto.id)
      );

  const treeNodes = buildOrderedContactTree(companyPeers, allContactos);

  const interaccionesContacto = allInteracciones.filter((i) => {
    const ids = i.contactoIds?.length
      ? i.contactoIds
      : i.contactoId
      ? [i.contactoId]
      : [];
    return Boolean(contacto.id && ids.includes(contacto.id));
  });

  const ctx = createPdfLayout(
    `Ficha de Contacto · ${contacto.nombre}`,
    PALETTE.indigo
  );
  const { doc, W, M, contentW } = ctx;

  // ── HERO HEADER BANNER ──
  doc.setFillColor(...PALETTE.indigoDark);
  doc.rect(0, 0, W, 34, 'F');
  doc.setFillColor(...PALETTE.indigo);
  doc.rect(0, 34, W, 1.3, 'F');

  // Avatar circle (photo if base64 data URI, else crisp initials monogram)
  const avatarX = M + 9;
  const avatarY = 17;
  let drewPhoto = false;
  if (contacto.foto && /^data:image\/(png|jpe?g|webp);base64,/i.test(contacto.foto)) {
    try {
      const fmt = contacto.foto.toLowerCase().includes('png') ? 'PNG' : 'JPEG';
      doc.setFillColor(...PALETTE.white);
      doc.circle(avatarX, avatarY, 9.6, 'F');
      doc.addImage(contacto.foto, fmt, avatarX - 9, avatarY - 9, 18, 18);
      drewPhoto = true;
    } catch {
      drewPhoto = false;
    }
  }
  if (!drewPhoto) {
    doc.setFillColor(...PALETTE.indigo);
    doc.setDrawColor(165, 180, 252);
    doc.setLineWidth(0.5);
    doc.circle(avatarX, avatarY, 9.2, 'FD');

    const initials = cleanPdfText(contacto.nombre)
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...PALETTE.white);
    doc.text(initials || 'C', avatarX, avatarY + 1.5, { align: 'center' });
  }

  const textStartX = M + 23;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(199, 210, 254);
  doc.text('FICHA EJECUTIVA DE CONTACTO · SRM AURA', textStartX, 8.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.setTextColor(...PALETTE.white);
  const cNameLine =
    doc.splitTextToSize(cleanPdfText(contacto.nombre), contentW - 65)[0] || '';
  doc.text(cNameLine, textStartX, 16.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(224, 231, 255);
  const subHeader = [
    contacto.cargo || 'Sin cargo especificado',
    primaryEmpresa?.nombre ? `en ${primaryEmpresa.nombre}` : 'Sin empresa asignada',
  ].join(' · ');
  doc.text(cleanPdfText(subHeader).slice(0, 80), textStartX, 22);

  // Header status pills
  let chx = textStartX;
  const isInactive = contacto.estado === 'inactivo';
  chx +=
    drawPill(
      doc,
      isInactive
        ? `INACTIVO${contacto.motivoInactivo ? ` · ${contacto.motivoInactivo}` : ''}`
        : 'CONTACTO ACTIVO',
      chx,
      25.2,
      isInactive ? PALETTE.amberSoft : PALETTE.emeraldSoft,
      isInactive ? PALETTE.amber : PALETTE.emerald,
      undefined,
      7
    ) + 2;

  if (primaryEmpresa) {
    chx +=
      drawPill(
        doc,
        `${primaryEmpresa.tipo.toUpperCase()} · ${primaryEmpresa.estado.toUpperCase()}`,
        chx,
        25.2,
        PALETTE.navy,
        PALETTE.white,
        undefined,
        7
      ) + 2;
  }

  // Right KPI block in header
  const openCount = interaccionesContacto.filter((i) => i.estado === 'pendiente').length;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...PALETTE.white);
  doc.text(`${interaccionesContacto.length} Interacciones`, W - M, 15, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(199, 210, 254);
  doc.text(
    `${openCount} abiertas · ${(contacto.relacionesPersonales || []).length} relaciones`,
    W - M,
    20,
    { align: 'right' }
  );

  ctx.y = 40;

  // ── CHANNELS & PROFILE COMPLETE DATA ──
  drawSectionTitle(ctx, 'Canales de Contacto y Datos Completos de la Ficha');

  const managerObj = contacto.reportaA
    ? allContactos.find((x) => x.id === contacto.reportaA)
    : undefined;
  const directReports = contacto.id
    ? allContactos.filter((x) => x.reportaA === contacto.id)
    : [];

  const allPhonesFormatted = [
    ...(contacto.telefono ? [`Principal: ${contacto.telefono}`] : []),
    ...(contacto.telefonosAdicionales || [])
      .filter((t) => t.valor?.trim())
      .map((t) => `${t.etiqueta || 'Otro'}: ${t.valor}`),
  ].join('  |  ');

  const allEmailsFormatted = [
    ...(contacto.email ? [`Principal: ${contacto.email}`] : []),
    ...(contacto.emailsAdicionales || [])
      .filter((e) => e.valor?.trim())
      .map((e) => `${e.etiqueta || 'Otro'}: ${e.valor}`),
  ].join('  |  ');

  const age = computeAge(contacto.cumpleanos);
  const cumpleStr = contacto.cumpleanos
    ? `${formatDateEs(contacto.cumpleanos)}${age !== null ? ` (${age} años)` : ''}`
    : '';

  drawKeyValueGridCard(
    ctx,
    [
      { label: 'Empresa Principal', value: primaryEmpresa?.nombre || 'Sin empresa' },
      { label: 'Cargo / Puesto', value: contacto.cargo || '' },
      { label: 'Reporta Jerárquicamente a', value: managerObj?.nombre || '' },
      {
        label: 'Personas a su Cargo',
        value:
          directReports.length > 0
            ? directReports.map((d) => d.nombre).join(', ')
            : '',
      },
      { label: 'Cumpleaños', value: cumpleStr },
      {
        label: 'Fecha de Alta',
        value: contacto.fecha_creacion
          ? formatDateEs(contacto.fecha_creacion.slice(0, 10))
          : '',
      },
      ...(primaryEmpresa?.ciudad
        ? [
            {
              label: 'Ubicación Empresa',
              value: [primaryEmpresa.ciudad, primaryEmpresa.provincia, primaryEmpresa.pais]
                .filter(Boolean)
                .join(', '),
            },
          ]
        : []),
      ...(extraEmpresas.length > 0
        ? [
            {
              label: 'Otras Empresas Asociadas',
              value: extraEmpresas.map((e) => e.nombre).join(', '),
            },
          ]
        : []),
      ...(contacto.empresaConocido && contacto.empresaConocido.length > 0
        ? [
            {
              label: 'Dónde se Conoció / Origen',
              value: contacto.empresaConocido.join(', '),
            },
          ]
        : []),
    ],
    3
  );

  // Detailed multi-line block for all phones, emails, LinkedIn, career, interests & tags
  const detailRows: { label: string; value: string }[] = [
    { label: 'Teléfonos', value: allPhonesFormatted },
    { label: 'Correos', value: allEmailsFormatted },
    { label: 'LinkedIn', value: contacto.linkedin || '' },
    {
      label: 'Trayectoria anterior',
      value: (contacto.empresasAnteriores || []).join(', '),
    },
    { label: 'Intereses', value: (contacto.intereses || []).join(', ') },
    { label: 'Etiquetas', value: (contacto.tags || []).join(', ') },
  ].filter((r) => cleanPdfText(r.value).length > 0);

  if (detailRows.length > 0) {
    let totalBoxH = 4;
    const prepared = detailRows.map((r) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const lines = doc.splitTextToSize(cleanPdfText(r.value), contentW - 38);
      const h = Math.max(lines.length * 3.8, 4.2) + 1.2;
      totalBoxH += h;
      return { label: r.label, lines, h };
    });

    ctx.ensureSpace(totalBoxH + 2);
    doc.setFillColor(...PALETTE.white);
    doc.setDrawColor(...PALETTE.slate200);
    doc.setLineWidth(0.25);
    doc.roundedRect(M, ctx.y, contentW, totalBoxH, 2, 2, 'FD');

    let ry = ctx.y + 5;
    for (const item of prepared) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...PALETTE.slate500);
      doc.text(`${cleanPdfText(item.label)}:`, M + 4, ry);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...PALETTE.navy);
      doc.text(item.lines, M + 34, ry);
      ry += item.h;
    }

    ctx.y += totalBoxH + 2.5;
  }

  // ── PERSONAL & FAMILY RELATIONSHIPS + COMPANY B2B CONTEXT ──
  const personalRels = contacto.relacionesPersonales || [];
  const companyB2bRels = primaryEmpresa?.id
    ? allRelaciones.filter(
        (r) =>
          r.fabricanteId === primaryEmpresa.id ||
          r.distribuidorId === primaryEmpresa.id
      )
    : [];

  if (personalRels.length > 0 || companyB2bRels.length > 0) {
    drawSectionTitle(
      ctx,
      'Relaciones Personales, Entorno Familiar y Vínculos Comerciales',
      `${personalRels.length + companyB2bRels.length} relaciones`
    );

    for (const rel of personalRels) {
      const tipoLbl =
        rel.tipo === 'otro' && rel.etiquetaPersonalizada
          ? rel.etiquetaPersonalizada
          : RELACION_PERSONAL_LABELS[rel.tipo] || 'Entorno';
      const relAge = computeAge(rel.fechaNacimiento);
      const nacInfo = rel.fechaNacimiento
        ? `Nacimiento: ${formatDateEs(rel.fechaNacimiento)}${
            relAge !== null ? ` (${relAge} años)` : ''
          }`
        : '';

      ctx.ensureSpace(9);
      doc.setFillColor(...PALETTE.white);
      doc.setDrawColor(...PALETTE.indigoBorder);
      doc.setLineWidth(0.25);
      doc.roundedRect(M, ctx.y, contentW, 7.8, 1.5, 1.5, 'FD');

      let rx = M + 3.5;
      rx +=
        drawPill(
          doc,
          tipoLbl,
          rx,
          ctx.y + 1.5,
          PALETTE.indigoSoft,
          PALETTE.indigo,
          PALETTE.indigoBorder,
          6.8
        ) + 2.5;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...PALETTE.navy);
      const rName = cleanPdfText(rel.nombre);
      doc.text(rName, rx, ctx.y + 5.1);
      rx += doc.getTextWidth(rName) + 3;

      if (rel.notas) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.7);
        doc.setTextColor(...PALETTE.slate600);
        const maxNoteW = contentW - (rx - M) - (nacInfo ? 46 : 6);
        if (maxNoteW > 20) {
          const shortN = doc.splitTextToSize(cleanPdfText(rel.notas), maxNoteW)[0] || '';
          doc.text(`· ${shortN}`, rx, ctx.y + 5.1);
        }
      }

      if (nacInfo) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(...PALETTE.slate500);
        doc.text(cleanPdfText(nacInfo), M + contentW - 3.5, ctx.y + 5.1, {
          align: 'right',
        });
      }

      ctx.y += 9.1;
    }

    if (companyB2bRels.length > 0 && primaryEmpresa) {
      const partnersDesc = companyB2bRels
        .map((r) => {
          const isFab = r.fabricanteId === primaryEmpresa.id;
          const p = allEmpresas.find(
            (e) => e.id === (isFab ? r.distribuidorId : r.fabricanteId)
          );
          if (!p) return '';
          return `${p.nombre} (${isFab ? 'Distribuidor' : 'Fabricante'}${
            r.preferente === 'si' ? ', Preferente' : ''
          })`;
        })
        .filter(Boolean)
        .join('  ·  ');

      if (partnersDesc) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        const lines = doc.splitTextToSize(
          `Red comercial de ${cleanPdfText(primaryEmpresa.nombre)}: ${cleanPdfText(
            partnersDesc
          )}`,
          contentW - 8
        );
        const bh = lines.length * 3.7 + 4;
        ctx.ensureSpace(bh + 2);
        doc.setFillColor(...PALETTE.slate50);
        doc.setDrawColor(...PALETTE.slate200);
        doc.roundedRect(M, ctx.y, contentW, bh, 1.5, 1.5, 'FD');
        doc.setTextColor(...PALETTE.slate700);
        doc.text(lines, M + 4, ctx.y + 4.3);
        ctx.y += bh + 2;
      }
    }
  }

  // ── ORGANIGRAM / CONTACT TREE OF THEIR COMPANY ──
  drawSectionTitle(
    ctx,
    primaryEmpresa
      ? `Árbol de Contactos en ${primaryEmpresa.nombre} y Relaciones`
      : 'Árbol Jerárquico de Contactos y Relaciones',
    `${treeNodes.length} personas`
  );
  drawContactTreeSection(
    ctx,
    treeNodes,
    allEmpresas,
    contacto.id,
    primaryEmpresa?.id
  );

  // ── PRIORITIZED INTERACTIONS OF THIS CONTACT (OPEN FIRST) ──
  drawPrioritizedInteractionsSection(
    ctx,
    interaccionesContacto,
    allEmpresas,
    allContactos
  );

  // ── NOTES & HISTORY ──
  drawNotesSection(ctx, contacto.notas, contacto.notasHistorial);

  finalizeFooters(ctx, contacto.nombre);
  const safeFile =
    cleanPdfText(contacto.nombre)
      .replace(/[^a-zA-Z0-9ÁÉÍÓÚáéíóúñÑ]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'contacto';
  doc.save(`ficha_contacto_${safeFile}.pdf`);
};
