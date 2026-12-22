import { useState, useEffect, useRef, useCallback } from 'react';

interface UseSpeechDictationOptions {
  lang?: string;
  onTranscriptChunk?: (chunk: string) => void;
  onError?: (message: string) => void;
}

export function useSpeechDictation(options: UseSpeechDictationOptions = {}) {
  const { lang = 'es-ES', onTranscriptChunk, onError } = options;
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const recognitionRef = useRef<any>(null);
  const onChunkRef = useRef(onTranscriptChunk);
  const onErrorRef = useRef(onError);
  onChunkRef.current = onTranscriptChunk;
  onErrorRef.current = onError;

  const isSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
  }, []);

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

  const start = useCallback(() => {
    const SpeechRec =
      typeof window !== 'undefined' &&
      ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
    if (!SpeechRec) {
      onErrorRef.current?.('Tu navegador no soporta dictado por voz. Prueba con Chrome o Edge.');
      return false;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsListening(true);
        setInterimText('');
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const transcript = res[0]?.transcript || '';
          if (res.isFinal) {
            finalTranscript += transcript;
          } else {
            currentInterim += transcript;
          }
        }

        setInterimText(currentInterim);
        if (finalTranscript.trim()) {
          onChunkRef.current?.(finalTranscript.trim());
        }
      };

      recognition.onerror = (event: any) => {
        const err = event?.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          onErrorRef.current?.('Permiso de micrófono denegado. Actívalo en el navegador.');
        } else if (err === 'no-speech') {
          onErrorRef.current?.('No se detectó voz. Intenta hablar más cerca del micrófono.');
        } else if (err !== 'aborted') {
          onErrorRef.current?.(`Error de micrófono (${err || 'desconocido'}).`);
        }
        setIsListening(false);
        setInterimText('');
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText('');
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      return true;
    } catch {
      onErrorRef.current?.('No se pudo iniciar el micrófono.');
      setIsListening(false);
      return false;
    }
  }, [lang]);

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, start, stop]);

  return {
    isSupported,
    isListening,
    interimText,
    start,
    stop,
    toggle,
  };
}
