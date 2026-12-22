/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { Sparkles, ChevronDown, ChevronUp, Image as ImageIcon, X, Loader2, CheckCircle2, AlertCircle, Mic, Square } from 'lucide-react';
import { extractEntityWithAI, extractInteraccionWithAI, ExtractedInteraccionData } from '../services/aiExtractService';
import { useSpeechDictation } from '../hooks/useSpeechDictation';

export interface ExtractedEmpresaData {
  nombre?: string;
  nit?: string;
  tipo?: string;
  formaJuridica?: string;
  direccion?: string;
  cp?: string;
  ciudad?: string;
  provincia?: string;
  pais?: string;
  telefono?: string;
  email?: string;
  web?: string;
  cnae?: string;
  iban?: string;
  plazoPago?: string;
  suggestedTags?: string[];
}

export interface ExtractedContactoData {
  nombre?: string;
  cargo?: string;
  telefono?: string;
  email?: string;
  linkedin?: string;
  empresaNombre?: string;
  notas?: string;
  suggestedTags?: string[];
}

interface AiAutofillBoxProps {
  entityType: 'empresa' | 'contacto' | 'interaccion';
  existingTags?: string[];
  defaultOpen?: boolean;
  onExtracted: (
    data: ExtractedEmpresaData & ExtractedContactoData & ExtractedInteraccionData,
    meta: { source: string; model?: string; isFallback?: boolean; notice?: string }
  ) => number; // returns count of fields filled
}

export const AiAutofillBox: React.FC<AiAutofillBoxProps> = ({
  entityType,
  existingTags = [],
  defaultOpen = false,
  onExtracted,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [rawText, setRawText] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const speech = useSpeechDictation({
    onTranscriptChunk: (chunk) => {
      setRawText((prev) => (prev.trim() ? `${prev.trim()} ${chunk}` : chunk));
      setStatus(null);
    },
    onError: (msg) => setStatus({ type: 'error', text: msg }),
  });

  const handleFileChange = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setImageBase64(reader.result);
        setStatus(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleFileChange(file);
          break;
        }
      }
    }
  };

  const handleExtract = async () => {
    if (!rawText.trim() && !imageBase64) {
      setStatus({ type: 'error', text: 'Pega un texto o adjunta una imagen (ej. tarjeta de visita) primero.' });
      return;
    }

    setLoading(true);
    setStatus(null);

    try {
      const json =
        entityType === 'interaccion'
          ? await extractInteraccionWithAI({ rawText, existingTags })
          : await extractEntityWithAI({
              entityType,
              rawText,
              imageBase64,
              existingTags,
            });

      const isFallback = 'isFallback' in json ? json.isFallback : json.source === 'local_engine';
      const filledCount = onExtracted((json.data || {}) as any, {
        source: json.source || 'local_engine',
        model: json.model,
        isFallback,
        notice: json.notice,
      });

      if (filledCount === 0) {
        setStatus({
          type: 'warning',
          text: json.notice || 'No se encontraron nuevos campos vacíos que rellenar con esa entrada.',
        });
      } else if (isFallback) {
        setStatus({
          type: 'warning',
          text: `${filledCount} campo${filledCount === 1 ? '' : 's'} rellenado${filledCount === 1 ? '' : 's'} (motor local). ${json.notice || ''}`,
        });
      } else {
        setStatus({
          type: 'success',
          text: `¡Listo! ${filledCount} campo${filledCount === 1 ? '' : 's'} rellenado${filledCount === 1 ? '' : 's'} con Gemini (${json.model || 'Flash'}). Revisa los datos antes de guardar.`,
        });
      }
    } catch (err: any) {
      setStatus({
        type: 'error',
        text: err?.message || 'Error al extraer datos con IA.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/70 via-violet-50/50 to-sky-50/60 overflow-hidden shadow-2xs">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-indigo-50/80 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-indigo-600 text-white shadow-2xs">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div>
            <span className="text-xs font-bold text-indigo-950">
              Autocompletar con IA Gemini
            </span>
            <span className="hidden sm:inline text-[11px] text-indigo-700/80 ml-2">
              {entityType === 'interaccion'
                ? 'Dicta por voz o pega notas de la reunión para rellenar todo'
                : 'Dicta por voz, pega una firma/texto o foto de tarjeta'}
            </span>
          </div>
        </div>
        <span className="text-indigo-600">
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-indigo-100/80 bg-white/70">
          <textarea
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              if (status) setStatus(null);
            }}
            onPaste={handlePaste}
            rows={3}
            placeholder={
              entityType === 'empresa'
                ? 'Dicta por voz o pega aquí la firma de un correo, aviso legal de la web, datos de factura o Ctrl+V para pegar una imagen...'
                : entityType === 'contacto'
                ? 'Dicta por voz o pega aquí la firma de un email, perfil de LinkedIn o Ctrl+V para pegar la foto de una tarjeta...'
                : 'Dicta por voz o describe la interacción (ej: "Llamada con Laura de Finsa para revisar tarifas, pendiente enviar oferta el viernes")...'
            }
            className="w-full px-3 py-2 text-xs bg-white border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-400 resize-y text-slate-800 placeholder:text-slate-400"
          />

          {speech.isListening && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-rose-50 border border-rose-200 rounded-lg text-[11px] text-rose-700">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
              <span className="font-semibold shrink-0">Escuchando...</span>
              {speech.interimText && <span className="italic text-rose-600 truncate">{speech.interimText}</span>}
            </div>
          )}

          {imageBase64 && (
            <div className="flex items-center gap-2.5 p-2 bg-indigo-50/70 border border-indigo-200 rounded-lg">
              <img
                src={imageBase64}
                alt="Vista previa adjunta"
                className="w-12 h-12 object-cover rounded border border-indigo-200 bg-white"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-indigo-950 truncate">Imagen adjunta lista para analizar</p>
                <p className="text-[10px] text-indigo-700">Se analizará con Gemini 2.5 Flash multimodal</p>
              </div>
              <button
                type="button"
                onClick={() => setImageBase64('')}
                className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                title="Quitar imagen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleFileChange(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-white border border-indigo-200 rounded-lg hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {imageBase64 ? 'Cambiar imagen' : 'Subir tarjeta / imagen'}
              </button>
              {speech.isSupported && (
                <button
                  type="button"
                  onClick={speech.toggle}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    speech.isListening
                      ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {speech.isListening ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      Detener voz
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      Dictar por voz
                    </>
                  )}
                </button>
              )}
              {(rawText || imageBase64) && (
                <button
                  type="button"
                  onClick={() => {
                    setRawText('');
                    setImageBase64('');
                    setStatus(null);
                  }}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-700 px-1.5 py-1 cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleExtract}
              disabled={loading || (!rawText.trim() && !imageBase64)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-2xs transition-all cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Extrayendo...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Extraer y rellenar
                </>
              )}
            </button>
          </div>

          {status && (
            <div
              className={`flex items-start gap-2 p-2 rounded-lg text-[11px] leading-snug ${
                status.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : status.type === 'warning'
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {status.type === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle
                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                    status.type === 'warning' ? 'text-amber-600' : 'text-rose-600'
                  }`}
                />
              )}
              <span>{status.text}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
