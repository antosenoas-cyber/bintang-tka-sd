import {
  Award,
  BookOpen,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  Download,
  Flame,
  Lock,
  Play,
  Trophy,
  AlertTriangle,
  Target,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { QuizMode, StudentDashboardPayload } from '../types.ts';
import {
  buildAchievements,
  buildDailyChartData,
  buildTpMastery,
  formatTanggalIndo,
} from '../lib/analytics.ts';
import { exportTranskripPdf } from '../lib/pdfExport.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface StudentDashboardProps {
  data: StudentDashboardPayload;
  onStartQuiz: (mode: QuizMode, count: number, kodeTP?: string) => void;
  onOpenLeaderboard: () => void;
  startingQuiz: boolean;
}

export function StudentDashboard({
  data,
  onStartQuiz,
  onOpenLeaderboard,
  startingQuiz,
}: StudentDashboardProps) {
  const { student, scores, leaderboard, objectives, settings, dailyCompletedToday } = data;
  const primaryScores = scores.filter((s) => !s.mode.includes('('));
  const myRank = leaderboard.find((e) => e.studentId === student.id);
  const avgScore =
    primaryScores.length > 0
      ? Math.round((primaryScores.reduce((acc, s) => acc + s.skor, 0) / primaryScores.length) * 10) / 10
      : 0;
  const chartData = buildDailyChartData(scores, 7);
  const achievements = buildAchievements(student, scores);
  const tpMastery = buildTpMastery(scores, objectives);
  const unlockedCount = achievements.filter((a) => a.tercapai).length;

  const avgKkm =
    objectives.length > 0
      ? Math.round(objectives.reduce((a, o) => a + o.kkm, 0) / objectives.length)
      : 75;

  return (
    <div className="space-y-6">
      {/* Welcome Banner + Quick Daily Action */}
      <section className="skeuo-paper rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="p-6 sm:p-8 lg:col-span-8 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <AvatarBadge avatar={student.avatar} fotoUrl={student.fotoUrl} nama={student.nama} size="lg" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-muted">
                Kelas {student.kelas} · {settings.namaSekolah}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink truncate">
                Halo, {student.nama}!
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {dailyCompletedToday
                  ? 'Latihan harianmu hari ini sudah selesai. Kamu bisa ulangi atau pilih materi lain.'
                  : 'Misi harianmu menunggu. Selesaikan 10 soal campuran untuk menambah +25 poin bonus.'}
              </p>
            </div>
          </div>

          {/* 4-column tactile KPI summary strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Total Poin</span>
              <p className="mt-1 font-mono text-2xl font-bold text-ink tabular-nums">{student.poin}</p>
            </div>
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Streak Harian</span>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-dark tabular-nums flex items-center gap-1.5">
                <Flame size={18} className="text-amber-gold" />
                {student.streak} hr
              </p>
            </div>
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Rata-rata Nilai</span>
              <p className="mt-1 font-mono text-2xl font-bold text-cobalt tabular-nums">
                {primaryScores.length > 0 ? avgScore : '—'}
              </p>
            </div>
            <div className="skeuo-recessed rounded-2xl p-3.5">
              <span className="text-xs font-semibold text-ink-muted">Peringkat</span>
              <p className="mt-1 font-mono text-2xl font-bold text-leaf tabular-nums">
                {myRank ? `#${myRank.rank}` : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Visual Subject Showcase + Primary CTA */}
        <div className="relative lg:col-span-4 min-h-[210px] bg-[#d9cbb2] flex flex-col justify-end overflow-hidden">
          <img
            src="/src/assets/images/tka_books_set_1797636561904.jpg"
            alt="Buku cetak Matematika dan Bahasa Indonesia untuk latihan TKA SD"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#241b12]/90 via-[#241b12]/48 to-transparent" />
          <div className="relative z-10 p-6 text-[#fff9ee]">
            <p className="text-xs font-semibold text-[#f1d198]">
              {dailyCompletedToday ? 'Latihan Harian Selesai' : 'Mode Latihan Harian'}
            </p>
            <p className="mt-1 font-display text-lg font-bold leading-snug">
              10 Soal Campuran Numerasi &amp; Literasi
            </p>
            <button
              type="button"
              disabled={startingQuiz}
              onClick={() => onStartQuiz('Harian', 10)}
              className="skeuo-btn skeuo-btn-leaf w-full py-2.5 px-4 text-sm mt-3.5"
            >
              <CalendarCheck size={17} />
              <span>{startingQuiz ? 'Menyiapkan Soal...' : 'Mulai Latihan Harian'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Quick Access Practice Buttons */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          disabled={startingQuiz}
          onClick={() => onStartQuiz('Matematika', 10)}
          className="skeuo-paper group rounded-2xl p-5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-[#3d88db] to-[#1d63b8] text-white flex items-center justify-center border border-[#144685] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_0_#144685]">
              <Calculator size={22} />
            </div>
            <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
              {data.questionCountsBySubject['Matematika'] || 0} soal
            </span>
          </div>
          <h2 className="mt-3.5 font-display text-lg font-bold text-ink">Try Out Matematika</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Latihan bilangan, pecahan, KPK/FPB, skala, geometri, dan analisis data.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-cobalt">
            <Play size={14} /> Kerjakan 10 Soal
          </span>
        </button>

        <button
          type="button"
          disabled={startingQuiz}
          onClick={() => onStartQuiz('Bahasa Indonesia', 10)}
          className="skeuo-paper group rounded-2xl p-5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-[#d9614d] to-[#b84432] text-white flex items-center justify-center border border-[#882d1f] shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_0_#882d1f]">
              <BookOpen size={22} />
            </div>
            <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
              {data.questionCountsBySubject['Bahasa Indonesia'] || 0} soal
            </span>
          </div>
          <h2 className="mt-3.5 font-display text-lg font-bold text-ink">Try Out Bahasa Indonesia</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Latihan ide pokok, kosakata baku, ejaan, amanat cerita, serta fakta dan opini.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-terracotta">
            <Play size={14} /> Kerjakan 10 Soal
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="skeuo-paper group rounded-2xl p-5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-[#f0b443] to-[#c67c14] text-[#2b1802] flex items-center justify-center border border-[#8f5609] shadow-[inset_0_1px_0_rgba(255,244,210,0.6),0_2px_0_#8f5609]">
              <Trophy size={22} />
            </div>
            <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums">
              {leaderboard.length} siswa
            </span>
          </div>
          <h2 className="mt-3.5 font-display text-lg font-bold text-ink">Papan Peringkat Kelas</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Lihat posisi belajarmu, poin teman sekelas, dan kejar posisi podium terbaik.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-amber-dark">
            <Trophy size={14} /> Lihat Peringkat
          </span>
        </button>
      </section>

      {/* Main Split: Daily Chart + Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Daily Score Chart */}
        <section className="skeuo-paper rounded-3xl p-6 lg:col-span-7 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Grafik Nilai Latihan Harian</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Perkembangan rata-rata skormu selama 7 hari terakhir (target KKM {avgKkm})
              </p>
            </div>
            <button
              type="button"
              onClick={() => exportTranskripPdf(settings, student, scores, objectives, myRank)}
              className="skeuo-btn skeuo-btn-cream px-3.5 py-2 text-xs"
            >
              <Download size={15} />
              <span>Unduh Transkrip PDF</span>
            </button>
          </div>

          <div className="skeuo-recessed rounded-2xl p-4 flex-1 min-h-[260px]">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbbca2" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#5d5245', fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: '#bcae94' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: '#5d5245', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(29, 99, 184, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#fffdf8',
                    border: '1px solid #c6b89e',
                    borderRadius: '12px',
                    boxShadow: '0 4px 12px rgba(43,36,29,0.14)',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [`${value}`, 'Rata-rata Nilai']}
                />
                <ReferenceLine
                  y={avgKkm}
                  stroke="#217a4f"
                  strokeDasharray="4 4"
                  label={{ value: `KKM ${avgKkm}`, position: 'insideTopRight', fill: '#165536', fontSize: 11, fontWeight: 700 }}
                />
                <Bar dataKey="rataSkor" fill="#1d63b8" radius={[8, 8, 2, 2]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {primaryScores.length === 0 && (
            <p className="mt-3 text-xs text-ink-muted">
              Belum ada nilai yang terekam. Yuk mulai latihan pertamamu supaya grafik nilai harianmu langsung terisi!
            </p>
          )}
        </section>

        {/* Achievements List */}
        <section className="skeuo-paper rounded-3xl p-6 lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Daftar Pencapaian</h2>
              <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                {unlockedCount} dari {achievements.length} lencana telah diraih
              </p>
            </div>
            <div className="skeuo-brass-plate rounded-xl px-2.5 py-1 text-xs font-bold tabular-nums">
              {unlockedCount}/{achievements.length}
            </div>
          </div>

          <div className="space-y-2.5 flex-1">
            {achievements.map((ach) => {
              const pct = Math.min(100, Math.round((ach.progres / ach.target) * 100));
              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl p-3 border transition-colors ${
                    ach.tercapai
                      ? 'bg-[#f4fbf6] border-[#a5d2b9]'
                      : 'bg-[#f7f1e5] border-[#dfd3be]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        ach.tercapai
                          ? 'bg-gradient-to-b from-[#f4c65d] to-[#c67c14] text-[#331e02] border-[#925909]'
                          : 'bg-[#e3d9c7] text-[#847868] border-[#c7baa2]'
                      }`}
                    >
                      {ach.tercapai ? <Award size={18} /> : <Lock size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-ink truncate">{ach.judul}</p>
                        <span className="font-mono text-xs font-semibold text-ink-muted tabular-nums shrink-0">
                          {ach.progres}/{ach.target}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">{ach.deskripsi}</p>
                      <div className="skeuo-meter-track h-2 mt-2">
                        <div
                          className={`h-full rounded-full ${
                            ach.tercapai ? 'skeuo-meter-fill-leaf' : 'skeuo-meter-fill-amber'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* TP & KKTP Mastery + Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="skeuo-paper rounded-3xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Ketercapaian TP &amp; KKTP</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Pilih salah satu Tujuan Pembelajaran untuk latihan fokus sesuai kebutuhanmu
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#d9ccb4] text-ink-muted">
                  <th className="py-2.5 pr-3 font-bold">Kode</th>
                  <th className="py-2.5 pr-3 font-bold">Tujuan Pembelajaran</th>
                  <th className="py-2.5 pr-3 font-bold text-center">Nilai</th>
                  <th className="py-2.5 pr-3 font-bold">Status</th>
                  <th className="py-2.5 font-bold text-right">Latih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece2cf]">
                {tpMastery.map((tp) => (
                  <tr key={tp.kodeTP} className="align-top">
                    <td className="py-3 pr-3 font-mono font-bold text-ink whitespace-nowrap">
                      {tp.kodeTP}
                      <div className="font-sans font-normal text-[11px] text-ink-muted">{tp.mapel}</div>
                    </td>
                    <td className="py-3 pr-3 text-ink">
                      <p className="font-medium leading-snug">{tp.tujuanPembelajaran}</p>
                      <p className="mt-1 text-[11px] text-ink-muted">KKTP: {tp.kktp}</p>
                    </td>
                    <td className="py-3 pr-3 text-center font-mono font-bold text-ink tabular-nums whitespace-nowrap">
                      {tp.rataSkor !== null ? tp.rataSkor.toFixed(1) : '—'}
                      <div className="font-sans font-normal text-[11px] text-ink-muted">KKM {tp.kkm}</div>
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      {tp.status === 'Tercapai' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-leaf">
                          <CheckCircle2 size={14} /> Tercapai
                        </span>
                      )}
                      {tp.status === 'Perlu Bimbingan' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-terracotta">
                          <AlertTriangle size={14} /> Perlu Bimbingan
                        </span>
                      )}
                      {tp.status === 'Belum Dinilai' && (
                        <span className="inline-flex items-center gap-1 text-ink-muted">
                          <Target size={14} /> Belum Dinilai
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        disabled={startingQuiz}
                        onClick={() => onStartQuiz('Simulasi TKA', 5, tp.kodeTP)}
                        className="skeuo-btn skeuo-btn-cream px-2.5 py-1 text-[11px]"
                      >
                        Latih
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="skeuo-paper rounded-3xl p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-ink">Riwayat Latihan Terbaru</h2>
          <p className="text-xs text-ink-muted mt-0.5 mb-4">
            Nilai otomatis tercatat ke database kelas guru di Google Sheets
          </p>

          {primaryScores.length === 0 ? (
            <div className="skeuo-recessed rounded-2xl p-6 text-center text-sm text-ink-muted">
              Belum ada riwayat latihan. Klik <strong>Mulai Latihan Harian</strong> untuk mendapatkan skor pertamamu!
            </div>
          ) : (
            <div className="divide-y divide-[#e8decb]">
              {primaryScores.slice(0, 8).map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink truncate">
                      {s.mode} · {s.mapel}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {formatTanggalIndo(s.tanggal)} · {s.benar}/{s.totalSoal} benar
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono text-lg font-bold tabular-nums ${
                        s.skor >= avgKkm ? 'text-leaf' : 'text-terracotta'
                      }`}
                    >
                      {s.skor}
                    </span>
                    <div className="text-[11px] text-ink-muted">
                      {s.skor >= avgKkm ? 'Tuntas' : 'Latihan Lagi'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
