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
const geminiHintCache = new Map<string, { englishTerms: string[]; segments: string[] }>();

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

async function getGeminiSearchHints(
  query: string,
  segmentsMap: Record<string, string>
): Promise<{ englishTerms: string[]; segments: string[] } | null> {
  const normalized = query.trim().toLowerCase();
  if (geminiHintCache.has(normalized)) {
    return geminiHintCache.get(normalized)!;
  }

  const apiKey = (localStorage.getItem('gemini_api_key') || '').trim();
  if (!apiKey) return null;

  const segList = Object.entries(segmentsMap)
    .map(([k, v]) => `${k}:${v}`)
    .join('\n');

  const prompt = `User search query (may be Spanish or English): "${query.trim()}"
Pick the 2 to 3 most relevant 2-digit UNSPSC segment codes from the list below and give 2 to 4 short English keywords (singular/root words) to match product/service titles.
Return ONLY JSON: {"segments":["31","30"],"englishTerms":["screw","bolt","fastener"]}

Segments:
${segList}`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!res.ok) return null;
    const payload = await res.json();
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(text.trim());
    const result = {
      segments: Array.isArray(parsed?.segments)
        ? parsed.segments.map((s: any) => String(s).slice(0, 2)).filter((s: string) => Boolean(segmentsMap[s]))
        : [],
      englishTerms: Array.isArray(parsed?.englishTerms)
        ? parsed.englishTerms.map((t: any) => String(t).trim().toLowerCase()).filter(Boolean)
        : [],
    };
    geminiHintCache.set(normalized, result);
    return result;
  } catch {
    return null;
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

  // 2. Text search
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

  // 2a. Check Segments & Families in index.json (0 tokens)
  const matchedSegments = new Set<string>();
  if (index) {
    for (const [code, name, seg2] of index.items) {
      const low = name.toLowerCase();
      if (lowerTokens.length > 0 && lowerTokens.every((t) => low.includes(t))) {
        addResult({ code, name, segment: index.segments[seg2] });
        matchedSegments.add(seg2);
      }
    }
  }

  // 2b. If Gemini API key is configured, translate/route to 2-3 segments (~50 tokens)
  let searchTerms = lowerTokens;
  let targetSegments = Array.from(matchedSegments).slice(0, 2);

  if (index && query.length >= 3) {
    const hints = await getGeminiSearchHints(query, index.segments);
    if (hints) {
      if (hints.englishTerms.length > 0) {
        searchTerms = Array.from(new Set([...hints.englishTerms, ...lowerTokens]));
      }
      if (hints.segments.length > 0) {
        targetSegments = hints.segments.slice(0, 3);
      }
    }
  }

  // 2c. Load only the targeted segment JSONs on demand and filter locally
  if (index && targetSegments.length > 0) {
    const loadedArrays = await Promise.all(targetSegments.map((s) => loadSegment(s)));
    targetSegments.forEach((seg2, idx) => {
      const segName = index.segments[seg2];
      const rows = loadedArrays[idx] || [];
      for (const [code, name] of rows) {
        const low = name.toLowerCase();
        // Match all user tokens OR any Gemini-translated English keyword
        const matches =
          (lowerTokens.length > 0 && lowerTokens.every((t) => low.includes(t))) ||
          searchTerms.some((t) => t.length >= 3 && low.includes(t));
        if (matches) {
          addResult({ code, name, segment: segName });
          if (resultsMap.size >= 25) break;
        }
      }
    });
  }

  // 2d. Include curated Spanish matches from local catalog as fallback/enrichment
  for (const item of searchUnspscCatalog(query)) {
    addResult(item);
    if (resultsMap.size >= 25) break;
  }

  return Array.from(resultsMap.values()).slice(0, 25);
}
