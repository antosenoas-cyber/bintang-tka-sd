import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import {
  isSpeechSupported,
  pickIndonesianVoice,
  stopSpeech,
} from '../lib/speechUtils.ts';

type SpeechState = 'idle' | 'playing' | 'paused';

const SPEED_OPTIONS = [
  { value: 0.85, label: 'Lambat' },
  { value: 1.0, label: 'Normal' },
  { value: 1.2, label: 'Cepat' },
];

interface QuestionAudioPlayerProps {
  /** Key identifying the current question so playback resets when navigating */
  resetKey: string;
  /** Full spoken text for the current question (with or without choices) */
  buildText: (includeOptions: boolean) => string;
  /** Compact inline mode for Pembahasan / review cards */
  compact?: boolean;
  /** Optional custom button label in compact mode */
  compactLabel?: string;
}

export function QuestionAudioPlayer({
  resetKey,
  buildText,
  compact = false,
  compactLabel = 'Dengarkan Pembahasan',
}: QuestionAudioPlayerProps) {
  const supported = isSpeechSupported();
  const [state, setState] = useState<SpeechState>('idle');
  const [includeOptions, setIncludeOptions] = useState(true);
  const [rate, setRate] = useState<number>(1.0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const handleStop = useCallback(() => {
    utteranceRef.current = null;
    stopSpeech();
    setState('idle');
    setAudioError(null);
  }, []);

  // Stop speech whenever switching question or unmounting
  useEffect(() => {
    handleStop();
    return () => {
      stopSpeech();
    };
  }, [resetKey, handleStop]);

  // Pre-warm voices list on mobile browsers where getVoices() loads async
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const onVoicesChanged = () => {
      synth.getVoices();
    };
    synth.getVoices();
    synth.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      synth.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, [supported]);

  const startSpeaking = useCallback(
    (withOptions: boolean, customRate: number) => {
      if (!supported) {
        setAudioError('Browser di perangkat ini belum mendukung pemutaran suara.');
        return;
      }
      const text = buildText(withOptions).trim();
      if (!text) return;

      try {
        stopSpeech();
        setAudioError(null);
        const utter = new window.SpeechSynthesisUtterance(text);
        const voice = pickIndonesianVoice();
        if (voice) {
          utter.voice = voice;
          utter.lang = voice.lang;
        } else {
          utter.lang = 'id-ID';
        }
        utter.rate = customRate;
        utter.pitch = 1.0;

        utter.onstart = () => setState('playing');
        utter.onpause = () => setState('paused');
        utter.onresume = () => setState('playing');
        utter.onend = () => {
          if (utteranceRef.current === utter) {
            utteranceRef.current = null;
            setState('idle');
          }
        };
        utter.onerror = (event) => {
          if (event.error === 'interrupted' || event.error === 'canceled') {
            return;
          }
          utteranceRef.current = null;
          setState('idle');
          setAudioError('Suara gagal diputar. Pastikan volume HP aktif lalu coba lagi.');
        };

        utteranceRef.current = utter;
        setState('playing');
        window.speechSynthesis.speak(utter);
      } catch {
        setState('idle');
        setAudioError('Tidak dapat memutar audio pada perangkat ini.');
      }
    },
    [supported, buildText]
  );

  const handlePrimaryClick = () => {
    if (!supported) {
      setAudioError('Browser di perangkat ini belum mendukung pemutaran suara.');
      return;
    }
    if (state === 'idle') {
      startSpeaking(includeOptions, rate);
      return;
    }
    if (state === 'playing') {
      try {
        window.speechSynthesis.pause();
        setState('paused');
      } catch {
        handleStop();
      }
      return;
    }
    if (state === 'paused') {
      try {
        window.speechSynthesis.resume();
        setState('playing');
      } catch {
        startSpeaking(includeOptions, rate);
      }
    }
  };

  if (compact) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!supported}
          onClick={handlePrimaryClick}
          className={`skeuo-btn px-3 py-1.5 text-xs ${
            state === 'playing' ? 'skeuo-btn-amber' : 'skeuo-btn-cream'
          }`}
        >
          {!supported ? (
            <VolumeX size={14} />
          ) : state === 'playing' ? (
            <Pause size={14} />
          ) : state === 'paused' ? (
            <Play size={14} />
          ) : (
            <Volume2 size={14} />
          )}
          <span>
            {state === 'playing'
              ? 'Jeda Suara'
              : state === 'paused'
                ? 'Lanjutkan'
                : compactLabel}
          </span>
        </button>
        {state !== 'idle' && (
          <button
            type="button"
            onClick={handleStop}
            aria-label="Hentikan suara"
            className="skeuo-btn skeuo-btn-brick px-2.5 py-1.5 text-xs"
          >
            <Square size={12} />
          </button>
        )}
        {audioError && <span className="text-[11px] text-terracotta">{audioError}</span>}
      </div>
    );
  }

  return (
    <div className="skeuo-recessed rounded-2xl p-3 sm:p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!supported}
            onClick={handlePrimaryClick}
            className={`skeuo-btn px-3.5 py-2 text-xs sm:text-sm ${
              state === 'playing' ? 'skeuo-btn-amber' : 'skeuo-btn-cobalt'
            }`}
          >
            {!supported ? (
              <VolumeX size={16} />
            ) : state === 'playing' ? (
              <Pause size={16} />
            ) : state === 'paused' ? (
              <Play size={16} />
            ) : (
              <Volume2 size={16} />
            )}
            <span>
              {state === 'playing'
                ? 'Jeda Audio'
                : state === 'paused'
                  ? 'Lanjutkan Audio'
                  : 'Dengarkan Soal'}
            </span>
          </button>

          {state !== 'idle' && (
            <button
              type="button"
              onClick={handleStop}
              className="skeuo-btn skeuo-btn-brick px-3 py-2 text-xs sm:text-sm"
            >
              <Square size={14} />
              <span>Stop</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeOptions}
              onChange={(e) => {
                const next = e.target.checked;
                setIncludeOptions(next);
                if (state === 'playing') {
                  startSpeaking(next, rate);
                }
              }}
              className="h-4 w-4 accent-cobalt rounded cursor-pointer"
            />
            <span>Baca Pilihan A–D</span>
          </label>

          <select
            aria-label="Kecepatan suara"
            value={rate}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRate(next);
              if (state === 'playing') {
                startSpeaking(includeOptions, next);
              }
            }}
            className="skeuo-input rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink"
          >
            {SPEED_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!supported && (
        <p className="text-xs text-terracotta">
          Browser ini belum mendukung fitur pembacaan suara otomatis. Gunakan Chrome di HP Android atau Safari di iPhone.
        </p>
      )}
      {supported && audioError && (
        <p className="text-xs text-terracotta">{audioError}</p>
      )}
      {supported && !audioError && state === 'playing' && (
        <p className="text-xs font-medium text-cobalt flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-cobalt animate-pulse" />
          Sedang membacakan soal dalam bahasa Indonesia...
        </p>
      )}
    </div>
  );
}
