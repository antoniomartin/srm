/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UnspscCode } from '../types';

type CompactRow = [string, string]; // [code, title]
type IndexItem = [string, string, string]; // [code, title, seg2]

interface UnspscIndex {
  segments: Record<string, string>;
  items: IndexItem[];
}

let cachedIndex: UnspscIndex | null = null;
const segmentCache = new Map<string, CompactRow[]>();

function getAssetUrl(file: string): string {
  const base = (import.meta as any).env?.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}unspsc/${file}`;
}

async function loadIndex(): Promise<UnspscIndex | null> {
  if (cachedIndex) return cachedIndex;
  try {
    const res = await fetch(getAssetUrl('index.json'));
    if (!res.ok) return null;
    cachedIndex = (await res.json()) as UnspscIndex;
    return cachedIndex;
  } catch {
    return null;
  }
}

async function loadSegment(seg2: string): Promise<CompactRow[]> {
  if (segmentCache.has(seg2)) {
    return segmentCache.get(seg2)!;
  }
  try {
    const res = await fetch(getAssetUrl(`${seg2}.json`));
    if (!res.ok) return [];
    const rows = (await res.json()) as CompactRow[];
    segmentCache.set(seg2, rows);
    return rows;
  } catch {
    return [];
  }
}

export async function getUnspscSegmentsOnDemand(): Promise<{ segmentCode: string; name: string }[]> {
  const index = await loadIndex();
  if (!index?.segments) return [];
  return Object.entries(index.segments)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([segmentCode, name]) => ({ segmentCode, name }));
}

export async function searchUnspscOnDemand(rawQuery: string, segmentFilter = ''): Promise<UnspscCode[]> {
  const query = (rawQuery || '').trim();
  const segFilter = (segmentFilter || '').trim().slice(0, 2);
  const index = await loadIndex();

  // 0. Empty query: return segment items (if segment selected) or top official segments
  if (!query) {
    if (segFilter) {
      const segName = index?.segments?.[segFilter] || `Segment ${segFilter}`;
      const rows = await loadSegment(segFilter);
      return rows.slice(0, 30).map(([code, name]) => ({ code, name, segment: segName }));
    }
    if (!index?.segments) return [];
    return Object.entries(index.segments)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, 30)
      .map(([seg2, name]) => ({ code: `${seg2}000000`, name, segment: name }));
  }

  const digitsOnly = query.replace(/\D/g, '');

  // 1. Numeric code search (0 tokens, loads only 1 segment JSON)
  if (digitsOnly.length >= 2 && digitsOnly.length === query.replace(/\s/g, '').length) {
    const seg2 = segFilter || digitsOnly.slice(0, 2);
    const segName = index?.segments?.[seg2] || `Segment ${seg2}`;
    const rows = await loadSegment(seg2);

    const exact: UnspscCode[] = [];
    const prefix: UnspscCode[] = [];

    for (const [code, name] of rows) {
      if (code === digitsOnly) {
        exact.push({ code, name, segment: segName });
      } else if (code.startsWith(digitsOnly)) {
        prefix.push({ code, name, segment: segName });
      }
      if (exact.length + prefix.length >= 25) break;
    }

    return [...exact, ...prefix].slice(0, 25);
  }

  // 2. English text search (0 tokens, on-demand segment loading)
  const lowerTokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (lowerTokens.length === 0) return [];

  const resultsMap = new Map<string, UnspscCode>();
  const addResult = (item: UnspscCode) => {
    if (!resultsMap.has(item.code)) {
      resultsMap.set(item.code, item);
    }
  };

  // If a specific segment filter is active, search directly inside that segment JSON
  if (segFilter) {
    const segName = index?.segments?.[segFilter] || `Segment ${segFilter}`;
    const rows = await loadSegment(segFilter);
    for (const [code, name] of rows) {
      const low = name.toLowerCase();
      if (lowerTokens.every((t) => low.includes(t))) {
        addResult({ code, name, segment: segName });
        if (resultsMap.size >= 25) break;
      }
    }
    return Array.from(resultsMap.values()).slice(0, 25);
  }

  // 2a. Match Segments, Families & Classes in index.json
  const matchedSegments: string[] = [];
  const seenSeg = new Set<string>();

  if (index) {
    for (const [code, name, seg2] of index.items) {
      const low = name.toLowerCase();
      if (lowerTokens.every((t) => low.includes(t))) {
        addResult({ code, name, segment: index.segments[seg2] });
        if (!seenSeg.has(seg2)) {
          seenSeg.add(seg2);
          matchedSegments.push(seg2);
        }
      }
    }
  }

  // 2b. Load up to 3 matched segment JSONs on demand to surface Commodities
  const targetSegments = matchedSegments.slice(0, 3);
  if (index && targetSegments.length > 0) {
    const loadedArrays = await Promise.all(targetSegments.map((s) => loadSegment(s)));
    targetSegments.forEach((seg2, idx) => {
      const segName = index.segments[seg2];
      const rows = loadedArrays[idx] || [];
      for (const [code, name] of rows) {
        const low = name.toLowerCase();
        if (lowerTokens.every((t) => low.includes(t))) {
          addResult({ code, name, segment: segName });
          if (resultsMap.size >= 30) break;
        }
      }
    });
  }

  return Array.from(resultsMap.values()).slice(0, 25);
}
