import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  DEFAULT_SCHOOL_SETTINGS,
  SEED_OBJECTIVES,
  SEED_QUESTIONS,
} from './src/data/seedCurriculum.ts';
import type {
  AppUserPublic,
  LeaderboardEntry,
  ObjectiveTP,
  OptionKey,
  PublicQuestion,
  Question,
  QuizMode,
  QuizReviewItem,
  SchoolSettings,
  ScoreRecord,
  SheetStatus,
  StaffRole,
  StudentPublic,
  UserRole,
} from './src/types.ts';
import {
  createDatabaseSpreadsheet,
  extractSpreadsheetId,
  loadDatabaseFromSheet,
  syncObjectivesTab,
  syncQuestionsTab,
  syncScoresTab,
  syncSettingsTab,
  syncStudentsTab,
  syncUsersTab,
  writeAllDataToSheet,
  type ClassroomData,
  type StoredStudent,
  type StoredUser,
} from './server/sheetsClient.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PORT = Number(process.env.PORT || 3000);

// =====================
// Password & Token Utils
// =====================
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

interface SessionPayload {
  role: UserRole;
  userId: string;
  username: string;
  exp: number;
}

function signSessionToken(role: UserRole, userId: string, username: string): string {
  const payload: SessionPayload = {
    role,
    userId,
    username,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.role || !payload.userId || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// Verify Google OAuth access token via Google tokeninfo endpoint with short in-memory cache
const tokenCache = new Map<string, { email: string; exp: number }>();

type TokenVerifyResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'invalid' | 'missing_scope' | 'expired' | 'network'; message: string };

async function verifyGoogleAccessToken(accessToken: string): Promise<TokenVerifyResult> {
  if (!accessToken || accessToken.length < 20) {
    return { ok: false, reason: 'invalid', message: 'Token Google tidak ditemukan. Silakan klik Sign in with Google.' };
  }
  const cacheKey = crypto.createHash('sha256').update(accessToken).digest('hex');
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.exp > Date.now()) {
    return { ok: true, email: cached.email };
  }
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return {
        ok: false,
        reason: 'expired',
        message: 'Sesi Google Sheets sudah berakhir atau tidak valid. Silakan klik Sign in with Google ulang.',
      };
    }
    const info = (await res.json()) as { email?: string; sub?: string; expires_in?: string; scope?: string };
    const expiresIn = Number(info.expires_in || 0);
    if (expiresIn <= 0) {
      return {
        ok: false,
        reason: 'expired',
        message: 'Sesi Google Sheets telah kedaluwarsa. Silakan klik Sign in with Google ulang.',
      };
    }
    if (!String(info.scope || '').includes('spreadsheets')) {
      return {
        ok: false,
        reason: 'missing_scope',
        message: 'Izin akses Google Sheets belum diberikan. Klik Hubungkan Ulang Google lalu centang izin Google Sheets.',
      };
    }
    const verifiedLabel = info.email || (info.sub ? `Akun Google (${info.sub.slice(-6)})` : 'Akun Google Terhubung');
    tokenCache.set(cacheKey, {
      email: verifiedLabel,
      exp: Date.now() + Math.min(60, expiresIn) * 1000,
    });
    return { ok: true, email: verifiedLabel };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Server gagal memverifikasi akses Google. Coba lagi beberapa saat.',
    };
  }
}

// =====================
// Active Classroom State (Synced with Google Sheets)
// =====================
const state: {
  connected: boolean;
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  connectedByEmail: string | null;
  cachedTeacherToken: string | null; // strictly in-memory
  lastSyncedAt: string | null;
  pendingSyncCount: number;
  data: ClassroomData;
} = {
  connected: false,
  spreadsheetId: null,
  spreadsheetTitle: null,
  spreadsheetUrl: null,
  connectedByEmail: null,
  cachedTeacherToken: null,
  lastSyncedAt: null,
  pendingSyncCount: 0,
  data: {
    users: [],
    students: [],
    scores: [],
    objectives: SEED_OBJECTIVES.map((o) => ({ ...o })),
    questions: SEED_QUESTIONS.map((q) => ({ ...q })),
    settings: { ...DEFAULT_SCHOOL_SETTINGS },
  },
};

// Local server-only persistence backup (stores only scrypt-hashed passwords & school data; NEVER tokens or plaintext passwords)
const LOCAL_DB_DIR = path.resolve(__dirname, '.data');
const LOCAL_DB_FILE = path.join(LOCAL_DB_DIR, 'simultka-db.json');

function loadLocalDb(): void {
  try {
    if (!fs.existsSync(LOCAL_DB_FILE)) return;
    const raw = fs.readFileSync(LOCAL_DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ClassroomData>;
    if (!parsed || typeof parsed !== 'object') return;
    if (Array.isArray(parsed.users)) state.data.users = parsed.users;
    if (Array.isArray(parsed.students)) state.data.students = parsed.students;
    if (Array.isArray(parsed.scores)) state.data.scores = parsed.scores;
    if (Array.isArray(parsed.objectives) && parsed.objectives.length > 0) {
      state.data.objectives = parsed.objectives;
    }
    if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
      state.data.questions = parsed.questions;
    }
    if (parsed.settings && typeof parsed.settings === 'object') {
      state.data.settings = { ...DEFAULT_SCHOOL_SETTINGS, ...parsed.settings };
    }
  } catch (err) {
    console.warn('Could not load local DB backup:', err instanceof Error ? err.message : err);
  }
}

function persistLocalDb(): void {
  try {
    fs.mkdirSync(LOCAL_DB_DIR, { recursive: true, mode: 0o700 });
    const tmpFile = `${LOCAL_DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state.data), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, LOCAL_DB_FILE);
  } catch (err) {
    console.warn('Could not persist local DB backup:', err instanceof Error ? err.message : err);
  }
}

loadLocalDb();

const activeQuizzes = new Map<
  string,
  { studentId: string; mode: string; mapel: string; questionIds: string[]; createdAt: number }
>();

function toPublicUser(u: StoredUser): AppUserPublic {
  const { passwordHash: _ignored, ...pub } = u;
  return pub;
}

function toPublicStudent(s: StoredStudent): StudentPublic {
  const { passwordHash: _ignored, ...pub } = s;
  return pub;
}

function toPublicQuestion(q: Question): PublicQuestion {
  const { jawabanBenar: _ans, pembahasan: _exp, ...pub } = q;
  return pub;
}

function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function nowTimeStr(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function safeStr(val: unknown, maxLen = 400): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function sanitizeImageValue(val: unknown): string {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (s.startsWith('https://') && s.length <= 2000) return s;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 48000) {
    return s;
  }
  return '';
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSheetStatus(): SheetStatus {
  return {
    connected: state.connected,
    spreadsheetId: state.spreadsheetId,
    spreadsheetTitle: state.spreadsheetTitle,
    spreadsheetUrl: state.spreadsheetUrl,
    connectedByEmail: state.connectedByEmail,
    lastSyncedAt: state.lastSyncedAt,
    pendingSyncCount: state.pendingSyncCount,
    counts: {
      users: state.data.users.length,
      siswa: state.data.students.length,
      nilai: state.data.scores.length,
      tp: state.data.objectives.length,
      soal: state.data.questions.length,
    },
  };
}

function buildLeaderboard(): LeaderboardEntry[] {
  const entries: LeaderboardEntry[] = state.data.students
    .filter((s) => s.aktif)
    .map((s) => {
      const studentScores = state.data.scores.filter((r) => r.studentId === s.id);
      const rataRata =
        studentScores.length > 0
          ? Math.round((studentScores.reduce((acc, r) => acc + r.skor, 0) / studentScores.length) * 10) / 10
          : 0;
      const mtkScores = studentScores.filter((r) => r.mapel === 'Matematika');
      const binScores = studentScores.filter((r) => r.mapel === 'Bahasa Indonesia');
      return {
        rank: 0,
        studentId: s.id,
        nama: s.nama,
        kelas: s.kelas,
        avatar: s.avatar,
        fotoUrl: s.fotoUrl || '',
        poin: s.poin,
        streak: s.streak,
        rataRata,
        jumlahLatihan: studentScores.length,
        nilaiMatematika:
          mtkScores.length > 0
            ? Math.round((mtkScores.reduce((a, r) => a + r.skor, 0) / mtkScores.length) * 10) / 10
            : null,
        nilaiBahasa:
          binScores.length > 0
            ? Math.round((binScores.reduce((a, r) => a + r.skor, 0) / binScores.length) * 10) / 10
            : null,
      };
    });

  entries.sort((a, b) => b.poin - a.poin || b.rataRata - a.rataRata || a.nama.localeCompare(b.nama));
  return entries.map((e, i) => ({ ...e, rank: i + 1 }));
}

function buildStaffPayload() {
  return {
    sheetStatus: getSheetStatus(),
    users: state.data.users.map(toPublicUser),
    students: state.data.students.map(toPublicStudent),
    scores: [...state.data.scores].sort((a, b) => `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`)),
    objectives: state.data.objectives,
    questions: state.data.questions,
    settings: state.data.settings,
    leaderboard: buildLeaderboard(),
  };
}

async function trySyncTab(fn: (token: string, spreadsheetId: string) => Promise<void>): Promise<boolean> {
  if (!state.connected || !state.spreadsheetId || !state.cachedTeacherToken) {
    if (state.connected) state.pendingSyncCount += 1;
    return false;
  }
  try {
    await fn(state.cachedTeacherToken, state.spreadsheetId);
    state.lastSyncedAt = new Date().toISOString();
    return true;
  } catch {
    state.pendingSyncCount += 1;
    return false;
  }
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

interface AuthedStaffRequest extends Request {
  staffUser?: StoredUser;
}

interface AuthedStudentRequest extends Request {
  student?: StoredStudent;
}

function requireStaff(req: AuthedStaffRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Silakan masuk menggunakan username dan password.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || (payload.role !== 'admin' && payload.role !== 'guru')) {
    res.status(401).json({ error: 'Sesi admin/guru tidak valid atau telah berakhir.' });
    return;
  }
  const user = state.data.users.find((u) => u.id === payload.userId && u.aktif);
  if (!user) {
    res.status(401).json({ error: 'Akun tidak ditemukan atau telah dinonaktifkan.' });
    return;
  }
  req.staffUser = user;
  next();
}

function requireAdmin(req: AuthedStaffRequest, res: Response, next: NextFunction) {
  requireStaff(req, res, () => {
    if (req.staffUser?.role !== 'admin') {
      res.status(403).json({ error: 'Fitur ini hanya dapat diakses oleh Admin.' });
      return;
    }
    next();
  });
}

function requireStudent(req: AuthedStudentRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Silakan masuk menggunakan username dan password siswa.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'student') {
    res.status(401).json({ error: 'Sesi siswa telah berakhir. Silakan masuk kembali.' });
    return;
  }
  const student = state.data.students.find((s) => s.id === payload.userId && s.aktif);
  if (!student) {
    res.status(401).json({ error: 'Akun siswa tidak ditemukan atau dinonaktifkan.' });
    return;
  }
  req.student = student;
  next();
}

async function verifyGoogleHeader(req: Request, res: Response): Promise<{ email: string; token: string } | null> {
  const headerToken = String(req.headers['x-google-token'] || '').trim();
  const bodyToken =
    req.body && typeof req.body === 'object'
      ? String((req.body as Record<string, unknown>).googleAccessToken || '').trim()
      : '';
  const gToken = headerToken || bodyToken;
  if (!gToken) {
    res.status(401).json({ error: 'Hubungkan akun Google Sheets terlebih dahulu.' });
    return null;
  }
  const verified = await verifyGoogleAccessToken(gToken);
  if (!verified.ok) {
    res.status(verified.reason === 'network' ? 502 : 401).json({ error: verified.message });
    return null;
  }
  return { email: verified.email, token: gToken };
}

function isUsernameTaken(username: string, excludeId?: string): boolean {
  const inUsers = state.data.users.some((u) => u.username === username && u.id !== excludeId);
  const inStudents = state.data.students.some((s) => s.username === username && s.id !== excludeId);
  return inUsers || inStudents;
}

// Express App
const app = express();
app.use(express.json({ limit: '4mb' }));

// Public lightweight status endpoint (zero PII)
app.get('/api/status', (_req, res) => {
  res.json({
    needsBootstrap: state.data.users.length === 0,
    sheetConnected: state.connected,
    spreadsheetTitle: state.spreadsheetTitle,
    namaSekolah: state.data.settings?.namaSekolah || 'SD Negeri Harapan Nusantara',
logoUrl: sanitizeImageValue(state.data.settings?.logoUrl || ''),
    userCount: state.data.users.length,
    studentCount: state.data.students.length,
    questionCount: state.data.questions.length,
  });
});

// ========================
// UNIFIED USERNAME / PASSWORD AUTH (NO EMAIL)
// ========================
app.post('/api/auth/bootstrap-admin', (req, res) => {
  try {
    if (state.data.users.length > 0) {
      res.status(409).json({
        error: 'Akun admin pertama sudah dibuat. Silakan masuk menggunakan username dan password.',
      });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawUsername = safeStr((body as Record<string, unknown>).username, 50).toLowerCase();
    const username = rawUsername.replace(/[^a-z0-9._-]/g, '');
    const password = String((body as Record<string, unknown>).password ?? '').trim();
    const nama = safeStr((body as Record<string, unknown>).nama, 120);
    const nip = safeStr((body as Record<string, unknown>).nip, 40);
    const namaSekolah = safeStr((body as Record<string, unknown>).namaSekolah, 140);

    if (!nama) {
      res.status(400).json({ error: 'Nama lengkap admin wajib diisi.' });
      return;
    }
    if (!username || username.length < 3) {
      res.status(400).json({
        error: 'Username admin minimal 3 karakter (hanya huruf kecil, angka, titik, garis bawah, atau tanda hubung).',
      });
      return;
    }
    if (!password || password.length < 5) {
      res.status(400).json({ error: 'Password admin minimal 5 karakter (tidak termasuk spasi di awal/akhir).' });
      return;
    }

    const adminUser: StoredUser = {
      id: genId('usr'),
      username,
      passwordHash: hashPassword(password),
      role: 'admin',
      nama,
      nip,
      jabatan: 'Administrator Sekolah',
      mapel: '',
      fotoUrl: '',
      aktif: true,
      dibuatPada: todayDateStr(),
    };

    state.data.users.push(adminUser);
    if (namaSekolah) {
      state.data.settings.namaSekolah = namaSekolah;
    }
    persistLocalDb();

    const token = signSessionToken('admin', adminUser.id, adminUser.username);
    res.status(201).json({
      token,
      role: 'admin',
      user: toPublicUser(adminUser),
      staffState: buildStaffPayload(),
    });
  } catch (err) {
    console.error('Bootstrap admin error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan akun admin awal. Silakan coba lagi.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const username = safeStr(req.body?.username, 60).toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }

  // Check staff accounts (admin / guru) first
  const staff = state.data.users.find((u) => u.username === username);
  if (staff) {
    if (!staff.aktif || !verifyPassword(password, staff.passwordHash)) {
      res.status(401).json({ error: 'Username atau password salah, atau akun tidak aktif.' });
      return;
    }
    const token = signSessionToken(staff.role, staff.id, staff.username);
    res.json({
      token,
      role: staff.role,
      user: toPublicUser(staff),
    });
    return;
  }

  // Check student accounts
  const student = state.data.students.find((s) => s.username === username);
  if (student && student.aktif && verifyPassword(password, student.passwordHash)) {
    const token = signSessionToken('student', student.id, student.username);
    res.json({
      token,
      role: 'student',
      student: toPublicStudent(student),
    });
    return;
  }

  res.status(401).json({ error: 'Username atau password salah. Hubungi admin atau guru jika belum memiliki akun.' });
});

// ========================
// STUDENT ROUTES
// ========================
app.get('/api/student/dashboard', requireStudent, (req: AuthedStudentRequest, res) => {
  const student = req.student!;
  const scores = state.data.scores
    .filter((r) => r.studentId === student.id)
    .sort((a, b) => `${b.tanggal} ${b.waktu}`.localeCompare(`${a.tanggal} ${a.waktu}`));
  const today = todayDateStr();
  const dailyCompletedToday = scores.some((s) => s.tanggal === today && s.mode === 'Harian');
  const questionCountsBySubject: Record<string, number> = {};
  for (const q of state.data.questions) {
    questionCountsBySubject[q.mapel] = (questionCountsBySubject[q.mapel] || 0) + 1;
  }

  res.json({
    student: toPublicStudent(student),
    scores,
    leaderboard: buildLeaderboard(),
    objectives: state.data.objectives,
    settings: state.data.settings,
    dailyCompletedToday,
    sheetConnected: state.connected,
    totalQuestionsAvailable: state.data.questions.length,
    questionCountsBySubject,
  });
});

app.post('/api/quiz/start', requireStudent, (req: AuthedStudentRequest, res) => {
  const student = req.student!;
  const mode = safeStr(req.body?.mode, 40) as QuizMode;
  const requestedCount = Math.min(30, Math.max(3, Number(req.body?.count || 10)));
  const subjectFilter = safeStr(req.body?.mapel, 60);
  const tpFilter = safeStr(req.body?.kodeTP, 40);

  let pool = [...state.data.questions];
  let quizMapel = 'Campuran';

  if (mode === 'Matematika' || mode === 'Bahasa Indonesia') {
    pool = pool.filter((q) => q.mapel === mode);
    quizMapel = mode;
  } else if (subjectFilter && subjectFilter !== 'Semua') {
    pool = pool.filter((q) => q.mapel === subjectFilter);
    quizMapel = subjectFilter;
  }
  if (tpFilter && tpFilter !== 'Semua') {
    const byTp = pool.filter((q) => q.kodeTP === tpFilter);
    if (byTp.length > 0) pool = byTp;
  }

  if (pool.length === 0) {
    res.status(400).json({ error: 'Belum ada soal untuk pilihan latihan ini.' });
    return;
  }

  const chosen = shuffle(pool).slice(0, Math.min(requestedCount, pool.length));
  const sessionId = genId('quiz');
  activeQuizzes.set(sessionId, {
    studentId: student.id,
    mode: mode || 'Harian',
    mapel: quizMapel,
    questionIds: chosen.map((q) => q.id),
    createdAt: Date.now(),
  });

  for (const [k, v] of activeQuizzes.entries()) {
    if (Date.now() - v.createdAt > 3 * 60 * 60 * 1000) activeQuizzes.delete(k);
  }

  res.json({
    sessionId,
    mode: mode || 'Harian',
    mapel: quizMapel,
    questions: chosen.map(toPublicQuestion),
    timeLimitSeconds: chosen.length * 90,
  });
});

app.post('/api/quiz/submit', requireStudent, async (req: AuthedStudentRequest, res) => {
  const student = req.student!;
  const sessionId = safeStr(req.body?.sessionId, 80);
  const rawAnswers = (req.body?.answers || {}) as Record<string, string>;
  const durasiDetik = Math.max(1, Math.min(7200, Math.round(Number(req.body?.durasiDetik || 60))));

  const session = activeQuizzes.get(sessionId);
  if (!session || session.studentId !== student.id) {
    res.status(400).json({ error: 'Sesi latihan tidak valid atau sudah dikirim.' });
    return;
  }
  activeQuizzes.delete(sessionId);

  const tpMap = new Map<string, ObjectiveTP>();
  for (const o of state.data.objectives) tpMap.set(o.kodeTP, o);

  const review: QuizReviewItem[] = [];
  let benarCount = 0;
  const tpCounts = new Map<string, number>();

  for (const qId of session.questionIds) {
    const q = state.data.questions.find((item) => item.id === qId);
    if (!q) continue;
    const rawAns = String(rawAnswers[q.id] || '').toUpperCase();
    const jawabanSiswa = (['A', 'B', 'C', 'D'].includes(rawAns) ? rawAns : null) as OptionKey | null;
    const isCorrect = jawabanSiswa === q.jawabanBenar;
    if (isCorrect) benarCount++;
    if (q.kodeTP) tpCounts.set(q.kodeTP, (tpCounts.get(q.kodeTP) || 0) + 1);

    const tpInfo = tpMap.get(q.kodeTP);
    review.push({
      questionId: q.id,
      mapel: q.mapel,
      kodeTP: q.kodeTP,
      tujuanPembelajaran: tpInfo?.tujuanPembelajaran || q.kodeTP,
      kktp: tpInfo?.kktp || '-',
      pertanyaan: q.pertanyaan,
      stimulasiTeks: q.stimulasiTeks,
      gambarSoal: q.gambarSoal || '',
      gambarOpsiA: q.gambarOpsiA || '',
      gambarOpsiB: q.gambarOpsiB || '',
      gambarOpsiC: q.gambarOpsiC || '',
      gambarOpsiD: q.gambarOpsiD || '',
      opsiA: q.opsiA,
      opsiB: q.opsiB,
      opsiC: q.opsiC,
      opsiD: q.opsiD,
      jawabanSiswa,
      jawabanBenar: q.jawabanBenar,
      benar: isCorrect,
      pembahasan: q.pembahasan,
    });
  }

  const totalSoal = review.length;
  const salahCount = totalSoal - benarCount;
  const skor = totalSoal > 0 ? Math.round((benarCount / totalSoal) * 100) : 0;

  let tpKode = 'CAMPURAN';
  if (tpCounts.size === 1) {
    tpKode = Array.from(tpCounts.keys())[0];
  } else {
    tpKode = Array.from(tpCounts.keys()).slice(0, 3).join(',');
  }

  const today = todayDateStr();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(
    yesterdayDate.getDate()
  ).padStart(2, '0')}`;

  if (student.terakhirLatihan === today) {
    student.streak = Math.max(1, student.streak);
  } else if (student.terakhirLatihan === yesterday) {
    student.streak = student.streak + 1;
  } else {
    student.streak = 1;
  }
  student.terakhirLatihan = today;

  const bonusHarian = session.mode === 'Harian' ? 25 : 0;
  const bonusSempurna = skor === 100 ? 30 : 0;
  const poinDidapat = benarCount * 10 + bonusHarian + bonusSempurna;
  student.poin = (student.poin || 0) + poinDidapat;

  const scoreRecord: ScoreRecord = {
    id: genId('nil'),
    studentId: student.id,
    namaSiswa: student.nama,
    kelas: student.kelas,
    mode: session.mode,
    mapel: session.mapel,
    tpKode,
    skor,
    benar: benarCount,
    salah: salahCount,
    totalSoal,
    durasiDetik,
    tanggal: today,
    waktu: nowTimeStr(),
  };
  state.data.scores.push(scoreRecord);

  if (session.mapel === 'Campuran') {
    const subjectsInQuiz = Array.from(new Set(review.map((r) => r.mapel)));
    for (const subj of subjectsInQuiz) {
      const items = review.filter((r) => r.mapel === subj);
      const subjBenar = items.filter((r) => r.benar).length;
      const subjSkor = Math.round((subjBenar / items.length) * 100);
      const subjTPs = Array.from(new Set(items.map((i) => i.kodeTP))).join(',');
      state.data.scores.push({
        id: genId('nil'),
        studentId: student.id,
        namaSiswa: student.nama,
        kelas: student.kelas,
        mode: `${session.mode} (${subj})`,
        mapel: subj,
        tpKode: subjTPs,
        skor: subjSkor,
        benar: subjBenar,
        salah: items.length - subjBenar,
        totalSoal: items.length,
        durasiDetik: Math.round((durasiDetik * items.length) / totalSoal),
        tanggal: today,
        waktu: nowTimeStr(),
      });
    }
  }

  persistLocalDb();
  const syncedToSheet = await trySyncTab(async (tok, sid) => {
    await Promise.all([
      syncScoresTab(tok, sid, state.data.scores),
      syncStudentsTab(tok, sid, state.data.students),
    ]);
  });

  res.json({
    scoreRecord,
    poinDidapat,
    streakBaru: student.streak,
    poinTotalBaru: student.poin,
    syncedToSheet,
    syncMessage: syncedToSheet
      ? 'Nilai & poin berhasil tersimpan ke Google Sheets!'
      : 'Nilai tersimpan di server kelas & siap disinkronkan ke Google Sheets.',
    review,
  });
});

// ========================
// STAFF (ADMIN & GURU) ROUTES
// ========================
app.get('/api/staff/state', requireStaff, (req: AuthedStaffRequest, res) => {
  res.json({
    currentUser: toPublicUser(req.staffUser!),
    ...buildStaffPayload(),
  });
});

// ---- Google Sheets Integration (inside Staff Panel) ----
app.post('/api/staff/sheets/create', requireStaff, async (req: AuthedStaffRequest, res) => {
  const gAuth = await verifyGoogleHeader(req, res);
  if (!gAuth) return;
  try {
    const title = safeStr(req.body?.title, 120) || 'Database Si Mul TKA';
    const created = await createDatabaseSpreadsheet(gAuth.token, title, state.data);
    state.connected = true;
    state.spreadsheetId = created.spreadsheetId;
    state.spreadsheetTitle = created.spreadsheetTitle;
    state.spreadsheetUrl = created.spreadsheetUrl;
    state.connectedByEmail = gAuth.email;
    state.cachedTeacherToken = gAuth.token;
    state.lastSyncedAt = new Date().toISOString();
    state.pendingSyncCount = 0;

    res.json(buildStaffPayload());
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 401 ? 401 : 502).json({
      error: err instanceof Error ? err.message : 'Gagal membuat Google Sheet baru.',
    });
  }
});

app.post('/api/staff/sheets/connect', requireStaff, async (req: AuthedStaffRequest, res) => {
  const gAuth = await verifyGoogleHeader(req, res);
  if (!gAuth) return;
  try {
    const rawId = safeStr(req.body?.spreadsheetIdOrUrl, 300);
    const spreadsheetId = extractSpreadsheetId(rawId);
    if (!spreadsheetId) {
      res.status(400).json({ error: 'URL atau ID Google Sheets tidak valid. Tempel link lengkap spreadsheet Anda.' });
      return;
    }

    const loaded = await loadDatabaseFromSheet(gAuth.token, spreadsheetId, {
      settings: DEFAULT_SCHOOL_SETTINGS,
      objectives: SEED_OBJECTIVES.map((o) => ({ ...o })),
      questions: SEED_QUESTIONS.map((q) => ({ ...q })),
    });

    // Preserve currently signed-in staff user if the sheet's Users tab doesn't have them yet
    if (req.staffUser && !loaded.data.users.some((u) => u.username === req.staffUser!.username)) {
      loaded.data.users.unshift(req.staffUser);
      await syncUsersTab(gAuth.token, spreadsheetId, loaded.data.users).catch(() => {});
    }

    state.connected = true;
    state.spreadsheetId = spreadsheetId;
    state.spreadsheetTitle = loaded.title;
    state.spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
    state.connectedByEmail = gAuth.email;
    state.cachedTeacherToken = gAuth.token;
    state.lastSyncedAt = new Date().toISOString();
    state.pendingSyncCount = 0;
    state.data = loaded.data;
    persistLocalDb();

    res.json(buildStaffPayload());
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 401 ? 401 : 502).json({
      error: err instanceof Error ? err.message : 'Gagal menghubungkan ke Google Sheets.',
    });
  }
});

app.post('/api/staff/sheets/sync-all', requireStaff, async (req: AuthedStaffRequest, res) => {
  const gAuth = await verifyGoogleHeader(req, res);
  if (!gAuth) return;
  if (!state.connected || !state.spreadsheetId) {
    res.status(400).json({ error: 'Belum ada Google Sheets yang terhubung.' });
    return;
  }
  try {
    state.cachedTeacherToken = gAuth.token;
    await writeAllDataToSheet(gAuth.token, state.spreadsheetId, state.data);
    state.lastSyncedAt = new Date().toISOString();
    state.pendingSyncCount = 0;
    res.json({ sheetStatus: getSheetStatus() });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    res.status(status === 401 ? 401 : 502).json({
      error: err instanceof Error ? err.message : 'Sinkronisasi gagal.',
    });
  }
});

app.post('/api/staff/sheets/seed-curriculum', requireStaff, async (req: AuthedStaffRequest, res) => {
  state.data.objectives = SEED_OBJECTIVES.map((o) => ({ ...o }));
  state.data.questions = SEED_QUESTIONS.map((q) => ({ ...q }));
  persistLocalDb();
  await trySyncTab(async (tok, sid) => {
    await Promise.all([
      syncObjectivesTab(tok, sid, state.data.objectives),
      syncQuestionsTab(tok, sid, state.data.questions),
    ]);
  });
  res.json({
    sheetStatus: getSheetStatus(),
    objectives: state.data.objectives,
    questions: state.data.questions,
  });
});

// ---- Multi-User Database CRUD (Admin only for Admin/Guru accounts) ----
app.post('/api/staff/users', requireAdmin, async (req: AuthedStaffRequest, res) => {
  const username = safeStr(req.body?.username, 50).toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const password = String(req.body?.password ?? '').trim();
  const role = (req.body?.role === 'admin' ? 'admin' : 'guru') as StaffRole;
  const nama = safeStr(req.body?.nama, 120);
  const nip = safeStr(req.body?.nip, 40);
  const jabatan = safeStr(req.body?.jabatan, 80);
  const mapel = safeStr(req.body?.mapel, 80);
  const fotoUrl = sanitizeImageValue(req.body?.fotoUrl);

  if (!username || username.length < 3) {
    res.status(400).json({ error: 'Username minimal 3 karakter.' });
    return;
  }
  if (!password || password.length < 4) {
    res.status(400).json({ error: 'Password minimal 4 karakter.' });
    return;
  }
  if (!nama) {
    res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    return;
  }
  if (isUsernameTaken(username)) {
    res.status(409).json({ error: `Username "${username}" sudah digunakan.` });
    return;
  }

  const newUser: StoredUser = {
    id: genId('usr'),
    username,
    passwordHash: hashPassword(password),
    role,
    nama,
    nip,
    jabatan: jabatan || (role === 'admin' ? 'Administrator Sekolah' : 'Guru Kelas'),
    mapel,
    fotoUrl,
    aktif: true,
    dibuatPada: todayDateStr(),
  };

  state.data.users.push(newUser);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncUsersTab(tok, sid, state.data.users));

  res.status(201).json({
    user: toPublicUser(newUser),
    users: state.data.users.map(toPublicUser),
    sheetStatus: getSheetStatus(),
  });
});

app.put('/api/staff/users/:id', requireAdmin, async (req: AuthedStaffRequest, res) => {
  const user = state.data.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User tidak ditemukan.' });
    return;
  }

  if (req.body?.nama !== undefined) user.nama = safeStr(req.body.nama, 120) || user.nama;
  if (req.body?.role === 'admin' || req.body?.role === 'guru') {
    const activeAdmins = state.data.users.filter((u) => u.role === 'admin' && u.aktif);
    if (user.role === 'admin' && req.body.role === 'guru' && activeAdmins.length <= 1) {
      res.status(400).json({ error: 'Minimal harus ada 1 akun Admin aktif.' });
      return;
    }
    user.role = req.body.role;
  }
  if (req.body?.nip !== undefined) user.nip = safeStr(req.body.nip, 40);
  if (req.body?.jabatan !== undefined) user.jabatan = safeStr(req.body.jabatan, 80);
  if (req.body?.mapel !== undefined) user.mapel = safeStr(req.body.mapel, 80);
  if (req.body?.fotoUrl !== undefined) user.fotoUrl = sanitizeImageValue(req.body.fotoUrl);
  if (req.body?.aktif !== undefined) {
    const activeAdmins = state.data.users.filter((u) => u.role === 'admin' && u.aktif);
    if (user.role === 'admin' && !req.body.aktif && activeAdmins.length <= 1) {
      res.status(400).json({ error: 'Tidak dapat menonaktifkan satu-satunya Admin aktif.' });
      return;
    }
    user.aktif = Boolean(req.body.aktif);
  }
  if (req.body?.password && String(req.body.password).trim().length >= 4) {
    user.passwordHash = hashPassword(String(req.body.password).trim());
  }

  persistLocalDb();
  await trySyncTab((tok, sid) => syncUsersTab(tok, sid, state.data.users));
  res.json({
    users: state.data.users.map(toPublicUser),
    sheetStatus: getSheetStatus(),
  });
});

app.delete('/api/staff/users/:id', requireAdmin, async (req: AuthedStaffRequest, res) => {
  const target = state.data.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User tidak ditemukan.' });
    return;
  }
  if (target.id === req.staffUser?.id) {
    res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' });
    return;
  }
  const activeAdmins = state.data.users.filter((u) => u.role === 'admin' && u.aktif);
  if (target.role === 'admin' && activeAdmins.length <= 1) {
    res.status(400).json({ error: 'Minimal harus ada 1 akun Admin aktif.' });
    return;
  }
  state.data.users = state.data.users.filter((u) => u.id !== req.params.id);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncUsersTab(tok, sid, state.data.users));
  res.json({
    users: state.data.users.map(toPublicUser),
    sheetStatus: getSheetStatus(),
  });
});

// ---- Student CRUD (Staff: Admin & Guru) ----
app.post('/api/staff/students', requireStaff, async (req: AuthedStaffRequest, res) => {
  const username = safeStr(req.body?.username, 50).toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const password = String(req.body?.password ?? '').trim();
  const nama = safeStr(req.body?.nama, 120);
  const nisn = safeStr(req.body?.nisn, 30);
  const kelas = safeStr(req.body?.kelas, 30) || state.data.settings.kelasDefault;
  const avatar = safeStr(req.body?.avatar, 24) || 'star';

  if (!username || username.length < 3) {
    res.status(400).json({ error: 'Username minimal 3 karakter.' });
    return;
  }
  if (!password || password.length < 4) {
    res.status(400).json({ error: 'Password minimal 4 karakter.' });
    return;
  }
  if (!nama) {
    res.status(400).json({ error: 'Nama lengkap siswa wajib diisi.' });
    return;
  }
  if (isUsernameTaken(username)) {
    res.status(409).json({ error: `Username "${username}" sudah digunakan.` });
    return;
  }

  const newStudent: StoredStudent = {
    id: genId('std'),
    username,
    passwordHash: hashPassword(password),
    nama,
    nisn,
    kelas,
    avatar,
    fotoUrl: sanitizeImageValue(req.body?.fotoUrl),
    tempatTanggalLahir: safeStr(req.body?.tempatTanggalLahir, 100),
    jenisKelamin: safeStr(req.body?.jenisKelamin, 20),
    namaOrangTua: safeStr(req.body?.namaOrangTua, 120),
    alamat: safeStr(req.body?.alamat, 240),
    poin: 0,
    streak: 0,
    terakhirLatihan: '',
    aktif: true,
  };
  state.data.students.push(newStudent);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncStudentsTab(tok, sid, state.data.students));

  res.status(201).json({
    student: toPublicStudent(newStudent),
    students: state.data.students.map(toPublicStudent),
    leaderboard: buildLeaderboard(),
    sheetStatus: getSheetStatus(),
  });
});

app.put('/api/staff/students/:id', requireStaff, async (req: AuthedStaffRequest, res) => {
  const student = state.data.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
    return;
  }
  if (req.body?.nama !== undefined) student.nama = safeStr(req.body.nama, 120) || student.nama;
  if (req.body?.nisn !== undefined) student.nisn = safeStr(req.body.nisn, 30);
  if (req.body?.kelas !== undefined) student.kelas = safeStr(req.body.kelas, 30) || student.kelas;
  if (req.body?.avatar !== undefined) student.avatar = safeStr(req.body.avatar, 24) || student.avatar;
  if (req.body?.fotoUrl !== undefined) student.fotoUrl = sanitizeImageValue(req.body.fotoUrl);
  if (req.body?.tempatTanggalLahir !== undefined) student.tempatTanggalLahir = safeStr(req.body.tempatTanggalLahir, 100);
  if (req.body?.jenisKelamin !== undefined) student.jenisKelamin = safeStr(req.body.jenisKelamin, 20);
  if (req.body?.namaOrangTua !== undefined) student.namaOrangTua = safeStr(req.body.namaOrangTua, 120);
  if (req.body?.alamat !== undefined) student.alamat = safeStr(req.body.alamat, 240);
  if (req.body?.aktif !== undefined) student.aktif = Boolean(req.body.aktif);
  if (req.body?.password && String(req.body.password).trim().length >= 4) {
    student.passwordHash = hashPassword(String(req.body.password).trim());
  }

  persistLocalDb();
  await trySyncTab((tok, sid) => syncStudentsTab(tok, sid, state.data.students));
  res.json({
    students: state.data.students.map(toPublicStudent),
    leaderboard: buildLeaderboard(),
    sheetStatus: getSheetStatus(),
  });
});

app.delete('/api/staff/students/:id', requireStaff, async (req: AuthedStaffRequest, res) => {
  state.data.students = state.data.students.filter((s) => s.id !== req.params.id);
  state.data.scores = state.data.scores.filter((r) => r.studentId !== req.params.id);
  persistLocalDb();
  await trySyncTab(async (tok, sid) => {
    await Promise.all([
      syncStudentsTab(tok, sid, state.data.students),
      syncScoresTab(tok, sid, state.data.scores),
    ]);
  });
  res.json({
    students: state.data.students.map(toPublicStudent),
    scores: state.data.scores,
    leaderboard: buildLeaderboard(),
    sheetStatus: getSheetStatus(),
  });
});

// ---- Objectives (TP & KKTP) CRUD ----
app.post('/api/staff/objectives', requireStaff, async (req: AuthedStaffRequest, res) => {
  const mapel = safeStr(req.body?.mapel, 60);
  const kodeTP = safeStr(req.body?.kodeTP, 30).toUpperCase();
  const elemen = safeStr(req.body?.elemen, 80);
  const tujuanPembelajaran = safeStr(req.body?.tujuanPembelajaran, 400);
  const kktp = safeStr(req.body?.kktp, 400);
  const kkm = Math.min(100, Math.max(50, Math.round(Number(req.body?.kkm || 75))));

  if (!mapel || !kodeTP || !tujuanPembelajaran) {
    res.status(400).json({ error: 'Mata pelajaran, kode TP, dan deskripsi tujuan pembelajaran wajib diisi.' });
    return;
  }
  const obj: ObjectiveTP = { id: genId('tp'), mapel, kodeTP, elemen, tujuanPembelajaran, kktp, kkm };
  state.data.objectives.push(obj);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncObjectivesTab(tok, sid, state.data.objectives));
  res.status(201).json({ objectives: state.data.objectives, sheetStatus: getSheetStatus() });
});

app.put('/api/staff/objectives/:id', requireStaff, async (req: AuthedStaffRequest, res) => {
  const obj = state.data.objectives.find((o) => o.id === req.params.id);
  if (!obj) {
    res.status(404).json({ error: 'Data TP tidak ditemukan.' });
    return;
  }
  obj.mapel = safeStr(req.body?.mapel ?? obj.mapel, 60);
  obj.kodeTP = safeStr(req.body?.kodeTP ?? obj.kodeTP, 30).toUpperCase();
  obj.elemen = safeStr(req.body?.elemen ?? obj.elemen, 80);
  obj.tujuanPembelajaran = safeStr(req.body?.tujuanPembelajaran ?? obj.tujuanPembelajaran, 400);
  obj.kktp = safeStr(req.body?.kktp ?? obj.kktp, 400);
  obj.kkm = Math.min(100, Math.max(50, Math.round(Number(req.body?.kkm ?? obj.kkm))));

  persistLocalDb();
  await trySyncTab((tok, sid) => syncObjectivesTab(tok, sid, state.data.objectives));
  res.json({ objectives: state.data.objectives, sheetStatus: getSheetStatus() });
});

app.delete('/api/staff/objectives/:id', requireStaff, async (req: AuthedStaffRequest, res) => {
  state.data.objectives = state.data.objectives.filter((o) => o.id !== req.params.id);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncObjectivesTab(tok, sid, state.data.objectives));
  res.json({ objectives: state.data.objectives, sheetStatus: getSheetStatus() });
});

// ---- Questions CRUD ----
app.post('/api/staff/questions', requireStaff, async (req: AuthedStaffRequest, res) => {
  const jawaban = String(req.body?.jawabanBenar || 'A').toUpperCase();
  const tingkat = String(req.body?.tingkat || 'Sedang');
  const q: Question = {
    id: genId('q'),
    mapel: safeStr(req.body?.mapel, 60) || 'Matematika',
    kodeTP: safeStr(req.body?.kodeTP, 30).toUpperCase(),
    tingkat: (['Mudah', 'Sedang', 'Sulit'].includes(tingkat) ? tingkat : 'Sedang') as Question['tingkat'],
    pertanyaan: safeStr(req.body?.pertanyaan, 800),
    opsiA: safeStr(req.body?.opsiA, 300),
    opsiB: safeStr(req.body?.opsiB, 300),
    opsiC: safeStr(req.body?.opsiC, 300),
    opsiD: safeStr(req.body?.opsiD, 300),
    jawabanBenar: (['A', 'B', 'C', 'D'].includes(jawaban) ? jawaban : 'A') as OptionKey,
    pembahasan: safeStr(req.body?.pembahasan, 1200),
    stimulasiTeks: safeStr(req.body?.stimulasiTeks, 1200),
    gambarSoal: sanitizeImageValue(req.body?.gambarSoal),
    gambarOpsiA: sanitizeImageValue(req.body?.gambarOpsiA),
    gambarOpsiB: sanitizeImageValue(req.body?.gambarOpsiB),
    gambarOpsiC: sanitizeImageValue(req.body?.gambarOpsiC),
    gambarOpsiD: sanitizeImageValue(req.body?.gambarOpsiD),
  };
  if (!q.pertanyaan || !q.opsiA || !q.opsiB) {
    res.status(400).json({ error: 'Pertanyaan dan pilihan jawaban wajib diisi.' });
    return;
  }
  state.data.questions.push(q);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncQuestionsTab(tok, sid, state.data.questions));
  res.status(201).json({ questions: state.data.questions, sheetStatus: getSheetStatus() });
});

app.put('/api/staff/questions/:id', requireStaff, async (req: AuthedStaffRequest, res) => {
  const q = state.data.questions.find((item) => item.id === req.params.id);
  if (!q) {
    res.status(404).json({ error: 'Soal tidak ditemukan.' });
    return;
  }
  const jawaban = String(req.body?.jawabanBenar || q.jawabanBenar).toUpperCase();
  const tingkat = String(req.body?.tingkat || q.tingkat);
  q.mapel = safeStr(req.body?.mapel ?? q.mapel, 60);
  q.kodeTP = safeStr(req.body?.kodeTP ?? q.kodeTP, 30).toUpperCase();
  q.tingkat = (['Mudah', 'Sedang', 'Sulit'].includes(tingkat) ? tingkat : 'Sedang') as Question['tingkat'];
  q.pertanyaan = safeStr(req.body?.pertanyaan ?? q.pertanyaan, 800);
  q.opsiA = safeStr(req.body?.opsiA ?? q.opsiA, 300);
  q.opsiB = safeStr(req.body?.opsiB ?? q.opsiB, 300);
  q.opsiC = safeStr(req.body?.opsiC ?? q.opsiC, 300);
  q.opsiD = safeStr(req.body?.opsiD ?? q.opsiD, 300);
  q.jawabanBenar = (['A', 'B', 'C', 'D'].includes(jawaban) ? jawaban : 'A') as OptionKey;
  q.pembahasan = safeStr(req.body?.pembahasan ?? q.pembahasan, 1200);
  q.stimulasiTeks = safeStr(req.body?.stimulasiTeks ?? q.stimulasiTeks, 1200);
  if (req.body?.gambarSoal !== undefined) q.gambarSoal = sanitizeImageValue(req.body.gambarSoal);
  if (req.body?.gambarOpsiA !== undefined) q.gambarOpsiA = sanitizeImageValue(req.body.gambarOpsiA);
  if (req.body?.gambarOpsiB !== undefined) q.gambarOpsiB = sanitizeImageValue(req.body.gambarOpsiB);
  if (req.body?.gambarOpsiC !== undefined) q.gambarOpsiC = sanitizeImageValue(req.body.gambarOpsiC);
  if (req.body?.gambarOpsiD !== undefined) q.gambarOpsiD = sanitizeImageValue(req.body.gambarOpsiD);

  persistLocalDb();
  await trySyncTab((tok, sid) => syncQuestionsTab(tok, sid, state.data.questions));
  res.json({ questions: state.data.questions, sheetStatus: getSheetStatus() });
});

app.delete('/api/staff/questions/:id', requireStaff, async (req: AuthedStaffRequest, res) => {
  state.data.questions = state.data.questions.filter((item) => item.id !== req.params.id);
  persistLocalDb();
  await trySyncTab((tok, sid) => syncQuestionsTab(tok, sid, state.data.questions));
  res.json({ questions: state.data.questions, sheetStatus: getSheetStatus() });
});

// ---- School Settings & Logo ----
app.put('/api/staff/settings', requireStaff, async (req: AuthedStaffRequest, res) => {
  const prev = state.data.settings;
  const next: SchoolSettings = {
    namaSekolah: safeStr(req.body?.namaSekolah ?? prev.namaSekolah, 140),
    npsn: safeStr(req.body?.npsn ?? prev.npsn, 40),
    logoUrl: req.body?.logoUrl !== undefined ? sanitizeImageValue(req.body.logoUrl) : prev.logoUrl || '',
    alamatSekolah: safeStr(req.body?.alamatSekolah ?? prev.alamatSekolah, 200),
    kecamatan: safeStr(req.body?.kecamatan ?? prev.kecamatan, 80),
    kabupaten: safeStr(req.body?.kabupaten ?? prev.kabupaten, 80),
    provinsi: safeStr(req.body?.provinsi ?? prev.provinsi, 80),
    kodePos: safeStr(req.body?.kodePos ?? prev.kodePos, 16),
    teleponSekolah: safeStr(req.body?.teleponSekolah ?? prev.teleponSekolah, 40),
    emailSekolah: safeStr(req.body?.emailSekolah ?? prev.emailSekolah, 100),
    kelasDefault: safeStr(req.body?.kelasDefault ?? prev.kelasDefault, 30),
    namaGuru: safeStr(req.body?.namaGuru ?? prev.namaGuru, 120),
    nipGuru: safeStr(req.body?.nipGuru ?? prev.nipGuru, 40),
    namaKepalaSekolah: safeStr(req.body?.namaKepalaSekolah ?? prev.namaKepalaSekolah, 120),
    nipKepalaSekolah: safeStr(req.body?.nipKepalaSekolah ?? prev.nipKepalaSekolah, 40),
    tahunAjaran: safeStr(req.body?.tahunAjaran ?? prev.tahunAjaran, 30),
    semester: safeStr(req.body?.semester ?? prev.semester, 20),
    kotaCetak: safeStr(req.body?.kotaCetak ?? prev.kotaCetak, 60),
  };
  state.data.settings = next;
  persistLocalDb();
  await trySyncTab((tok, sid) => syncSettingsTab(tok, sid, next));
  res.json({ settings: next, sheetStatus: getSheetStatus() });
});

// Return JSON for unknown /api routes instead of falling through to SPA HTML
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Global Express JSON error handler
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Ukuran data atau gambar terlalu besar (maks. 4 MB).' });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Format data permintaan tidak valid.' });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(err?.status || 500).json({ error: 'Terjadi kesalahan pada server.' });
});

// Mount Vite in dev or serve dist in production
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Si Mul TKA server running on http://localhost:${PORT}`);
  });
}

export default app;

if (process.env.VERCEL !== '1') {
  startServer();
}
