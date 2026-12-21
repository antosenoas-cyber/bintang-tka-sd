import { Flame, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../types.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

export function LeaderboardView({
  leaderboard,
  currentStudentId,
  title = 'Papan Peringkat Kelas',
}: {
  leaderboard: LeaderboardEntry[];
  currentStudentId?: string;
  title?: string;
}) {
  const top3 = leaderboard.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Podium Header */}
      <section className="skeuo-paper rounded-3xl overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="p-6 sm:p-8 md:col-span-8 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Motivasi &amp; Apresiasi Belajar</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink mt-1">{title}</h1>
              <p className="text-sm text-ink-muted mt-1 max-w-xl">
                Peringkat dihitung berdasarkan total poin belajar (jawaban benar + bonus latihan harian + bonus nilai
                sempurna 100) serta rata-rata nilai.
              </p>
            </div>

            {top3.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                {[1, 0, 2].map((idx) => {
                  const entry = top3[idx];
                  if (!entry) return <div key={idx} className="hidden sm:block" />;
                  const isFirst = idx === 0;
                  const plateClass =
                    idx === 0
                      ? 'bg-gradient-to-b from-[#f8de96] to-[#d9a23b] border-[#966511] text-[#352002]'
                      : idx === 1
                        ? 'bg-gradient-to-b from-[#edf0f3] to-[#c4ccd4] border-[#78838e] text-[#22282e]'
                        : 'bg-gradient-to-b from-[#edd0b6] to-[#c28c61] border-[#7f512e] text-[#331d0d]';
                  return (
                    <div
                      key={entry.studentId}
                      className={`rounded-2xl border p-4 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_3px_0_rgba(43,36,29,0.2)] ${plateClass} ${
                        isFirst ? 'sm:py-6 order-first sm:order-none' : ''
                      }`}
                    >
                      <div className="flex justify-center mb-2">
                        <AvatarBadge
                          avatar={entry.avatar}
                          fotoUrl={entry.fotoUrl}
                          nama={entry.nama}
                          size={isFirst ? 'lg' : 'md'}
                        />
                      </div>
                      <p className="font-mono text-xs font-bold">Peringkat #{entry.rank}</p>
                      <p className="font-display text-base font-bold truncate mt-0.5">{entry.nama}</p>
                      <p className="font-mono text-lg font-bold tabular-nums mt-1">{entry.poin} poin</p>
                      <p className="text-[11px] font-medium opacity-85 tabular-nums">
                        Rata-rata {entry.rataRata.toFixed(1)} · Streak {entry.streak} hr
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="skeuo-recessed rounded-2xl p-6 text-sm text-ink-muted">
                Belum ada siswa terdaftar di kelas ini. Setelah guru menambahkan akun siswa dan latihan dimulai,
                podium juara akan tampil otomatis di sini.
              </div>
            )}
          </div>

          <div className="md:col-span-4 relative min-h-[200px] bg-[#e6dac6] flex items-center justify-center overflow-hidden">
            <img
              src="/src/assets/images/award_trophy_crest_1797636560878.jpg"
              alt="Piala emas dan medali bintang penghargaan belajar"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Full Table */}
      <section className="skeuo-paper rounded-3xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
            <Trophy size={20} className="text-amber-gold" /> Daftar Peringkat Lengkap
          </h2>
          <span className="text-xs text-ink-muted tabular-nums">{leaderboard.length} siswa</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#d9ccb4] text-xs text-ink-muted">
                <th className="py-2.5 pr-3 font-bold text-center w-14">Rank</th>
                <th className="py-2.5 pr-3 font-bold">Nama Siswa</th>
                <th className="py-2.5 pr-3 font-bold text-center">Kelas</th>
                <th className="py-2.5 pr-3 font-bold text-center">Matematika</th>
                <th className="py-2.5 pr-3 font-bold text-center">B. Indonesia</th>
                <th className="py-2.5 pr-3 font-bold text-center">Rata-rata</th>
                <th className="py-2.5 pr-3 font-bold text-center">Streak</th>
                <th className="py-2.5 font-bold text-right">Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece2cf]">
              {leaderboard.map((entry) => {
                const isMe = entry.studentId === currentStudentId;
                return (
                  <tr key={entry.studentId} className={isMe ? 'bg-[#eef5fc]' : ''}>
                    <td className="py-3 pr-3 text-center font-mono font-bold text-ink tabular-nums">
                      #{entry.rank}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <AvatarBadge avatar={entry.avatar} fotoUrl={entry.fotoUrl} nama={entry.nama} size="sm" />
                        <span className="font-bold text-ink">
                          {entry.nama}
                          {isMe && <span className="ml-2 text-xs font-semibold text-cobalt">(Kamu)</span>}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-center text-ink-muted">{entry.kelas}</td>
                    <td className="py-3 pr-3 text-center font-mono tabular-nums text-ink">
                      {entry.nilaiMatematika !== null ? entry.nilaiMatematika.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono tabular-nums text-ink">
                      {entry.nilaiBahasa !== null ? entry.nilaiBahasa.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono font-bold tabular-nums text-cobalt">
                      {entry.jumlahLatihan > 0 ? entry.rataRata.toFixed(1) : '—'}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono tabular-nums text-amber-dark">
                      <span className="inline-flex items-center gap-1">
                        <Flame size={14} className="text-amber-gold" /> {entry.streak} hr
                      </span>
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-ink tabular-nums">
                      {entry.poin}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
