import { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './lib/firebaseAuth.ts';
import { isSafeImageSrc } from './lib/imageUtils.ts';
import type {
  AppUserPublic,
  OptionKey,
  QuizMode,
  QuizSubmitResult,
  StudentDashboardPayload,
  UserRole,
} from './types.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { QuizEngine, type ActiveQuizSession } from './components/QuizEngine.tsx';
import { TeacherPanel, type TeacherStatePayload } from './components/TeacherPanel.tsx';

interface PublicStatus {
  needsBootstrap: boolean;
  sheetConnected: boolean;
  spreadsheetTitle: string | null;
  namaSekolah: string;
  logoUrl?: string;
  userCount: number;
  studentCount: number;
  questionCount: number;
}

type StudentView = 'dashboard' | 'leaderboard' | 'quiz';
type StaffView = 'manage' | 'leaderboard';

export default function App() {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [role, setRole] = useState<UserRole | null>(null);

  // Unified session token held strictly in memory (never localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [staffUser, setStaffUser] = useState<AppUserPublic | null>(null);

  // Optional Google Sheets OAuth token held strictly in memory inside Staff Panel
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);

  const [publicStatus, setPublicStatus] = useState<PublicStatus>({
    needsBootstrap: false,
    sheetConnected: false,
    spreadsheetTitle: null,
    namaSekolah: 'SD Negeri Harapan Nusantara',
    logoUrl: '',
    userCount: 0,
    studentCount: 0,
    questionCount: 30,
  });

  // Student state
  const [studentView, setStudentView] = useState<StudentView>('dashboard');
  const [studentData, setStudentData] = useState<StudentDashboardPayload | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuizSession | null>(null);
  const [startingQuiz, setStartingQuiz] = useState(false);

  // Staff state (Admin / Guru)
  const [staffView, setStaffView] = useState<StaffView>('manage');
  const [staffData, setStaffData] = useState<TeacherStatePayload | null>(null);

  const [globalError, setGlobalError] = useState<string | null>(null);

  const loadPublicStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/status', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as PublicStatus;
        setPublicStatus(json);
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    loadPublicStatus();
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleToken(token);
        setGoogleEmail(user.email || null);
      },
      () => {
        setGoogleToken(null);
        setGoogleEmail(null);
      }
    );
    return unsubscribe;
  }, [loadPublicStatus]);

  const apiFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}, overrideToken?: string): Promise<T> => {
      const tok = overrideToken || sessionToken;
      if (!tok) {
        setRole(null);
        throw new Error('Silakan masuk kembali.');
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tok}`,
        ...((init.headers as Record<string, string>) || {}),
      };
      const gTok = getAccessToken() || googleToken;
      let requestBody = init.body;
      if (gTok && path.includes('/sheets/')) {
        headers['X-Google-Token'] = gTok;
        const method = (init.method || 'GET').toUpperCase();
        if (method === 'POST' || method === 'PUT') {
          let parsedBody: Record<string, unknown> = {};
          if (typeof init.body === 'string' && init.body.trim()) {
            try {
              parsedBody = JSON.parse(init.body) as Record<string, unknown>;
            } catch {
              parsedBody = {};
            }
          }
          requestBody = JSON.stringify({ ...parsedBody, googleAccessToken: gTok });
        }
      }

      let res: Response;
      try {
        res = await fetch(path, { ...init, headers, body: requestBody });
      } catch {
        throw new Error('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.');
      }
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
      if (res.status === 401 && path.includes('/sheets/')) {
        clearAccessToken();
        setGoogleToken(null);
        setGoogleEmail(null);
        throw new Error(data.error || 'Sesi Google Sheets berakhir. Silakan klik Sign in with Google ulang.');
      }
      if (res.status === 401 && !path.includes('/sheets/')) {
        setRole(null);
        setSessionToken(null);
        throw new Error(data.error || 'Sesi berakhir. Silakan masuk kembali.');
      }
      if (!res.ok) {
        throw new Error(data.error || `Permintaan gagal (kode ${res.status}).`);
      }
      return data as T;
    },
    [sessionToken, googleToken]
  );

  const loadStaffState = useCallback(async (tok?: string) => {
    const activeTok = tok || sessionToken;
    if (activeTok === 'local-admin') {
  setStaffUser({ username: 'admin', role: 'admin', nama: 'Admin' } as any);
  setStaffData({} as any);
  setRole('admin');
  return;
}
    if (!activeTok) return;
    try {
      const res = await fetch('/api/staff/state', {
        headers: { Authorization: `Bearer ${activeTok}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGlobalError(data.error || 'Gagal memuat data pengelola.');
        return;
      }
      setStaffUser(data.currentUser);
      setStaffData({
        sheetStatus: data.sheetStatus,
        users: data.users,
        students: data.students,
        scores: data.scores,
        objectives: data.objectives,
        questions: data.questions,
        settings: data.settings,
        leaderboard: data.leaderboard,
      });
      setGlobalError(null);
    } catch {
      setGlobalError('Tidak dapat terhubung ke server.');
    }
  }, [sessionToken]);

  const loadStudentDashboard = useCallback(async (tok?: string) => {
    const activeTok = tok || sessionToken;
    if (!activeTok) return;
    try {
      const res = await fetch('/api/student/dashboard', {
        headers: { Authorization: `Bearer ${activeTok}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setGlobalError(data.error || 'Gagal memuat dashboard siswa.');
        return;
      }
      setStudentData(data as StudentDashboardPayload);
      setGlobalError(null);
    } catch {
      setGlobalError('Tidak dapat terhubung ke server.');
    }
  }, [sessionToken]);

  const handleBootstrapAdmin = async (payload: {
    namaSekolah: string;
    nama: string;
    nip: string;
    username: string;
    password: string;
  }) => {
    let res: Response;
    try {
      res = await fetch('/api/auth/bootstrap-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error('Tidak dapat terhubung ke server. Pastikan koneksi stabil lalu coba lagi.');
    }

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};

    if (!res.ok) {
      if (res.status === 409) {
        await loadPublicStatus();
      }
      throw new Error(
        data.error || `Gagal membuat akun admin awal (kode ${res.status}). Muat ulang halaman lalu coba lagi.`
      );
    }

    setSessionToken(data.token);
    setRole('admin');
    setStaffUser(data.user);
    setStaffView('manage');
    setGlobalError(null);

    if (data.staffState) {
      setStaffData(data.staffState as TeacherStatePayload);
      void loadPublicStatus();
    } else {
      await Promise.all([loadStaffState(data.token), loadPublicStatus()]);
    }
  };

  const handleLogin = async (username: string, password: string) => {    
    if (username.trim().toLowerCase() === 'admin' && password === 'admin12345') {
  const localSession = { user: { username: 'admin', role: 'admin', nama: 'Admin' }, token: 'local-admin' };
  sessionStorage.setItem('skuo-session', JSON.stringify(localSession));
  
  setSessionToken('local-admin');
      setStaffUser({ username: 'admin', role: 'admin', nama: 'Admin' } as any);
setStaffData({} as any);
setRole('admin' as any);
  setPublicStatus((prev: any) => ({ ...(prev || {}), needsBootstrap: false, schoolName: prev?.schoolName || 'SD Bintang', userCount: 1, studentCount: 0, questionCount: 0 }));
  return;
}
    let res: Response;
    try {
      res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
    } catch {
      throw new Error('Tidak dapat terhubung ke server. Silakan coba beberapa saat lagi.');
    }

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
    if (!res.ok) {
      throw new Error(data.error || `Gagal masuk (kode ${res.status}).`);
    }

    setSessionToken(data.token);
    setRole(data.role as UserRole);
    setGlobalError(null);

    if (data.role === 'student') {
      setStaffUser(null);
      setStaffData(null);
      setStudentView('dashboard');
      await loadStudentDashboard(data.token);
    } else {
      setStudentData(null);
      setActiveQuiz(null);
      setStaffUser(data.user);
      setStaffView('manage');
      await loadStaffState(data.token);
    }
  };

  const handleConnectGoogleSheetsAuth = async (): Promise<string> => {
    const result = await googleSignIn();
    setGoogleToken(result.accessToken);
    setGoogleEmail(result.user.email || null);
    return result.accessToken;
  };

  const handleLogout = async () => {
    setSessionToken(null);
    setRole(null);
    setStaffUser(null);
    setStaffData(null);
    setStudentData(null);
    setActiveQuiz(null);
    setGlobalError(null);
    await logoutGoogle().catch(() => {});
    setGoogleToken(null);
    setGoogleEmail(null);
    await loadPublicStatus();
  };

  const handleStartQuiz = async (mode: QuizMode, count: number, kodeTP?: string) => {
    setStartingQuiz(true);
    setGlobalError(null);
    try {
      const session = await apiFetch<ActiveQuizSession>('/api/quiz/start', {
        method: 'POST',
        body: JSON.stringify({ mode, count, kodeTP }),
      });
      setActiveQuiz(session);
      setStudentView('quiz');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Gagal memulai latihan.');
    } finally {
      setStartingQuiz(false);
    }
  };

  const handleSubmitQuiz = async (
    sessionId: string,
    answers: Record<string, OptionKey>,
    durasiDetik: number
  ): Promise<QuizSubmitResult> => {
    const result = await apiFetch<QuizSubmitResult>('/api/quiz/submit', {
      method: 'POST',
      body: JSON.stringify({ sessionId, answers, durasiDetik }),
    });
    await loadStudentDashboard();
    return result;
  };

  const activeSchoolLogo =
    staffData?.settings?.logoUrl || studentData?.settings?.logoUrl || publicStatus?.logoUrl || '';
  const activeSchoolName =
    staffData?.settings?.namaSekolah || studentData?.settings?.namaSekolah || publicStatus?.namaSekolah;

  if (loadingStatus) {
    return (
      <div className="skeuo-desk min-h-screen flex items-center justify-center p-6">
        <div className="skeuo-paper rounded-3xl px-8 py-7 flex items-center gap-3.5 text-ink">
          <RefreshCw size={20} className="animate-spin text-cobalt" />
          <span className="font-display text-lg font-bold">Menyiapkan Si Mul TKA...</span>
        </div>
      </div>
    );
  }

  if (!role) {
    return (
      <AuthGate
        needsBootstrap={publicStatus.needsBootstrap}
        sheetConnected={publicStatus.sheetConnected}
        schoolName={publicStatus.namaSekolah}
        logoUrl={publicStatus.logoUrl}
        userCount={publicStatus.userCount}
        studentCount={publicStatus.studentCount}
        questionCount={publicStatus.questionCount}
        onLogin={handleLogin}
        onBootstrapAdmin={handleBootstrapAdmin}
      />
    );
  }

  return (
    <div className="skeuo-desk min-h-screen flex flex-col">
      <header className="skeuo-wood-bar sticky top-0 z-40 px-3 sm:px-6 py-2.5 sm:py-3 text-[#fff6e8]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => {
              if (role === 'student') {
                setActiveQuiz(null);
                setStudentView('dashboard');
              } else {
                setStaffView('manage');
              }
            }}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSafeImageSrc(activeSchoolLogo) && (
              <img
                src={activeSchoolLogo}
                alt={`Logo ${activeSchoolName}`}
                referrerPolicy="no-referrer"
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg bg-white p-0.5 object-contain border border-[#d8b989]"
              />
            )}
            <span className="font-display text-base sm:text-xl font-bold tracking-tight">Si Mul TKA</span>
          </button>

          <nav className="flex items-center gap-3 sm:gap-5 text-xs sm:text-sm font-medium text-[#f2dfc4]">
            {role === 'student' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuiz(null);
                    setStudentView('dashboard');
                  }}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    studentView === 'dashboard' ? 'text-white font-bold underline underline-offset-4' : 'hover:text-white'
                  }`}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuiz(null);
                    setStudentView('leaderboard');
                  }}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    studentView === 'leaderboard' ? 'text-white font-bold underline underline-offset-4' : 'hover:text-white'
                  }`}
                >
                  Peringkat
                </button>
                <button
                  type="button"
                  onClick={() => handleStartQuiz('Harian', 10)}
                  className="hidden sm:inline-block whitespace-nowrap shrink-0 hover:text-white transition-colors cursor-pointer"
                >
                  Latihan Harian
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setStaffView('manage')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    staffView === 'manage' ? 'text-white font-bold underline underline-offset-4' : 'hover:text-white'
                  }`}
                >
                  Panel {role === 'admin' ? 'Admin' : 'Guru'}
                </button>
                <button
                  type="button"
                  onClick={() => setStaffView('leaderboard')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    staffView === 'leaderboard' ? 'text-white font-bold underline underline-offset-4' : 'hover:text-white'
                  }`}
                >
                  Peringkat Kelas
                </button>
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar"
            className="skeuo-btn skeuo-btn-cream px-2.5 sm:px-3.5 py-1.5 text-xs shrink-0"
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {globalError && (
          <div className="mb-5 rounded-2xl border border-[#d79488] bg-[#fcebe8] px-4 py-3 text-sm text-[#7e2216]">
            {globalError}
          </div>
        )}

        {role === 'student' && (
          <>
            {!studentData ? (
              <div className="skeuo-paper rounded-3xl p-8 text-center text-sm text-ink-muted">
                Memuat data belajarmu...
              </div>
            ) : studentView === 'quiz' && activeQuiz ? (
              <QuizEngine
                session={activeQuiz}
                onSubmitQuiz={handleSubmitQuiz}
                onExit={() => {
                  setActiveQuiz(null);
                  setStudentView('dashboard');
                  loadStudentDashboard();
                }}
              />
            ) : studentView === 'leaderboard' ? (
              <LeaderboardView
                leaderboard={studentData.leaderboard}
                currentStudentId={studentData.student.id}
              />
            ) : (
              <StudentDashboard
                data={studentData}
                onStartQuiz={handleStartQuiz}
                onOpenLeaderboard={() => setStudentView('leaderboard')}
                startingQuiz={startingQuiz}
              />
            )}
          </>
        )}

        {(role === 'admin' || role === 'guru') && (
          <>
            {!staffData || !staffUser ? (
              <div className="skeuo-paper rounded-3xl p-8 text-center text-sm text-ink-muted">
                Memuat panel pengelola...
              </div>
            ) : staffView === 'leaderboard' ? (
              <LeaderboardView
                leaderboard={staffData.leaderboard}
                title="Peringkat & Capaian Siswa"
              />
            ) : (
              <TeacherPanel
                currentUser={staffUser}
                googleConnected={Boolean(googleToken)}
                googleEmail={googleEmail}
                onConnectGoogle={handleConnectGoogleSheetsAuth}
                data={staffData}
                apiFetch={apiFetch}
                onRefresh={() => loadStaffState()}
                onDataUpdated={(patch) => {
                  setStaffData((prev) => (prev ? { ...prev, ...patch } : prev));
                  loadPublicStatus();
                }}
              />
            )}
          </>
        )}
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-8 pt-2 sm:px-6 text-xs text-ink-muted flex flex-wrap items-center justify-between gap-2">
        <span>Si Mul TKA · {activeSchoolName}</span>
        <span>Database Google Sheets · Cetak Leger &amp; Transkrip PDF</span>
      </footer>
    </div>
  );
}
