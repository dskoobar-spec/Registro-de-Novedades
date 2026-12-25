import type { Requirement } from '../types/iss.ts';

export interface PortActivityRow {
  puerto: string;
  solicitudes: number;
  enProceso: number;
  finalizados: number;
  pct: number;
  topTipo: string;
}

export interface RequestTypeRow {
  tipo: string;
  total: number;
  enProceso: number;
  finalizados: number;
  pct: number;
  puertoPrincipal: string;
}

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const CANONICAL_PORTS: Record<string, string> = {
  coatzacoalcos: 'Coatzacoalcos',
  pajaritos: 'Coatzacoalcos',
  'dos bocas': 'Dos Bocas',
  veracruz: 'Veracruz',
  tuxpan: 'Tuxpan',
  tampico: 'Tampico',
  altamira: 'Altamira',
  progreso: 'Progreso',
  cozumel: 'Cozumel',
  'costa maya': 'Costa Maya',
  cancun: 'Cancún',
  manzanillo: 'Manzanillo',
  'lazaro cardenas': 'Lázaro Cárdenas',
  guaymas: 'Guaymas',
  'puerto vallarta': 'Puerto Vallarta',
  ensenada: 'Ensenada',
  mazatlan: 'Mazatlán',
  topolobampo: 'Topolobampo',
  'salina cruz': 'Salina Cruz',
  acapulco: 'Acapulco',
  zihuatanejo: 'Zihuatanejo',
  'ciudad del carmen': 'Ciudad del Carmen',
  seybaplaya: 'Seybaplaya',
  'cayo arcas': 'Cayo Arcas',
  lerma: 'Lerma',
  'cabo san lucas': 'Cabo San Lucas',
  'la paz': 'La Paz',
};

export function normalizePortDisplayName(raw: string | undefined): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return 'Por confirmar';
  const key = stripAccents(cleaned).toLowerCase().replace(/\s+/g, ' ');
  if (key === 'por confirmar' || key === 'por definir' || key === 'tbc' || key === 'n/a') {
    return 'Por confirmar';
  }
  if (CANONICAL_PORTS[key]) {
    return CANONICAL_PORTS[key];
  }
  for (const [alias, canonical] of Object.entries(CANONICAL_PORTS)) {
    if (key.includes(alias)) return canonical;
  }
  return cleaned;
}

function matchesMonth(dateStr: string | undefined, monthYm: string | null): boolean {
  if (!monthYm) return true;
  const raw = String(dateStr || '').trim();
  if (!raw) return false;
  if (raw.startsWith(monthYm)) return true;
  const dmy = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}` === monthYm;
  }
  return false;
}

/**
 * Computes port activity strictly from ports mentioned in Requirements.
 * Ignores empty / placeholder ports when real ports exist, or groups them cleanly at the end.
 */
export function computeRequirementPortActivity(
  requirements: Requirement[],
  monthYm: string | null = null
): PortActivityRow[] {
  const filtered = requirements.filter((r) => matchesMonth(r.fecha, monthYm));
  if (filtered.length === 0) return [];

  const map = new Map<
    string,
    {
      puerto: string;
      solicitudes: number;
      enProceso: number;
      finalizados: number;
      typeCounts: Map<string, number>;
    }
  >();

  for (const r of filtered) {
    const puerto = normalizePortDisplayName(r.puerto);
    if (puerto === 'Por confirmar') continue;
    const key = stripAccents(puerto).toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        puerto,
        solicitudes: 0,
        enProceso: 0,
        finalizados: 0,
        typeCounts: new Map<string, number>(),
      };
      map.set(key, entry);
    }
    entry.solicitudes += 1;
    if (r.estatus === 'FINALIZADO') {
      entry.finalizados += 1;
    } else {
      entry.enProceso += 1;
    }
    const tipo = String(r.tipo || 'INFORMACIÓN').trim().toUpperCase() || 'INFORMACIÓN';
    entry.typeCounts.set(tipo, (entry.typeCounts.get(tipo) || 0) + 1);
  }

  const rows = Array.from(map.values()).map((entry) => {
    let topTipo = 'INFORMACIÓN';
    let topCount = 0;
    for (const [tipo, count] of entry.typeCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topTipo = tipo;
      }
    }
    return {
      puerto: entry.puerto,
      solicitudes: entry.solicitudes,
      enProceso: entry.enProceso,
      finalizados: entry.finalizados,
      pct: 0,
      topTipo,
    };
  });

  const totalWithPort = rows.reduce((sum, r) => sum + r.solicitudes, 0) || 1;
  for (const row of rows) {
    row.pct = Math.round((row.solicitudes / totalWithPort) * 100);
  }

  rows.sort((a, b) => {
    if (b.solicitudes !== a.solicitudes) return b.solicitudes - a.solicitudes;
    if (b.enProceso !== a.enProceso) return b.enProceso - a.enProceso;
    return a.puerto.localeCompare(b.puerto, 'es');
  });

  return rows;
}

export function computeRequestTypeRecurrence(
  requirements: Requirement[],
  monthYm: string | null = null
): RequestTypeRow[] {
  const filtered = requirements.filter((r) => matchesMonth(r.fecha, monthYm));
  if (filtered.length === 0) return [];

  const map = new Map<
    string,
    {
      tipo: string;
      total: number;
      enProceso: number;
      finalizados: number;
      portCounts: Map<string, number>;
    }
  >();

  for (const r of filtered) {
    const tipo = String(r.tipo || 'INFORMACIÓN').trim().toUpperCase() || 'INFORMACIÓN';
    let entry = map.get(tipo);
    if (!entry) {
      entry = {
        tipo,
        total: 0,
        enProceso: 0,
        finalizados: 0,
        portCounts: new Map<string, number>(),
      };
      map.set(tipo, entry);
    }
    entry.total += 1;
    if (r.estatus === 'FINALIZADO') {
      entry.finalizados += 1;
    } else {
      entry.enProceso += 1;
    }
    const port = normalizePortDisplayName(r.puerto);
    if (port !== 'Por confirmar') {
      entry.portCounts.set(port, (entry.portCounts.get(port) || 0) + 1);
    }
  }

  const totalReqs = filtered.length;
  const rows: RequestTypeRow[] = Array.from(map.values()).map((entry) => {
    let puertoPrincipal = 'Sin puerto';
    let maxPortCount = 0;
    for (const [port, count] of entry.portCounts.entries()) {
      if (count > maxPortCount) {
        maxPortCount = count;
        puertoPrincipal = port;
      }
    }
    return {
      tipo: entry.tipo,
      total: entry.total,
      enProceso: entry.enProceso,
      finalizados: entry.finalizados,
      pct: Math.round((entry.total / totalReqs) * 100),
      puertoPrincipal,
    };
  });

  rows.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (b.enProceso !== a.enProceso) return b.enProceso - a.enProceso;
    return a.tipo.localeCompare(b.tipo, 'es');
  });

  return rows;
}
