import { Empresa } from '../types';

export interface DuplicateMatch {
  empresa: Empresa;
  reason: string;
}

export interface DuplicateEmpresaGroup {
  key: string;
  reason: string;
  severity: 'exact' | 'similar';
  empresas: Empresa[];
}

const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'yahoo.com',
  'yahoo.es',
  'icloud.com',
  'live.com',
  'proton.me',
  'protonmail.com',
]);

export const normalizeSupplierName = (str: string): string =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(
      /\b(s\.?l\.?u?|s\.?a\.?u?|s\.?c\.?p?|s\.?l\.?l?|s\.?coop|s\.?r\.?l\.?|gmbh|llc|inc\.?|ltd\.?|sociedad limitada|sociedad anonima)\b/gi,
      ''
    )
    .replace(/[^a-z0-9]/g, '')
    .trim();

export const normalizeNit = (nit?: string): string =>
  String(nit || '')
    .replace(/[\s\-\.]/g, '')
    .toUpperCase()
    .trim();

export const normalizeDuns = (duns?: string): string =>
  String(duns || '')
    .replace(/[\s\-]/g, '')
    .toLowerCase()
    .trim();

export const normalizeWebDomain = (web?: string): string => {
  const raw = String(web || '').trim().toLowerCase();
  if (!raw) return '';
  try {
    const withProto = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    const host = new URL(withProto).hostname.replace(/^www\./, '');
    if (!host || !host.includes('.') || GENERIC_EMAIL_DOMAINS.has(host)) return '';
    return host;
  } catch {
    return raw.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0] || '';
  }
};

export const normalizeEmail = (email?: string): string => String(email || '').trim().toLowerCase();

export const normalizePhoneDigits = (phone?: string): string => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
};

export const findDuplicateEmpresa = (
  candidate: {
    nombre?: string;
    nit?: string;
    duns?: string;
    email?: string;
    web?: string;
  },
  empresas: Empresa[],
  excludeId?: string
): DuplicateMatch | null => {
  const candNit = normalizeNit(candidate.nit);
  const candDuns = normalizeDuns(candidate.duns);
  const candName = normalizeSupplierName(candidate.nombre || '');
  const candEmail = normalizeEmail(candidate.email);
  const candDomain = normalizeWebDomain(candidate.web);

  if (!candNit && candDuns.length < 6 && candName.length < 3 && !candEmail && !candDomain) {
    return null;
  }

  for (const e of empresas) {
    if (excludeId && e.id === excludeId) continue;

    const eNit = normalizeNit(e.nit);
    if (candNit.length >= 5 && eNit.length >= 5) {
      if (candNit === eNit) {
        return { empresa: e, reason: `Mismo CIF/NIF (${e.nit})` };
      }
      // Distinto CIF/NIF: son entidades legales diferentes, no considerar duplicado por nombre/web/email
      continue;
    }

    const eDuns = normalizeDuns(e.duns);
    if (candDuns.length >= 6 && eDuns && candDuns === eDuns) {
      return { empresa: e, reason: `Mismo D-U-N-S (${e.duns})` };
    }

    const eName = normalizeSupplierName(e.nombre || '');
    if (candName.length >= 3 && eName && candName === eName) {
      return { empresa: e, reason: 'Mismo nombre normalizado' };
    }

    const eEmail = normalizeEmail(e.email);
    if (candEmail && eEmail && candEmail === eEmail && !GENERIC_EMAIL_DOMAINS.has(candEmail.split('@')[1] || '')) {
      return { empresa: e, reason: `Mismo email (${e.email})` };
    }

    const eDomain = normalizeWebDomain(e.web);
    if (candDomain && eDomain && candDomain === eDomain) {
      return { empresa: e, reason: `Mismo dominio web (${eDomain})` };
    }
  }

  return null;
};

export const findDuplicateEmpresaGroups = (empresas: Empresa[]): DuplicateEmpresaGroup[] => {
  const n = empresas.length;
  if (n < 2) return [];

  // Union-Find to group connected duplicates cleanly
  const parent = Array.from({ length: n }, (_, i) => i);
  const reasons = new Map<number, Set<string>>();
  const severities = new Map<number, 'exact' | 'similar'>();

  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a: number, b: number, reason: string, severity: 'exact' | 'similar') => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      parent[rb] = ra;
      const mergedReasons = new Set<string>([
        ...(reasons.get(ra) || []),
        ...(reasons.get(rb) || []),
        reason,
      ]);
      reasons.set(ra, mergedReasons);
      const prevSev = severities.get(ra) === 'exact' || severities.get(rb) === 'exact' || severity === 'exact'
        ? 'exact'
        : 'similar';
      severities.set(ra, prevSev);
    } else {
      const set = reasons.get(ra) || new Set<string>();
      set.add(reason);
      reasons.set(ra, set);
      if (severity === 'exact') severities.set(ra, 'exact');
    }
  };

  const pre = empresas.map((e) => ({
    nit: normalizeNit(e.nit),
    duns: normalizeDuns(e.duns),
    name: normalizeSupplierName(e.nombre || ''),
    domain: normalizeWebDomain(e.web),
    email: normalizeEmail(e.email),
    phone: normalizePhoneDigits(e.telefono),
  }));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = pre[i];
      const b = pre[j];

      if (a.nit.length >= 5 && b.nit.length >= 5) {
        if (a.nit === b.nit) {
          union(i, j, `Mismo CIF/NIF (${empresas[i].nit})`, 'exact');
        }
        // Distinto CIF/NIF: entidades legales diferentes aunque compartan nombre parecido, web o teléfono
        continue;
      }
      if (a.duns.length >= 6 && a.duns === b.duns) {
        union(i, j, `Mismo D-U-N-S (${empresas[i].duns})`, 'exact');
        continue;
      }
      if (a.name.length >= 3 && a.name === b.name) {
        union(i, j, 'Nombre idéntico', 'exact');
        continue;
      }
      if (a.domain && a.domain === b.domain) {
        union(i, j, `Mismo dominio (${a.domain})`, 'exact');
        continue;
      }
      if (a.email && a.email === b.email) {
        union(i, j, `Mismo email (${empresas[i].email})`, 'exact');
        continue;
      }
      if (a.phone.length >= 9 && a.phone === b.phone) {
        union(i, j, `Mismo teléfono (${empresas[i].telefono})`, 'similar');
        continue;
      }
      if (a.name.length >= 5 && b.name.length >= 5) {
        if (a.name.includes(b.name) || b.name.includes(a.name)) {
          union(i, j, 'Nombre muy similar', 'similar');
        }
      }
    }
  }

  const buckets = new Map<number, Empresa[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = buckets.get(root) || [];
    list.push(empresas[i]);
    buckets.set(root, list);
  }

  const groups: DuplicateEmpresaGroup[] = [];
  buckets.forEach((list, root) => {
    if (list.length > 1) {
      groups.push({
        key: list.map((e) => e.id || e.nombre).join('_'),
        reason: Array.from(reasons.get(root) || ['Posible duplicado']).join(' · '),
        severity: severities.get(root) || 'similar',
        empresas: list,
      });
    }
  });

  return groups.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'exact' ? -1 : 1));
};
