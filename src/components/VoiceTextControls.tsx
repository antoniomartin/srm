import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, Sparkles, Loader2 } from 'lucide-react';
import { polishInteractionTextWithAI } from '../services/aiExtractService';

interface VoiceTextControlsProps {
  value: string;
  onChange: (newValue: string) => void;
  onCommit?: (newValue: string) => void;
  fieldType: 'descripcion' | 'resolucion';
}

export const VoiceTextControls: React.FC<VoiceTextControlsProps> = ({
  value,
  onChange,
  onCommit,
  fieldType,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [isPolishing, setIsPolishing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const isSpeechSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const hasGeminiKey =
    typeof window !== 'undefined' && Boolean((localStorage.getItem('gemini_api_key') || '').trim());

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
  };

  const toggleListening = () => {
    setNotice(null);
    if (isListening) {
      stopListening();
      return;
    }

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setNotice('El dictado por voz no es compatible con este navegador.');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'es-ES';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
        setInterimText('');
      };

      recognition.onresult = (event: any) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalChunk += transcript;
          } else {
            interimChunk += transcript;
          }
        }
        setInterimText(interimChunk.trim());

        const cleanFinal = finalChunk.trim();
        if (cleanFinal) {
          const current = valueRef.current || '';
          const sep =
            current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
          const next = `${current}${sep}${cleanFinal}`;
          valueRef.current = next;
          onChange(next);
        }
      };

      recognition.onerror = (event: any) => {
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setNotice('Permiso de micrófono denegado en el navegador.');
        } else if (event?.error !== 'aborted' && event?.error !== 'no-speech') {
          setNotice(`Error de micrófono: ${event?.error || 'desconocido'}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText('');
        recognitionRef.current = null;
        onCommit?.(valueRef.current);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setNotice('No se pudo iniciar el micrófono.');
    }
  };

  const handlePolish = async () => {
    if (!value.trim() || isPolishing) return;
    if (isListening) stopListening();
    setNotice(null);
    setIsPolishing(true);
    try {
      const res = await polishInteractionTextWithAI(value, fieldType);
      if (res.error) {
        setNotice(res.error);
      } else if (res.text && res.text !== value) {
        valueRef.current = res.text;
        onChange(res.text);
        onCommit?.(res.text);
      }
    } finally {
      setIsPolishing(false);
    }
  };

  if (!isSpeechSupported && !hasGeminiKey) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        {isSpeechSupported && (
          <button
            type="button"
            onClick={toggleListening}
            title={
              isListening
                ? 'Detener dictado por voz'
                : 'Dictar por voz en español (gratis, tiempo real)'
            }
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
              isListening
                ? 'bg-rose-600 text-white border-rose-600 animate-pulse shadow-xs'
                : 'bg-white text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 border-slate-200'
            }`}
          >
            {isListening ? (
              <>
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Detener</span>
              </>
            ) : (
              <>
                <Mic className="w-3 h-3 text-rose-500" />
                <span>Dictar</span>
              </>
            )}
          </button>
        )}

        {hasGeminiKey && value.trim().length > 0 && (
          <button
            type="button"
            onClick={handlePolish}
            disabled={isPolishing}
            title="Limpiar muletillas y redactar profesionalmente con tu API Key de Gemini"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 disabled:opacity-50 transition-all cursor-pointer"
          >
            {isPolishing ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            <span>Pulir con IA</span>
          </button>
        )}
      </div>

      {isListening && (
        <span className="text-[10px] text-rose-600 font-medium max-w-[260px] truncate">
          {interimText ? `🎙️ "${interimText}..."` : '🎙️ Escuchando... habla ahora'}
        </span>
      )}

      {notice && (
        <span className="text-[10px] text-amber-700 font-medium">{notice}</span>
      )}
    </div>
  );
};
