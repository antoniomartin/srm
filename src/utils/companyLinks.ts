import { Contacto, Empresa } from '../types';

export interface PreviousCompanyEntry {
  label: string;
  empresa?: Empresa;
  isLinked: boolean;
}

export const normalizeCompanyName = (name: string): string =>
  String(name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

export const findEmpresaByName = (name: string, empresas: Empresa[]): Empresa | undefined => {
  const norm = normalizeCompanyName(name);
  if (!norm) return undefined;
  return empresas.find((e) => normalizeCompanyName(e.nombre) === norm);
};

export const getContactoPreviousCompanies = (
  empresasAnteriores: string[] = [],
  empresasAnterioresIds: string[] = [],
  empresas: Empresa[] = []
): PreviousCompanyEntry[] => {
  const result: PreviousCompanyEntry[] = [];
  const seenEmpresaIds = new Set<string>();
  const seenLabels = new Set<string>();

  for (const id of empresasAnterioresIds || []) {
    if (!id || seenEmpresaIds.has(id)) continue;
    const emp = empresas.find((e) => e.id === id);
    if (emp) {
      seenEmpresaIds.add(id);
      seenLabels.add(normalizeCompanyName(emp.nombre));
      result.push({ label: emp.nombre, empresa: emp, isLinked: true });
    }
  }

  for (const rawName of empresasAnteriores || []) {
    const trimmed = String(rawName || '').trim();
    if (!trimmed) continue;
    const norm = normalizeCompanyName(trimmed);
    if (seenLabels.has(norm)) continue;

    const matchedEmp = findEmpresaByName(trimmed, empresas);
    if (matchedEmp?.id) {
      if (seenEmpresaIds.has(matchedEmp.id)) continue;
      seenEmpresaIds.add(matchedEmp.id);
      seenLabels.add(norm);
      seenLabels.add(normalizeCompanyName(matchedEmp.nombre));
      result.push({ label: matchedEmp.nombre, empresa: matchedEmp, isLinked: true });
    } else {
      seenLabels.add(norm);
      result.push({ label: trimmed, isLinked: false });
    }
  }

  return result;
};

export const isContactLeftByCompanyChange = (c: Contacto): boolean =>
  c.estado === 'inactivo' &&
  (c.motivoInactivo || '').toLowerCase().includes('cambio de empresa');

export const getFormerContactosForEmpresa = (
  empresa: Empresa | null | undefined,
  contactos: Contacto[] = []
): Contacto[] => {
  if (!empresa?.id && !empresa?.nombre) return [];
  const empId = empresa.id || '';
  const normEmpName = normalizeCompanyName(empresa.nombre || '');

  return contactos
    .filter((c) => {
      const isCurrentAtEmp = Boolean(
        empId && (c.empresaId === empId || (c.empresaIds || []).includes(empId))
      );
      if (isCurrentAtEmp) {
        return isContactLeftByCompanyChange(c);
      }
      const linkedById = Boolean(empId && (c.empresasAnterioresIds || []).includes(empId));
      const linkedByName = Boolean(
        normEmpName &&
          (c.empresasAnteriores || []).some((name) => normalizeCompanyName(name) === normEmpName)
      );
      return linkedById || linkedByName;
    })
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));
};

export const getIncomingContactosForEmpresa = (
  empresa: Empresa | null | undefined,
  contactos: Contacto[] = []
): Contacto[] => {
  if (!empresa?.id) return [];
  const empId = empresa.id;
  const normEmpName = normalizeCompanyName(empresa.nombre || '');
  return contactos
    .filter((c) => {
      if (c.empresaId === empId || (c.empresaIds || []).includes(empId)) return false;
      const matchId = c.empresaDestinoId === empId;
      const matchName = Boolean(
        normEmpName &&
          c.empresaDestinoNombre &&
          normalizeCompanyName(c.empresaDestinoNombre) === normEmpName
      );
      return c.estado === 'inactivo' && (matchId || matchName);
    })
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));
};
