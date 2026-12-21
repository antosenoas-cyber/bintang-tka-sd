import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  HelpCircle,
  Home,
  Send,
  XCircle,
} from 'lucide-react';
import type { OptionKey, PublicQuestion, QuizSubmitResult } from '../types.ts';
import { isSafeImageSrc } from '../lib/imageUtils.ts';
import { ConfirmDialog } from './AvatarBadge.tsx';
import { MathText } from './MathText.tsx';
import { QuestionAudioPlayer } from './QuestionAudioPlayer.tsx';
import {
  buildQuestionSpeechText,
  buildReviewSpeechText,
  stopSpeech,
} from '../lib/speechUtils.ts';

export interface ActiveQuizSession {
  sessionId: string;
  mode: string;
  mapel: string;
  questions: PublicQuestion[];
  timeLimitSeconds: number;
}

interface QuizEngineProps {
  session: ActiveQuizSession;
  onSubmitQuiz: (
    sessionId: string,
    answers: Record<string, OptionKey>,
    durasiDetik: number
  ) => Promise<QuizSubmitResult>;
  onExit: () => void;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function QuizEngine({ session, onSubmitQuiz, onExit }: QuizEngineProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<QuizSubmitResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'wrong'>('all');

  const currentQuestion = session.questions[currentIndex];
  const remaining = Math.max(0, session.timeLimitSeconds - elapsedSeconds);
  const answeredCount = Object.keys(answers).length;

  useEffect(() => {
    if (result) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [result]);

  useEffect(() => {
    if (result || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = e.key.toUpperCase();
      if (['A', 'B', 'C', 'D'].includes(key)) {
        setAnswers((prev) => ({ ...prev, [currentQuestion.id]: key as OptionKey }));
      } else if (e.key === 'ArrowRight' && currentIndex < session.questions.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentIndex, currentQuestion, result, session.questions.length]);

  const handleConfirmSubmit = async () => {
    stopSpeech();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await onSubmitQuiz(session.sessionId, answers, Math.max(1, elapsedSeconds));
      setResult(res);
      setConfirmSubmitOpen(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengirim jawaban.');
      setConfirmSubmitOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  // ===================== RESULT & PEMBAHASAN LENGKAP =====================
  if (result) {
    const filteredReview = result.review.filter((item) => {
      if (reviewFilter === 'correct') return item.benar;
      if (reviewFilter === 'wrong') return !item.benar;
      return true;
    });
    const isPass = result.scoreRecord.skor >= 75;

    return (
      <div className="space-y-6">
        <section className="skeuo-paper rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-ink-muted">
                Hasil {result.scoreRecord.mode} · {result.scoreRecord.mapel}
              </p>
              <h1 className="font-display text-3xl font-bold text-ink mt-1">
                {result.scoreRecord.skor === 100
                  ? 'Luar Biasa! Nilai Sempurna!'
                  : isPass
                    ? 'Hebat! Kamu Berhasil Tuntas!'
                    : 'Tetap Semangat! Pelajari Pembahasannya'}
              </h1>
              <p className="mt-2 text-sm text-ink-muted">{result.syncMessage}</p>
            </div>

            <div
              className={`rounded-2xl border px-7 py-4 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_3px_0_rgba(43,36,29,0.2)] ${
                isPass
                  ? 'bg-gradient-to-b from-[#e1f6ea] to-[#b8e6cb] border-[#6cb88c] text-[#11462b]'
                  : 'bg-gradient-to-b from-[#fcece8] to-[#f4cec5] border-[#cf897b] text-[#6d1f14]'
              }`}
            >
              <p className="text-xs font-bold">Nilai Akhir</p>
              <p className="font-mono text-4xl font-bold tabular-nums leading-none mt-1">
                {result.scoreRecord.skor}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Jawaban Benar</span>
              <p className="font-mono text-2xl font-bold text-leaf tabular-nums mt-0.5">
                {result.scoreRecord.benar}/{result.scoreRecord.totalSoal}
              </p>
            </div>
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Poin Didapat</span>
              <p className="font-mono text-2xl font-bold text-amber-dark tabular-nums mt-0.5">
                +{result.poinDidapat}
              </p>
            </div>
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Total Poin Baru</span>
              <p className="font-mono text-2xl font-bold text-cobalt tabular-nums mt-0.5">
                {result.poinTotalBaru}
              </p>
            </div>
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Durasi</span>
              <p className="font-mono text-2xl font-bold text-ink tabular-nums mt-0.5">
                {formatTimer(result.scoreRecord.durasiDetik)}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="skeuo-recessed inline-flex rounded-xl p-1 gap-1">
              <button
                type="button"
                onClick={() => setReviewFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  reviewFilter === 'all' ? 'bg-[#fffdf8] text-ink shadow-sm' : 'text-ink-muted'
                }`}
              >
                Semua ({result.review.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter('correct')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  reviewFilter === 'correct' ? 'bg-[#fffdf8] text-leaf shadow-sm' : 'text-ink-muted'
                }`}
              >
                Benar ({result.scoreRecord.benar})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter('wrong')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  reviewFilter === 'wrong' ? 'bg-[#fffdf8] text-terracotta shadow-sm' : 'text-ink-muted'
                }`}
              >
                Salah ({result.scoreRecord.salah})
              </button>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="skeuo-btn skeuo-btn-cobalt px-5 py-2.5 text-sm"
            >
              <Home size={16} />
              <span>Kembali ke Dashboard</span>
            </button>
          </div>
        </section>

        {/* Detailed Pembahasan Cards */}
        <div className="space-y-4">
          {filteredReview.map((item) => {
            const origIndex = result.review.findIndex((r) => r.questionId === item.questionId);
            return (
              <article key={item.questionId} className="skeuo-paper rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e4dac5]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
                    <span className="font-mono font-bold text-ink">Soal {origIndex + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.mapel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.kodeTP}</span>
                  </div>
                  {item.benar ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-leaf">
                      <CheckCircle2 size={16} /> Jawaban Benar
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-terracotta">
                      <XCircle size={16} /> Jawaban Belum Tepat
                    </span>
                  )}
                </div>

                {item.stimulasiTeks && (
                  <div className="mt-4 rounded-xl bg-[#f5efe3] border border-[#ddd1bc] p-3.5 text-sm leading-relaxed text-ink">
                    <MathText text={item.stimulasiTeks} />
                  </div>
                )}

                {isSafeImageSrc(item.gambarSoal) && (
                  <div className="mt-4 overflow-hidden rounded-xl border border-[#d6c8b0] bg-white p-2 max-w-lg">
                    <img
                      src={item.gambarSoal}
                      alt={`Ilustrasi soal ${origIndex + 1}`}
                      referrerPolicy="no-referrer"
                      className="max-h-72 w-auto rounded-lg object-contain mx-auto"
                    />
                  </div>
                )}

                <p className="mt-4 text-sm sm:text-base font-bold text-ink leading-relaxed">
                  <MathText text={item.pertanyaan} />
                </p>

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {OPTION_KEYS.map((key) => {
                    const optText = item[`opsi${key}` as const];
                    const optImg = item[`gambarOpsi${key}` as const];
                    const isCorrect = item.jawabanBenar === key;
                    const isStudentChoice = item.jawabanSiswa === key;
                    let cls = 'bg-[#faf6ee] border-[#ded2be] text-ink';
                    if (isCorrect) {
                      cls = 'bg-[#e7f7ed] border-[#6cb88c] text-[#11462b] font-bold';
                    } else if (isStudentChoice && !isCorrect) {
                      cls = 'bg-[#fdece9] border-[#d3887a] text-[#7a2115] font-semibold';
                    }
                    return (
                      <div key={key} className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm flex items-start gap-2.5 ${cls}`}>
                        <span className="font-mono font-bold shrink-0">{key}.</span>
                        <div className="flex-1 space-y-1.5">
                          <MathText text={optText} />
                          {isSafeImageSrc(optImg) && (
                            <img
                              src={optImg}
                              alt={`Gambar pilihan ${key}`}
                              referrerPolicy="no-referrer"
                              className="max-h-28 w-auto rounded-lg border border-black/10 bg-white object-contain"
                            />
                          )}
                        </div>
                        {isCorrect && <span className="text-[11px] shrink-0">(Kunci)</span>}
                        {isStudentChoice && !isCorrect && <span className="text-[11px] shrink-0">(Pilihanmu)</span>}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 rounded-xl border border-[#b9d4ee] bg-[#f1f7fd] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-cobalt">Pembahasan Lengkap</p>
                    <QuestionAudioPlayer
                      compact
                      compactLabel="Dengarkan Pembahasan"
                      resetKey={`rev-${item.questionId}`}
                      buildText={() => buildReviewSpeechText(item, origIndex + 1)}
                    />
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink whitespace-pre-line">
                    <MathText text={item.pembahasan} />
                  </p>
                  <p className="mt-2.5 pt-2.5 border-t border-[#d4e4f4] text-xs text-ink-muted">
                    <strong>TP:</strong> {item.tujuanPembelajaran} · <strong>KKTP:</strong> {item.kktp}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // ===================== ACTIVE QUIZ STAGE =====================
  return (
    <div className="space-y-5">
      {/* Top Quiz Bar */}
      <div className="skeuo-paper rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setConfirmExitOpen(true)}
            className="skeuo-btn skeuo-btn-cream px-3 py-1.5 text-xs"
          >
            <ArrowLeft size={14} /> Keluar
          </button>
          <div className="text-xs sm:text-sm">
            <span className="font-display font-bold text-ink">{session.mode}</span>
            <span className="mx-2 text-ink-muted">·</span>
            <span className="text-ink-muted">{session.mapel}</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-xs font-semibold text-ink-muted tabular-nums">
            Terjawab: <span className="font-mono font-bold text-ink">{answeredCount}/{session.questions.length}</span>
          </div>
          <div
            className={`skeuo-recessed rounded-xl px-3.5 py-1.5 font-mono text-sm font-bold tabular-nums flex items-center gap-1.5 ${
              remaining < 60 ? 'text-terracotta' : 'text-ink'
            }`}
          >
            <Clock size={15} />
            {formatTimer(remaining)}
          </div>
        </div>
      </div>

      {submitError && (
        <div className="rounded-xl border border-[#d79488] bg-[#fcebe8] px-4 py-3 text-sm text-[#7e2216]">
          {submitError}
        </div>
      )}

      {/* Two-zone layout: Question Notebook + Number Navigator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="skeuo-paper rounded-3xl p-6 sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#e4dac5]">
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <span className="font-display text-base font-bold text-ink">
                Soal {currentIndex + 1} dari {session.questions.length}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.mapel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{currentQuestion.kodeTP}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.tingkat}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                setFlagged((prev) => ({ ...prev, [currentQuestion.id]: !prev[currentQuestion.id] }))
              }
              className={`skeuo-btn px-3 py-1.5 text-xs ${
                flagged[currentQuestion.id] ? 'skeuo-btn-amber' : 'skeuo-btn-cream'
              }`}
            >
              <Flag size={14} />
              <span>{flagged[currentQuestion.id] ? 'Ditandai Ragu' : 'Ragu-ragu'}</span>
            </button>
          </div>

          <div className="mt-4">
            <QuestionAudioPlayer
              resetKey={`${session.sessionId}-${currentQuestion.id}`}
              buildText={(includeOptions) =>
                buildQuestionSpeechText(currentQuestion, currentIndex + 1, includeOptions)
              }
            />
          </div>

          {currentQuestion.stimulasiTeks && (
            <div className="mt-5 rounded-2xl bg-[#f4eee2] border border-[#dad0bb] p-4 sm:p-5 text-sm sm:text-base leading-relaxed text-ink">
              <MathText text={currentQuestion.stimulasiTeks} />
            </div>
          )}

          {isSafeImageSrc(currentQuestion.gambarSoal) && (
            <div className="mt-5 overflow-hidden rounded-2xl border border-[#d6c8b0] bg-white p-3">
              <img
                src={currentQuestion.gambarSoal}
                alt={`Gambar soal nomor ${currentIndex + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-80 w-auto rounded-xl object-contain mx-auto"
              />
            </div>
          )}

          <h2 className="mt-5 text-base sm:text-lg font-bold leading-relaxed text-ink">
            <MathText text={currentQuestion.pertanyaan} />
          </h2>

          <div className="mt-5 space-y-3">
            {OPTION_KEYS.map((key) => {
              const selected = answers[currentQuestion.id] === key;
              const text = currentQuestion[`opsi${key}` as const];
              const optImg = currentQuestion[`gambarOpsi${key}` as const];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: key }))
                  }
                  className={`w-full rounded-2xl border p-4 text-left flex items-start gap-3.5 transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#e8f2fc] border-[#1d63b8] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_0_#1d63b8]'
                      : 'bg-[#fffdf8] border-[#d3c6af] shadow-[0_2px_0_#cec0a6] hover:bg-[#faf4e8]'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg font-mono text-sm font-bold flex items-center justify-center shrink-0 border ${
                      selected
                        ? 'bg-cobalt text-white border-cobalt-dark'
                        : 'bg-[#efe7d8] text-ink border-[#c9bba2]'
                    }`}
                  >
                    {key}
                  </span>
                  <div className="flex-1 space-y-2 pt-0.5">
                    <span className="text-sm sm:text-base font-medium text-ink leading-snug block">
                      <MathText text={text} />
                    </span>
                    {isSafeImageSrc(optImg) && (
                      <img
                        src={optImg}
                        alt={`Gambar pilihan ${key}`}
                        referrerPolicy="no-referrer"
                        className="max-h-36 w-auto rounded-xl border border-[#d6c8b0] bg-white p-1 object-contain"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Navigation Controls */}
          <div className="mt-7 pt-5 border-t border-[#e4dac5] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="skeuo-btn skeuo-btn-cream px-4 py-2.5 text-sm"
            >
              <ArrowLeft size={16} /> Sebelumnya
            </button>

            <span className="hidden sm:inline text-xs text-ink-muted">
              Tips: Tekan tombol A, B, C, D pada keyboard
            </span>

            {currentIndex < session.questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.min(session.questions.length - 1, i + 1))}
                className="skeuo-btn skeuo-btn-cobalt px-5 py-2.5 text-sm"
              >
                Selanjutnya <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(true)}
                className="skeuo-btn skeuo-btn-leaf px-5 py-2.5 text-sm"
              >
                <Send size={16} /> Selesai &amp; Nilai
              </button>
            )}
          </div>
        </section>

        {/* Right Number Grid Navigator */}
        <aside className="skeuo-paper rounded-3xl p-5 lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-ink">Navigasi Nomor</h3>
            <HelpCircle size={16} className="text-ink-muted" />
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 gap-2">
            {session.questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = Boolean(answers[q.id]);
              const isFlagged = Boolean(flagged[q.id]);
              let cls = 'bg-[#faf4e8] text-ink border-[#cfc1a8]';
              if (isFlagged) {
                cls = 'bg-[#fcecc8] text-[#5e3904] border-[#c88d25]';
              } else if (isAnswered) {
                cls = 'bg-[#dcf2e5] text-[#12492d] border-[#51a073]';
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-10 rounded-xl border font-mono text-sm font-bold tabular-nums transition-all cursor-pointer ${cls} ${
                    isCurrent ? 'ring-2 ring-cobalt ring-offset-2 ring-offset-[#faf5ea]' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 text-xs text-ink-muted pt-2 border-t border-[#e4dac5]">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#dcf2e5] border border-[#51a073] shrink-0" />
              <span>Sudah dijawab</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#fcecc8] border border-[#c88d25] shrink-0" />
              <span>Ditandai ragu-ragu</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded bg-[#faf4e8] border border-[#cfc1a8] shrink-0" />
              <span>Belum dijawab</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="skeuo-btn skeuo-btn-leaf w-full py-2.5 text-sm"
          >
            <Send size={15} />
            <span>Kumpulkan Jawaban</span>
          </button>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Kumpulkan Jawaban Sekarang?"
        message={
          answeredCount < session.questions.length
            ? `Kamu baru menjawab ${answeredCount} dari ${session.questions.length} soal. Soal yang belum dijawab akan dihitung salah. Yakin ingin mengumpulkan?`
            : `Semua ${session.questions.length} soal sudah kamu jawab. Nilai dan pembahasan lengkap akan langsung ditampilkan dan dicatat ke Google Sheets.`
        }
        confirmLabel="Ya, Kumpulkan"
        busy={submitting}
        onConfirm={handleConfirmSubmit}
        onCancel={() => setConfirmSubmitOpen(false)}
      />

      <ConfirmDialog
        open={confirmExitOpen}
        title="Keluar dari Latihan?"
        message="Progres jawaban pada sesi ini belum akan disimpan jika kamu keluar sebelum mengumpulkan."
        confirmLabel="Ya, Keluar"
        danger
        onConfirm={() => {
          stopSpeech();
          onExit();
        }}
        onCancel={() => setConfirmExitOpen(false)}
      />
    </div>
  );
}
