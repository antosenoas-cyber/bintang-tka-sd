import type {
  AchievementItem,
  ObjectiveTP,
  ScoreRecord,
  StudentPublic,
  TpMasteryItem,
} from '../types.ts';

export interface DailyChartPoint {
  tanggal: string;
  label: string;
  rataSkor: number;
  jumlahLatihan: number;
}

export function buildDailyChartData(scores: ScoreRecord[], days = 7): DailyChartPoint[] {
  const result: DailyChartPoint[] = [];
  const today = new Date();
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  // Use primary attempts (avoid double-counting mixed sub-rows in daily trend)
  const primaryScores = scores.filter((s) => !s.mode.includes('('));

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateKey = `${y}-${m}-${day}`;
    const dayItems = primaryScores.filter((s) => s.tanggal === dateKey);
    const avg =
      dayItems.length > 0
        ? Math.round((dayItems.reduce((acc, s) => acc + s.skor, 0) / dayItems.length) * 10) / 10
        : 0;
    result.push({
      tanggal: dateKey,
      label: `${d.getDate()} ${bulan[d.getMonth()]}`,
      rataSkor: avg,
      jumlahLatihan: dayItems.length,
    });
  }
  return result;
}

export function buildAchievements(student: StudentPublic, scores: ScoreRecord[]): AchievementItem[] {
  const primary = scores.filter((s) => !s.mode.includes('('));
  const totalSelesai = primary.length;
  const maxSkor = primary.reduce((max, s) => Math.max(max, s.skor), 0);
  const mtkHigh = scores.filter((s) => s.mapel === 'Matematika' && s.skor >= 80).length;
  const binHigh = scores.filter((s) => s.mapel === 'Bahasa Indonesia' && s.skor >= 80).length;

  return [
    {
      id: 'ach-first',
      judul: 'Langkah Pertama',
      deskripsi: 'Menyelesaikan 1 sesi latihan TKA pertamamu.',
      tercapai: totalSelesai >= 1,
      progres: Math.min(totalSelesai, 1),
      target: 1,
      kategori: 'mulai',
    },
    {
      id: 'ach-streak-3',
      judul: 'Pejuang Harian',
      deskripsi: 'Belajar rutin selama 3 hari berturut-turut.',
      tercapai: student.streak >= 3,
      progres: Math.min(student.streak, 3),
      target: 3,
      kategori: 'konsistensi',
    },
    {
      id: 'ach-perfect',
      judul: 'Bintang Sempurna',
      deskripsi: 'Meraih nilai 100 dalam satu kali latihan.',
      tercapai: maxSkor >= 100,
      progres: maxSkor >= 100 ? 1 : 0,
      target: 1,
      kategori: 'nilai',
    },
    {
      id: 'ach-mtk',
      judul: 'Jago Numerasi',
      deskripsi: 'Meraih nilai ≥ 80 pada Matematika sebanyak 2 kali.',
      tercapai: mtkHigh >= 2,
      progres: Math.min(mtkHigh, 2),
      target: 2,
      kategori: 'mapel',
    },
    {
      id: 'ach-bin',
      judul: 'Sahabat Literasi',
      deskripsi: 'Meraih nilai ≥ 80 pada Bahasa Indonesia sebanyak 2 kali.',
      tercapai: binHigh >= 2,
      progres: Math.min(binHigh, 2),
      target: 2,
      kategori: 'mapel',
    },
    {
      id: 'ach-points',
      judul: 'Kolektor 300 Poin',
      deskripsi: 'Mengumpulkan minimal 300 poin belajar.',
      tercapai: student.poin >= 300,
      progres: Math.min(student.poin, 300),
      target: 300,
      kategori: 'konsistensi',
    },
  ];
}

export function buildTpMastery(scores: ScoreRecord[], objectives: ObjectiveTP[]): TpMasteryItem[] {
  return objectives.map((tp) => {
    const matched = scores.filter((s) =>
      s.tpKode
        .split(',')
        .map((x) => x.trim().toUpperCase())
        .includes(tp.kodeTP.toUpperCase())
    );
    const rataSkor =
      matched.length > 0
        ? Math.round((matched.reduce((acc, s) => acc + s.skor, 0) / matched.length) * 10) / 10
        : null;

    let status: TpMasteryItem['status'] = 'Belum Dinilai';
    if (rataSkor !== null) {
      status = rataSkor >= tp.kkm ? 'Tercapai' : 'Perlu Bimbingan';
    }
    return {
      kodeTP: tp.kodeTP,
      mapel: tp.mapel,
      elemen: tp.elemen,
      tujuanPembelajaran: tp.tujuanPembelajaran,
      kktp: tp.kktp,
      kkm: tp.kkm,
      rataSkor,
      jumlahLatihan: matched.length,
      status,
    };
  });
}

export function formatTanggalIndo(dateStr?: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const bulan = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const y = parts[0];
  const mIdx = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (Number.isNaN(mIdx) || mIdx < 0 || mIdx > 11) return dateStr;
  return `${d} ${bulan[mIdx]} ${y}`;
}
