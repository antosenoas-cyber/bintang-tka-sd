export type UserRole = 'student' | 'guru' | 'admin';

export type StaffRole = 'admin' | 'guru';

export interface AppUserPublic {
  id: string;
  username: string;
  role: StaffRole;
  nama: string;
  nip: string;
  jabatan: string;
  mapel: string;
  fotoUrl?: string;
  aktif: boolean;
  dibuatPada: string;
}

export type QuizMode = 'Harian' | 'Matematika' | 'Bahasa Indonesia' | 'Simulasi TKA';

export type DifficultyLevel = 'Mudah' | 'Sedang' | 'Sulit';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface StudentPublic {
  id: string;
  username: string;
  nama: string;
  nisn: string;
  kelas: string;
  avatar: string;
  fotoUrl?: string;
  tempatTanggalLahir?: string;
  jenisKelamin?: string;
  namaOrangTua?: string;
  alamat?: string;
  poin: number;
  streak: number;
  terakhirLatihan: string;
  aktif: boolean;
}

export interface ScoreRecord {
  id: string;
  studentId: string;
  namaSiswa: string;
  kelas: string;
  mode: string;
  mapel: string;
  tpKode: string;
  skor: number;
  benar: number;
  salah: number;
  totalSoal: number;
  durasiDetik: number;
  tanggal: string;
  waktu: string;
}

export interface ObjectiveTP {
  id: string;
  mapel: string;
  kodeTP: string;
  elemen: string;
  tujuanPembelajaran: string;
  kktp: string;
  kkm: number;
}

export interface Question {
  id: string;
  mapel: string;
  kodeTP: string;
  tingkat: DifficultyLevel;
  pertanyaan: string;
  opsiA: string;
  opsiB: string;
  opsiC: string;
  opsiD: string;
  jawabanBenar: OptionKey;
  pembahasan: string;
  stimulasiTeks: string;
  gambarSoal?: string;
  gambarOpsiA?: string;
  gambarOpsiB?: string;
  gambarOpsiC?: string;
  gambarOpsiD?: string;
}

export type PublicQuestion = Omit<Question, 'jawabanBenar' | 'pembahasan'>;

export interface SchoolSettings {
  namaSekolah: string;
  npsn: string;
  logoUrl?: string;
  alamatSekolah?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
  kodePos?: string;
  teleponSekolah?: string;
  emailSekolah?: string;
  kelasDefault: string;
  namaGuru: string;
  nipGuru: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  tahunAjaran: string;
  semester: string;
  kotaCetak: string;
}

export interface SheetStatus {
  connected: boolean;
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  connectedByEmail: string | null;
  lastSyncedAt: string | null;
  pendingSyncCount: number;
  counts: {
    users: number;
    siswa: number;
    nilai: number;
    tp: number;
    soal: number;
  };
}

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  nama: string;
  kelas: string;
  avatar: string;
  fotoUrl?: string;
  poin: number;
  streak: number;
  rataRata: number;
  jumlahLatihan: number;
  nilaiMatematika: number | null;
  nilaiBahasa: number | null;
}

export interface QuizReviewItem {
  questionId: string;
  mapel: string;
  kodeTP: string;
  tujuanPembelajaran: string;
  kktp: string;
  pertanyaan: string;
  stimulasiTeks: string;
  gambarSoal?: string;
  gambarOpsiA?: string;
  gambarOpsiB?: string;
  gambarOpsiC?: string;
  gambarOpsiD?: string;
  opsiA: string;
  opsiB: string;
  opsiC: string;
  opsiD: string;
  jawabanSiswa: OptionKey | null;
  jawabanBenar: OptionKey;
  benar: boolean;
  pembahasan: string;
}

export interface QuizSubmitResult {
  scoreRecord: ScoreRecord;
  poinDidapat: number;
  streakBaru: number;
  poinTotalBaru: number;
  syncedToSheet: boolean;
  syncMessage: string;
  review: QuizReviewItem[];
}

export interface AchievementItem {
  id: string;
  judul: string;
  deskripsi: string;
  tercapai: boolean;
  progres: number;
  target: number;
  kategori: 'mulai' | 'konsistensi' | 'nilai' | 'mapel';
}

export interface TpMasteryItem {
  kodeTP: string;
  mapel: string;
  elemen: string;
  tujuanPembelajaran: string;
  kktp: string;
  kkm: number;
  rataSkor: number | null;
  jumlahLatihan: number;
  status: 'Tercapai' | 'Perlu Bimbingan' | 'Belum Dinilai';
}

export interface StudentDashboardPayload {
  student: StudentPublic;
  scores: ScoreRecord[];
  leaderboard: LeaderboardEntry[];
  objectives: ObjectiveTP[];
  settings: SchoolSettings;
  dailyCompletedToday: boolean;
  sheetConnected: boolean;
  totalQuestionsAvailable: number;
  questionCountsBySubject: Record<string, number>;
}
