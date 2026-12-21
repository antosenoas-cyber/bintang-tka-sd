import type { OptionKey, PublicQuestion, QuizReviewItem } from '../types.ts';

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Pick the most suitable Indonesian voice available on the device.
 */
export function pickIndonesianVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const exact = voices.find((v) => v.lang.toLowerCase() === 'id-id');
  if (exact) return exact;

  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
  if (prefix) return prefix;

  const byName = voices.find((v) =>
    /indonesia|bahasa/i.test(`${v.name} ${v.lang}`)
  );
  return byName || null;
}

/**
 * Convert written Indonesian TKA text and LaTeX/math symbols into natural spoken Indonesian.
 */
export function toSpokenIndonesian(raw: string): string {
  if (!raw) return '';
  let text = String(raw);

  // Common LaTeX commands before stripping delimiters
  text = text
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 per $2')
    .replace(/\\sqrt\{([^}]+)\}/g, 'akar kuadrat dari $1')
    .replace(/\\times/g, ' dikali ')
    .replace(/\\div/g, ' dibagi ')
    .replace(/\\cdot/g, ' dikali ')
    .replace(/\\pm/g, ' plus minus ')
    .replace(/\\leq/g, ' kurang dari atau sama dengan ')
    .replace(/\\geq/g, ' lebih dari atau sama dengan ')
    .replace(/\\neq/g, ' tidak sama dengan ')
    .replace(/\\approx/g, ' kira-kira ')
    .replace(/\\pi/g, ' pi ')
    .replace(/\\degree|\\circ/g, ' derajat ')
    .replace(/\\%/g, ' persen ')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\^\s*2\b/g, ' kuadrat')
    .replace(/\^\s*3\b/g, ' pangkat tiga')
    .replace(/\^\s*\{([^}]+)\}/g, ' pangkat $1');

  // Remove LaTeX math delimiters
  text = text.replace(/\$\$/g, ' ').replace(/\$/g, ' ');

  // Units and superscripts
  text = text
    .replace(/\bcm²\b|\bcm\^2\b/gi, 'sentimeter persegi')
    .replace(/\bm²\b|\bm\^2\b/gi, 'meter persegi')
    .replace(/\bkm²\b|\bkm\^2\b/gi, 'kilometer persegi')
    .replace(/\bcm³\b|\bcm\^3\b/gi, 'sentimeter kubik')
    .replace(/\bm³\b|\bm\^3\b/gi, 'meter kubik')
    .replace(/²/g, ' kuadrat')
    .replace(/³/g, ' pangkat tiga')
    .replace(/°/g, ' derajat');

  // Math symbols & simple fractions like 2/3
  text = text
    .replace(/(\d+)\s*\/\s*(\d+)/g, '$1 per $2')
    .replace(/×/g, ' dikali ')
    .replace(/÷/g, ' dibagi ')
    .replace(/−/g, ' dikurangi ')
    .replace(/(\d)\s*-\s*(\d)/g, '$1 dikurangi $2')
    .replace(/\+/g, ' ditambah ')
    .replace(/≠/g, ' tidak sama dengan ')
    .replace(/≤/g, ' kurang dari atau sama dengan ')
    .replace(/≥/g, ' lebih dari atau sama dengan ')
    .replace(/=/g, ' sama dengan ')
    .replace(/%/g, ' persen ')
    .replace(/\.{3,}|…/g, ' titik-titik ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function buildQuestionSpeechText(
  question: PublicQuestion,
  questionNumber: number,
  includeOptions: boolean
): string {
  const parts: string[] = [`Soal nomor ${questionNumber}.`];

  if (question.stimulasiTeks?.trim()) {
    parts.push(`Bacaan. ${toSpokenIndonesian(question.stimulasiTeks)}.`);
  }

  parts.push(`Pertanyaan. ${toSpokenIndonesian(question.pertanyaan)}.`);

  if (includeOptions) {
    for (const key of OPTION_KEYS) {
      const optText = question[`opsi${key}` as const];
      if (optText?.trim()) {
        parts.push(`Pilihan ${key}. ${toSpokenIndonesian(optText)}.`);
      }
    }
  }

  return parts.join(' ');
}

export function buildReviewSpeechText(
  item: QuizReviewItem,
  questionNumber: number
): string {
  const parts: string[] = [
    `Pembahasan soal nomor ${questionNumber}.`,
    `Kunci jawaban adalah ${item.jawabanBenar}.`,
    toSpokenIndonesian(item.pembahasan),
  ];
  return parts.join(' ');
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore browser speech cancel errors
  }
}
