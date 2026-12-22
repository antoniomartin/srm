import React, { useState, useEffect } from 'react';
import { Mic, Square, Sparkles, X, Loader2, Building2, Users, MessageSquare, AlertCircle } from 'lucide-react';
import { useSpeechDictation } from '../../hooks/useSpeechDictation';
import {
  extractVoiceQuickCreateWithAI,
  extractEntityWithAI,
  extractInteraccionWithAI,
  VoiceQuickCreateResult,
} from '../../services/aiExtractService';

interface VoiceQuickCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingEmpresaTags: string[];
  existingContactoTags: string[];
  existingInteraccionTags: string[];
  onResult: (result: VoiceQuickCreateResult) => void;
}

type ModeOption = 'auto' | 'empresa' | 'contacto' | 'interaccion';

export const VoiceQuickCreateModal: React.FC<VoiceQuickCreateModalProps> = ({
  isOpen,
  onClose,
  existingEmpresaTags,
  existingContactoTags,
  existingInteraccionTags,
  onResult,
}) => {
  const [transcript, setTranscript] = useState('');
  const [mode, setMode] = useState<ModeOption>('auto');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const speech = useSpeechDictation({
    onTranscriptChunk: (chunk) => {
      setTranscript((prev) => (prev.trim() ? `${prev.trim()} ${chunk}` : chunk));
      setError(null);
    },
    onError: (msg) => setError(msg),
  });

  useEffect(() => {
    if (!isOpen) {
      speech.stop();
      setTranscript('');
      setError(null);
      setIsProcessing(false);
      setMode('auto');
      return;
    }
    if (speech.isSupported) {
      const timer = setTimeout(() => {
        speech.start();
      }, 150);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleProcess = async () => {
    const clean = transcript.trim();
    if (!clean) {
      setError('Dicta o escribe primero lo que quieres registrar.');
      return;
    }
    if (speech.isListening) {
      speech.stop();
    }
    setIsProcessing(true);
    setError(null);
    try {
      let result: VoiceQuickCreateResult;
      if (mode === 'auto') {
        result = await extractVoiceQuickCreateWithAI({
          rawText: clean,
          existingEmpresaTags,
          existingContactoTags,
          existingInteraccionTags,
        });
      } else if (mode === 'interaccion') {
        const res = await extractInteraccionWithAI({
          rawText: clean,
          existingTags: existingInteraccionTags,
        });
        result = {
          entityType: 'interaccion',
          interaccion: res.data,
          source: res.source,
          model: res.model,
          notice: res.notice,
        };
      } else {
        const res = await extractEntityWithAI({
          entityType: mode,
          rawText: clean,
          imageBase64: '',
          existingTags: mode === 'empresa' ? existingEmpresaTags : existingContactoTags,
        });
        result = {
          entityType: mode,
          empresa: mode === 'empresa' ? res.data : undefined,
          contacto: mode === 'contacto' ? res.data : undefined,
          source: res.source,
          model: res.model,
          notice: res.notice,
        };
      }
      onResult(result);
    } catch (err: any) {
      setError(err?.message || 'Error al procesar con Gemini.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="bg-[#0F2942] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0D9488] flex items-center justify-center shadow-sm">
              <Mic className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-bold leading-tight">Alta rápida por voz con Gemini</h3>
              <p className="text-[11px] text-slate-300">
                Dicta una empresa, un contacto o una interacción y la IA rellena la ficha
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              speech.stop();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Tipo selector */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5">
              Tipo de registro
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'auto' as ModeOption, label: 'Auto (IA)', icon: Sparkles },
                { id: 'empresa' as ModeOption, label: 'Empresa', icon: Building2 },
                { id: 'contacto' as ModeOption, label: 'Contacto', icon: Users },
                { id: 'interaccion' as ModeOption, label: 'Interacción', icon: MessageSquare },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0F2942] text-white border-[#0F2942] shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Microphone control */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2.5 min-w-0">
              {speech.isListening ? (
                <span className="w-3 h-3 rounded-full bg-rose-500 animate-pulse shrink-0" />
              ) : (
                <span className="w-3 h-3 rounded-full bg-slate-300 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800">
                  {speech.isListening
                    ? 'Escuchando tu voz...'
                    : speech.isSupported
                    ? 'Micrófono en pausa'
                    : 'Dictado no disponible en este navegador'}
                </p>
                {speech.interimText ? (
                  <p className="text-[11px] text-rose-600 italic truncate">{speech.interimText}</p>
                ) : (
                  <p className="text-[11px] text-slate-500 truncate">
                    Ej: "Nuevo contacto Laura Gómez, compras en Finsa, móvil 600123456"
                  </p>
                )}
              </div>
            </div>
            {speech.isSupported && (
              <button
                type="button"
                onClick={speech.toggle}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  speech.isListening
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-[#0D9488] hover:bg-[#0F766E] text-white'
                }`}
              >
                {speech.isListening ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Detener
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Hablar
                  </>
                )}
              </button>
            )}
          </div>

          {/* Editable transcript */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">
                Texto transcrito (puedes editarlo antes de procesar)
              </label>
              {transcript && (
                <button
                  type="button"
                  onClick={() => setTranscript('')}
                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
            <textarea
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                if (error) setError(null);
              }}
              rows={4}
              placeholder="Habla al micrófono o escribe aquí tu nota de voz..."
              className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488] resize-y text-slate-800"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                speech.stop();
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleProcess}
              disabled={isProcessing || !transcript.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#D97706] hover:bg-[#B45309] text-white disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-colors cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Procesando con Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Crear ficha con IA
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
