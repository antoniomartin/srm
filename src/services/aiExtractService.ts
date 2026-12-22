/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ExtractedEmpresaData, ExtractedContactoData } from '../components/AiAutofillBox';

export interface ExtractedInteraccionData {
  asunto?: string;
  tipo?: 'reunion' | 'llamada' | 'email' | 'feria' | '';
  fecha?: string;
  estado?: 'pendiente' | 'completada' | '';
  fechaLimite?: string;
  lugar?: string;
  empresaNombre?: string;
  contactoNombre?: string;
  descripcion?: string;
  resolucion?: string;
  pasos?: { texto: string; fecha?: string; completado?: boolean }[];
  suggestedTags?: string[];
}

export interface VoiceQuickCreateResult {
  entityType: 'empresa' | 'contacto' | 'interaccion';
  empresa?: ExtractedEmpresaData;
  contacto?: ExtractedContactoData;
  interaccion?: ExtractedInteraccionData;
  source: 'gemini' | 'local_engine';
  model?: string;
  notice?: string;
}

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

async function callGeminiJsonPrompt(
  apiKey: string,
  systemPrompt: string,
  userText: string
): Promise<{ parsed: any; model: string } | null> {
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'];
  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userText }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      });
      if (!res.ok) continue;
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
        return { parsed, model };
      }
    } catch {
      // try next model
    }
  }
  return null;
}

function buildInteraccionPrompt(existingTags: string[]): string {
  const today = new Date().toISOString().slice(0, 10);
  const tagsContext =
    existingTags.length > 0
      ? `Etiquetas existentes (prioriza reutilizar si aplican): ${existingTags.slice(0, 50).join(', ')}.`
      : 'No hay etiquetas previas.';

  return `Eres un extractor de datos para un sistema SRM. Hoy es ${today}.
Convierte el texto (posiblemente dictado por voz) en una interacción estructurada con un proveedor.
REGLAS ESTRICTAS:
1. NUNCA inventes datos. Si algo no se menciona, usa "" o [].
2. Resuelve fechas relativas ("hoy", "mañana", "el viernes", etc.) respecto a hoy (${today}) en formato YYYY-MM-DD.
3. ${tagsContext}
4. Devuelve estrictamente un JSON puro con esta estructura:
{
  "asunto": "Título breve y claro de la interacción",
  "tipo": "Uno de: reunion, llamada, email, feria (si no está claro, reunion)",
  "fecha": "YYYY-MM-DD (por defecto ${today} si no se indica otra)",
  "estado": "pendiente o completada (pendiente si hay acciones futuras o no se cerró)",
  "fechaLimite": "YYYY-MM-DD si se menciona fecha límite o de seguimiento, o ''",
  "lugar": "Ubicación, ciudad, sala o enlace si se menciona, o ''",
  "empresaNombre": "Nombre de la empresa proveedora mencionada, o ''",
  "contactoNombre": "Nombre de la persona de contacto mencionada, o ''",
  "descripcion": "Minuta o detalle limpio de la interacción",
  "resolucion": "Conclusión o acuerdo final si se menciona, o ''",
  "pasos": [{ "texto": "Próxima acción concreta", "fecha": "YYYY-MM-DD o ''", "completado": false }],
  "suggestedTags": ["hasta 4 etiquetas cortas"]
}`;
}

function extractInteraccionLocalFallback(rawText: string): ExtractedInteraccionData {
  const clean = (rawText || '').trim();
  const lower = clean.toLowerCase();
  const today = new Date().toISOString().slice(0, 10);

  let tipo: ExtractedInteraccionData['tipo'] = 'reunion';
  if (/\b(llamada|tel[eé]fono|llam[eé]|habl[eé] por tel)\b/i.test(lower)) tipo = 'llamada';
  else if (/\b(correo|email|mail|envi[eé] un mensaje)\b/i.test(lower)) tipo = 'email';
  else if (/\b(feria|congreso|evento|stand)\b/i.test(lower)) tipo = 'feria';

  const estado: ExtractedInteraccionData['estado'] = /\b(completad|cerrad|resuelt|finalizad)\b/i.test(lower)
    ? 'completada'
    : 'pendiente';

  const firstSentence = clean.split(/[.\n!?]/)[0]?.trim() || clean;
  const asunto = firstSentence.length > 80 ? `${firstSentence.slice(0, 77)}...` : firstSentence;

  return {
    asunto,
    tipo,
    fecha: today,
    estado,
    fechaLimite: '',
    lugar: '',
    empresaNombre: '',
    contactoNombre: '',
    descripcion: clean,
    resolucion: '',
    pasos: [],
    suggestedTags: [],
  };
}

export async function extractInteraccionWithAI(params: {
  rawText: string;
  existingTags?: string[];
}): Promise<{ data: ExtractedInteraccionData; source: 'gemini' | 'local_engine'; model?: string; notice?: string }> {
  const clean = (params.rawText || '').trim();
  const storedKey = (localStorage.getItem('gemini_api_key') || '').trim();

  if (storedKey && clean) {
    const res = await callGeminiJsonPrompt(
      storedKey,
      buildInteraccionPrompt(params.existingTags || []),
      `Texto a analizar:\n${clean}`
    );
    if (res?.parsed) {
      return {
        data: res.parsed as ExtractedInteraccionData,
        source: 'gemini',
        model: res.model,
      };
    }
  }

  return {
    data: extractInteraccionLocalFallback(clean),
    source: 'local_engine',
    notice: storedKey
      ? 'Gemini no respondió; se extrajeron los datos básicos con el motor local.'
      : 'Datos básicos extraídos con el motor local. Configura tu API Key de Gemini en Configuración para extracción inteligente completa.',
  };
}

export async function extractVoiceQuickCreateWithAI(params: {
  rawText: string;
  existingEmpresaTags?: string[];
  existingContactoTags?: string[];
  existingInteraccionTags?: string[];
}): Promise<VoiceQuickCreateResult> {
  const clean = (params.rawText || '').trim();
  const storedKey = (localStorage.getItem('gemini_api_key') || '').trim();
  const today = new Date().toISOString().slice(0, 10);

  if (storedKey && clean) {
    const systemPrompt = `Eres el asistente de alta rápida por voz de un SRM B2B (manavend). Hoy es ${today}.
El usuario ha dictado por voz una petición para crear UNA de estas 3 entidades:
- "empresa": proveedor o empresa nueva (ej. nombre de compañía, CIF, dirección, web, teléfono de empresa, sector).
- "contacto": persona de contacto nueva (ej. nombre y apellidos, cargo, móvil, email personal/profesional, empresa donde trabaja).
- "interaccion": reunión, llamada, correo o visita con un proveedor/contacto, acuerdos o próximas acciones.

REGLAS ESTRICTAS:
1. Clasifica en "entityType": "empresa" | "contacto" | "interaccion".
2. Rellena SOLO el objeto correspondiente a ese entityType ("empresa", "contacto" o "interaccion"), usando "" si falta un dato y resolviendo fechas relativas respecto a ${today}.
3. NUNCA inventes datos.
4. Responde únicamente con JSON puro:
{
  "entityType": "empresa | contacto | interaccion",
  "empresa": { "nombre": "", "nit": "", "tipo": "", "formaJuridica": "", "direccion": "", "cp": "", "ciudad": "", "provincia": "", "pais": "", "telefono": "", "email": "", "web": "", "cnae": "", "iban": "", "plazoPago": "", "suggestedTags": [] },
  "contacto": { "nombre": "", "cargo": "", "telefono": "", "email": "", "linkedin": "", "empresaNombre": "", "notas": "", "suggestedTags": [] },
  "interaccion": { "asunto": "", "tipo": "reunion|llamada|email|feria", "fecha": "${today}", "estado": "pendiente|completada", "fechaLimite": "", "lugar": "", "empresaNombre": "", "contactoNombre": "", "descripcion": "", "resolucion": "", "pasos": [], "suggestedTags": [] }
}`;

    const res = await callGeminiJsonPrompt(storedKey, systemPrompt, `Transcripción de voz:\n${clean}`);
    if (res?.parsed) {
      const p = res.parsed;
      const entityType: 'empresa' | 'contacto' | 'interaccion' =
        p.entityType === 'empresa' || p.entityType === 'contacto' || p.entityType === 'interaccion'
          ? p.entityType
          : 'interaccion';
      return {
        entityType,
        empresa: entityType === 'empresa' ? p.empresa : undefined,
        contacto: entityType === 'contacto' ? p.contacto : undefined,
        interaccion: entityType === 'interaccion' ? p.interaccion : undefined,
        source: 'gemini',
        model: res.model,
      };
    }
  }

  // Local fallback classification
  const lower = clean.toLowerCase();
  let entityType: 'empresa' | 'contacto' | 'interaccion' = 'interaccion';
  if (/\b(nueva empresa|nuevo proveedor|crear empresa|crear proveedor|cif|nif|s\.l\.|s\.a\.)\b/i.test(lower)) {
    entityType = 'empresa';
  } else if (/\b(nuevo contacto|crear contacto|añadir contacto|director|directora|responsable|gerente|jefe de)\b/i.test(lower)) {
    entityType = 'contacto';
  }

  return {
    entityType,
    empresa: entityType === 'empresa' ? (extractEntityLocalFallback('empresa', clean) as ExtractedEmpresaData) : undefined,
    contacto: entityType === 'contacto' ? (extractEntityLocalFallback('contacto', clean) as ExtractedContactoData) : undefined,
    interaccion: entityType === 'interaccion' ? extractInteraccionLocalFallback(clean) : undefined,
    source: 'local_engine',
    notice: storedKey
      ? 'Gemini no respondió; se usó el motor local.'
      : 'Clasificación básica local. Configura tu API Key de Gemini en Configuración para mejor precisión.',
  };
}
