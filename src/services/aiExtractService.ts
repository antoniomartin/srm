/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ExtractedEmpresaData, ExtractedContactoData } from '../components/AiAutofillBox';

export interface ExtractEntityResult {
  data: ExtractedEmpresaData & ExtractedContactoData;
  source: 'gemini' | 'local_engine';
  model?: string;
  isFallback?: boolean;
  notice?: string;
}

function buildPrompts(entityType: 'empresa' | 'contacto', existingTags: string[]) {
  const tagsContext =
    existingTags.length > 0
      ? `Etiquetas ya existentes en el SRM (prioriza reutilizar estas si aplican): ${existingTags.slice(0, 60).join(', ')}.`
      : 'No hay etiquetas previas.';

  const schemaPrompt =
    entityType === 'empresa'
      ? `Devuelve estrictamente un objeto JSON con esta estructura exacta (usa "" si un dato no aparece, nunca inventes datos):
{
  "nombre": "Nombre comercial o razón social de la empresa",
  "nit": "NIF, CIF, VAT o identificación fiscal",
  "tipo": "Uno de: fabricante, distribuidor, servicios, otros, o '' si no está claro",
  "formaJuridica": "Ej: Sociedad Limitada (S.L.), S.A., Autónomo, o ''",
  "direccion": "Calle, número, polígono o nave",
  "cp": "Código postal",
  "ciudad": "Localidad / ciudad",
  "provincia": "Provincia / estado",
  "pais": "País (ej: España)",
  "telefono": "Teléfono principal",
  "email": "Correo electrónico principal",
  "web": "URL de la web (con https://)",
  "cnae": "Código/descripción CNAE si aparece",
  "iban": "IBAN si aparece",
  "plazoPago": "Condiciones/plazo de pago si aparece",
  "suggestedTags": ["hasta 4 etiquetas cortas relevantes"]
}`
      : `Devuelve estrictamente un objeto JSON con esta estructura exacta (usa "" si un dato no aparece, nunca inventes datos):
{
  "nombre": "Nombre y apellidos del contacto",
  "cargo": "Puesto o cargo profesional",
  "telefono": "Teléfono directo o móvil",
  "email": "Correo electrónico",
  "linkedin": "URL de perfil de LinkedIn si aparece",
  "empresaNombre": "Nombre de la empresa donde trabaja si aparece",
  "notas": "Breve resumen útil de datos adicionales relevantes que no encajen en otros campos (o '')",
  "suggestedTags": ["hasta 4 etiquetas cortas relevantes"]
}`;

  return `Eres un extractor de datos de precisión para un sistema SRM (Supplier Relationship Management).
Tu tarea es extraer información estructurada de textos libres (firmas de email, avisos legales, perfiles, presupuestos) o imágenes (tarjetas de visita, capturas).
REGLAS ESTRICTAS:
1. NUNCA inventes ni supongas datos que no estén presentes en la entrada. Si no aparece un campo, devuelve "".
2. ${tagsContext}
3. ${schemaPrompt}
4. Responde únicamente con el JSON puro, sin bloques Markdown ni texto adicional.`;
}

function extractEntityLocalFallback(
  entityType: 'empresa' | 'contacto',
  rawText: string
): ExtractedEmpresaData & ExtractedContactoData {
  const text = (rawText || '').trim();
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const urlMatch = text.match(/(?:https?:\/\/|www\.)[^\s,;<>()]+/i);
  const linkedinMatch = text.match(/https?:\/\/(?:[a-z]+\.)?linkedin\.com\/[^\s,;<>()]+/i);
  const phoneMatch = text.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/);
  const cpMatch = text.match(/\b(\d{5})\b/);
  const nitMatch = text.match(/\b([A-HJNP-SUVW]\d{7}[0-9A-J]|\d{8}[A-Z]|[A-Z]{2}\d{8,11})\b/i);

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  const firstLine = lines[0] || '';
  const cleanWeb = urlMatch
    ? urlMatch[0].startsWith('http')
      ? urlMatch[0]
      : `https://${urlMatch[0]}`
    : '';

  if (entityType === 'contacto') {
    return {
      nombre: firstLine.length <= 60 && !firstLine.includes('@') ? firstLine : '',
      cargo: lines[1] && lines[1].length <= 60 && !lines[1].includes('@') ? lines[1] : '',
      telefono: phoneMatch ? phoneMatch[0].trim() : '',
      email: emailMatch ? emailMatch[0].trim() : '',
      linkedin: linkedinMatch ? linkedinMatch[0].trim() : '',
      empresaNombre: '',
      notas: '',
      suggestedTags: [],
    };
  }

  return {
    nombre: firstLine.length <= 80 && !firstLine.includes('@') ? firstLine : '',
    nit: nitMatch ? nitMatch[0].toUpperCase() : '',
    tipo: '',
    formaJuridica: '',
    direccion: '',
    cp: cpMatch ? cpMatch[1] : '',
    ciudad: '',
    provincia: '',
    pais: cpMatch ? 'España' : '',
    telefono: phoneMatch ? phoneMatch[0].trim() : '',
    email: emailMatch ? emailMatch[0].trim() : '',
    web: cleanWeb && !cleanWeb.includes('linkedin.com') ? cleanWeb : '',
    cnae: '',
    iban: '',
    plazoPago: '',
    suggestedTags: [],
  };
}

async function callGeminiDirectFromBrowser(
  apiKey: string,
  entityType: 'empresa' | 'contacto',
  rawText: string,
  imageBase64: string,
  existingTags: string[]
): Promise<ExtractEntityResult | null> {
  const parts: any[] = [];
  if (rawText.trim()) {
    parts.push({ text: `Texto a analizar:\n${rawText.trim()}` });
  } else {
    parts.push({ text: 'Extrae los datos de la entidad desde la imagen adjunta.' });
  }

  let useMultimodal = false;
  if (imageBase64.trim()) {
    const match = imageBase64.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
      useMultimodal = true;
    }
  }

  const modelsToTry = useMultimodal
    ? ['gemini-2.5-flash', 'gemini-2.0-flash']
    : ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'];

  for (const model of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildPrompts(entityType, existingTags) }],
        },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });

    if (!res.ok) {
      continue;
    }

    const payload = await res.json();
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) continue;

    let parsed: any = null;
    try {
      parsed = JSON.parse(text.trim());
    } catch {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      }
    }

    if (parsed && typeof parsed === 'object') {
      return {
        data: parsed,
        source: 'gemini',
        model,
      };
    }
  }
  return null;
}

export async function extractEntityWithAI(params: {
  entityType: 'empresa' | 'contacto';
  rawText: string;
  imageBase64: string;
  existingTags: string[];
}): Promise<ExtractEntityResult> {
  const { entityType, rawText, imageBase64, existingTags } = params;
  const storedKey = (localStorage.getItem('gemini_api_key') || '').trim();

  // 1. Try local Express backend if available
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (storedKey) {
      headers['x-gemini-api-key'] = storedKey;
    }

    const res = await fetch('/api/ai/extract-entity', {
      method: 'POST',
      headers,
      body: JSON.stringify({ entityType, rawText, imageBase64, existingTags }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const json = await res.json();
      if (json && json.data) {
        return {
          data: json.data,
          source: json.source || 'local_engine',
          model: json.model,
          isFallback: json.isFallback,
          notice: json.notice,
        };
      }
    }
  } catch {
    // Backend unavailable (e.g. static GitHub Pages deploy) -> continue to client-side Gemini
  }

  // 2. Direct browser call to Gemini REST API if user configured an API key
  if (storedKey) {
    try {
      const directResult = await callGeminiDirectFromBrowser(
        storedKey,
        entityType,
        rawText,
        imageBase64,
        existingTags
      );
      if (directResult) {
        return directResult;
      }
    } catch {
      // Fall through to local regex fallback
    }
  }

  // 3. Guaranteed local regex fallback in the browser
  return {
    data: extractEntityLocalFallback(entityType, rawText),
    source: 'local_engine',
    isFallback: true,
    notice: storedKey
      ? 'Gemini no respondió; se extrajeron los datos básicos con el motor local.'
      : 'Datos básicos extraídos con el motor local. Configura tu clave API de Gemini para extracción completa (incluyendo imágenes y direcciones).',
  };
}

export async function polishInteractionTextWithAI(
  rawText: string,
  fieldType: 'descripcion' | 'resolucion'
): Promise<{ text: string; error?: string }> {
  const cleanInput = (rawText || '').trim();
  if (!cleanInput) return { text: cleanInput };

  const storedKey = (localStorage.getItem('gemini_api_key') || '').trim();
  if (!storedKey) {
    return {
      text: cleanInput,
      error: 'Configura tu API Key de Gemini en Ajustes para usar el pulido con IA.',
    };
  }

  const roleContext =
    fieldType === 'descripcion'
      ? 'una minuta o detalle de reunión/llamada comercial con un proveedor'
      : 'la resolución o conclusión final de una interacción con un proveedor';

  const systemPrompt = `Eres un asistente de redacción ejecutiva para un SRM (Supplier Relationship Management).
Tu tarea es limpiar, puntuar y redactar de forma clara y profesional ${roleContext}, posiblemente dictada por voz.
REGLAS ESTRICTAS:
1. Mantén 100 % la información original: NO inventes ni añadas datos, fechas, importes ni nombres que no estén en el texto.
2. Elimina muletillas orales ("eh", "pues", "o sea", repeticiones) y corrige ortografía y puntuación en español.
3. Si hay varios puntos distintos, puedes organizarlos en viñetas claras ("• ...") o párrafos breves.
4. Responde únicamente con el texto redactado final, sin comentarios introductorios ni comillas.`;

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(storedKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: cleanInput }] }],
          generationConfig: { temperature: 0.2 },
        }),
      });
      if (!res.ok) continue;
      const payload = await res.json();
      const out = (payload?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      if (out) {
        return { text: out };
      }
    } catch {
      // try next model
    }
  }

  return {
    text: cleanInput,
    error: 'Gemini no pudo responder en este momento; se mantiene el texto original.',
  };
}
