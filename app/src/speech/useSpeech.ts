import { useCallback, useEffect, useRef, useState } from 'react';
import type { ExpoSpeechRecognitionModule as ModuleType } from 'expo-speech-recognition';

export interface SpeechState {
  /** False when no recogniser exists (Expo Go, headless browser, denied permission). */
  supported: boolean;
  listening: boolean;
  interim: string;
  final: string;
  error: string | null;
}

export interface SpeechControls extends SpeechState {
  start: () => Promise<void>;
  stop: () => void;
  reset: () => void;
}

type Module = typeof ModuleType;

let cached: Module | null | undefined;
function loadModule(): Module | null {
  if (cached !== undefined) return cached;
  try {
    // Optional native dependency: absent in Expo Go, present in dev/EAS builds and on web.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as { ExpoSpeechRecognitionModule: Module };
    cached = mod.ExpoSpeechRecognitionModule ?? null;
    if (cached && typeof cached.isRecognitionAvailable === 'function' && !cached.isRecognitionAvailable()) cached = null;
  } catch {
    cached = null;
  }
  return cached;
}

/**
 * On-device speech recognition. Native builds use the platform recogniser via
 * expo-speech-recognition; web uses the browser's Web Speech API through the
 * same module. When neither exists, `supported` is false and the UI falls
 * back to typing.
 */
export function useSpeech(lang = 'en-GB'): SpeechControls {
  const module = useRef<Module | null>(loadModule());
  const [state, setState] = useState<SpeechState>({ supported: module.current !== null, listening: false, interim: '', final: '', error: null });
  const finalRef = useRef('');

  useEffect(() => {
    const m = module.current;
    if (!m) return;
    const subs = [
      m.addListener('start', () => setState((s) => ({ ...s, listening: true, error: null }))),
      m.addListener('end', () => setState((s) => ({ ...s, listening: false, interim: '' }))),
      m.addListener('result', (ev) => {
        const text = ev.results?.[0]?.transcript ?? '';
        if (ev.isFinal) {
          finalRef.current = [finalRef.current, text].filter(Boolean).join(' ');
          setState((s) => ({ ...s, final: finalRef.current, interim: '' }));
        } else {
          setState((s) => ({ ...s, interim: text }));
        }
      }),
      m.addListener('error', (ev) => {
        if (ev.error === 'aborted') return;
        const friendly =
          ev.error === 'no-speech' ? "I didn't catch anything. Try again, a bit closer to the phone." :
          ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Microphone access is off. You can type the job instead.' :
          ev.error === 'network' ? 'Speech recognition needs a connection on this device. You can type instead.' :
          `Recording stopped (${ev.error}).`;
        setState((s) => ({ ...s, listening: false, error: friendly }));
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  const start = useCallback(async () => {
    const m = module.current;
    if (!m) return;
    const perm = await m.requestPermissionsAsync();
    if (!perm.granted) {
      setState((s) => ({ ...s, supported: false, error: 'Microphone access is off. You can type the job instead.' }));
      return;
    }
    finalRef.current = '';
    setState((s) => ({ ...s, final: '', interim: '', error: null }));
    m.start({ lang, interimResults: true, continuous: true, maxAlternatives: 1, addsPunctuation: true });
  }, [lang]);

  const stop = useCallback(() => module.current?.stop(), []);
  const reset = useCallback(() => {
    finalRef.current = '';
    setState((s) => ({ ...s, final: '', interim: '', error: null }));
  }, []);

  return { ...state, start, stop, reset };
}
