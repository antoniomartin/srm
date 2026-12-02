/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UnspscCode } from '../types';
import { searchUnspscCatalog } from '../data/unspscData';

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

export async function searchUnspscOnDemand(rawQuery: string): Promise<UnspscCode[]> {
  const query = (rawQuery || '').trim();
  if (!query) return [];

  const index = await loadIndex();
  const digitsOnly = query.replace(/\D/g, '');

  // 1. Numeric code search (0 tokens, loads only 1 segment JSON)
  if (digitsOnly.length >= 2 && digitsOnly.length === query.replace(/\s/g, '').length) {
    const seg2 = digitsOnly.slice(0, 2);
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

    const combined = [...exact, ...prefix];
    if (combined.length > 0) {
      return combined.slice(0, 25);
    }
    return searchUnspscCatalog(query).slice(0, 25);
  }

  // 2. English text search (0 tokens, on-demand segment loading)
  const resultsMap = new Map<string, UnspscCode>();
  const addResult = (item: UnspscCode) => {
    if (!resultsMap.has(item.code)) {
      resultsMap.set(item.code, item);
    }
  };

  const lowerTokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (lowerTokens.length === 0) return [];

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
