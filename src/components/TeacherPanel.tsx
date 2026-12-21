import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  ImagePlus,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  School,
  Search,
  ShieldCheck,
  Target,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AppUserPublic,
  DifficultyLevel,
  LeaderboardEntry,
  ObjectiveTP,
  OptionKey,
  Question,
  SchoolSettings,
  ScoreRecord,
  SheetStatus,
  StaffRole,
  StudentPublic,
} from '../types.ts';
import { exportLegerPdf, exportTranskripPdf } from '../lib/pdfExport.ts';
import { compressImageForSheet, isSafeImageSrc } from '../lib/imageUtils.ts';
import { AVATAR_KEYS, AvatarBadge, ConfirmDialog } from './AvatarBadge.tsx';
import { MathText } from './MathText.tsx';
import { MathToolbar } from './MathToolbar.tsx';

export interface TeacherStatePayload {
  sheetStatus: SheetStatus;
  users: AppUserPublic[];
  students: StudentPublic[];
  scores: ScoreRecord[];
  objectives: ObjectiveTP[];
  questions: Question[];
  settings: SchoolSettings;
  leaderboard: LeaderboardEntry[];
}

interface TeacherPanelProps {
  currentUser: AppUserPublic;
  googleConnected: boolean;
  googleEmail?: string | null;
  onConnectGoogle: () => Promise<string>;
  data: TeacherStatePayload;
  apiFetch: <T>(path: string, init?: RequestInit) => Promise<T>;
  onRefresh: () => Promise<void>;
  onDataUpdated: (patch: Partial<TeacherStatePayload>) => void;
}

type AdminTab = 'school' | 'users' | 'students' | 'tp' | 'questions' | 'sheets';
type MathTargetField =
  | 'stimulasiTeks'
  | 'pertanyaan'
  | 'opsiA'
  | 'opsiB'
  | 'opsiC'
  | 'opsiD'
  | 'pembahasan';

export function TeacherPanel({
  currentUser,
  googleConnected,
  googleEmail,
  onConnectGoogle,
  data,
  apiFetch,
  onRefresh,
  onDataUpdated,
}: TeacherPanelProps) {
  const isAdmin = currentUser.role === 'admin';
  const [activeTab, setActiveTab] = useState<AdminTab>('students');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // School & Logo form
  const [settingsForm, setSettingsForm] = useState<SchoolSettings>({ ...data.settings });
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Multi-User (Admin / Guru) CRUD form
  const emptyUserForm = () => ({
    username: '',
    password: '',
    role: 'guru' as StaffRole,
    nama: '',
    nip: '',
    jabatan: 'Guru Kelas',
    mapel: 'Matematika & Bahasa Indonesia',
    fotoUrl: '',
    aktif: true,
  });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userForm, setUserForm] = useState(emptyUserForm);
  const [uploadingUserPhoto, setUploadingUserPhoto] = useState(false);

  // Sheet setup form
  const [newSheetTitle, setNewSheetTitle] = useState(`Database Si Mul TKA ${data.settings.namaSekolah}`);
  const [connectUrl, setConnectUrl] = useState(
    () => (typeof window !== 'undefined' ? window.localStorage.getItem('tka_last_sheet_id') || '' : '')
  );

  // Student form
  const emptyStudentForm = () => ({
    username: '',
    password: '',
    nama: '',
    nisn: '',
    kelas: data.settings.kelasDefault || 'VI-A',
    avatar: 'star',
    fotoUrl: '',
    jenisKelamin: '',
    tempatTanggalLahir: '',
    namaOrangTua: '',
    alamat: '',
  });
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stdForm, setStdForm] = useState(emptyStudentForm);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // TP & KKTP form
  const [editingTpId, setEditingTpId] = useState<string | null>(null);
  const [tpForm, setTpForm] = useState({
    mapel: 'Matematika',
    kodeTP: '',
    elemen: '',
    tujuanPembelajaran: '',
    kktp: '',
    kkm: 75,
  });

  // Question form
  const emptyQuestionForm = () => ({
    mapel: 'Matematika',
    kodeTP: data.objectives[0]?.kodeTP || 'MTK-TP1',
    tingkat: 'Sedang' as DifficultyLevel,
    stimulasiTeks: '',
    pertanyaan: '',
    opsiA: '',
    opsiB: '',
    opsiC: '',
    opsiD: '',
    jawabanBenar: 'A' as OptionKey,
    pembahasan: '',
    gambarSoal: '',
    gambarOpsiA: '',
    gambarOpsiB: '',
    gambarOpsiC: '',
    gambarOpsiD: '',
  });
  const [qSearch, setQSearch] = useState('');
  const [qFilterMapel, setQFilterMapel] = useState('Semua');
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [qForm, setQForm] = useState(emptyQuestionForm);
  const [activeMathField, setActiveMathField] = useState<MathTargetField>('pertanyaan');
  const [uploadingQImg, setUploadingQImg] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    danger?: boolean;
    confirmLabel?: string;
    action: () => Promise<void>;
  } | null>(null);

  const showOk = (text: string) => setNotice({ type: 'ok', text });
  const showErr = (err: unknown) =>
    setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Terjadi kesalahan.' });

  const persistLastSheetId = (id: string | null) => {
    try {
      if (id) window.localStorage.setItem('tka_last_sheet_id', id);
    } catch {
      // ignore
    }
  };

  // ---- Uploads ----
  const handleSchoolLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    setNotice(null);
    try {
      const dataUrl = await compressImageForSheet(file, {
        maxWidth: 180,
        maxHeight: 180,
        squareCrop: false,
      });
      setSettingsForm((f) => ({ ...f, logoUrl: dataUrl }));
      showOk('Logo sekolah siap disimpan. Klik Simpan Data Sekolah untuk memperbarui header & kop PDF.');
    } catch (err) {
      showErr(err);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUserPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingUserPhoto(true);
    setNotice(null);
    try {
      const dataUrl = await compressImageForSheet(file, {
        maxWidth: 180,
        maxHeight: 180,
        squareCrop: true,
      });
      setUserForm((f) => ({ ...f, fotoUrl: dataUrl }));
    } catch (err) {
      showErr(err);
    } finally {
      setUploadingUserPhoto(false);
    }
  };

  const handleStudentPhotoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setNotice(null);
    try {
      const dataUrl = await compressImageForSheet(file, {
        maxWidth: 180,
        maxHeight: 180,
        squareCrop: true,
      });
      setStdForm((f) => ({ ...f, fotoUrl: dataUrl }));
    } catch (err) {
      showErr(err);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleQuestionImageFile = async (
    field: 'gambarSoal' | 'gambarOpsiA' | 'gambarOpsiB' | 'gambarOpsiC' | 'gambarOpsiD',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingQImg(field);
    setNotice(null);
    try {
      const dataUrl = await compressImageForSheet(file, {
        maxWidth: field === 'gambarSoal' ? 620 : 380,
        maxHeight: field === 'gambarSoal' ? 420 : 260,
      });
      setQForm((f) => ({ ...f, [field]: dataUrl }));
    } catch (err) {
      showErr(err);
    } finally {
      setUploadingQImg(null);
    }
  };

  const handleInsertMath = (snippet: string) => {
    setQForm((f) => ({
      ...f,
      [activeMathField]: `${f[activeMathField]}${f[activeMathField] ? ' ' : ''}${snippet}`,
    }));
  };

  // ---- School Settings Save ----
  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ settings: SchoolSettings; sheetStatus: SheetStatus }>(
        '/api/staff/settings',
        { method: 'PUT', body: JSON.stringify(settingsForm) }
      );
      onDataUpdated(res);
      showOk('Data sekolah, logo, dan informasi guru berhasil disimpan.');
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  // ---- Multi-User CRUD ----
  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (editingUserId) {
        const res = await apiFetch<{ users: AppUserPublic[]; sheetStatus: SheetStatus }>(
          `/api/staff/users/${editingUserId}`,
          { method: 'PUT', body: JSON.stringify(userForm) }
        );
        onDataUpdated(res);
        setEditingUserId(null);
        showOk('Data user dan foto profil berhasil diperbarui.');
      } else {
        const res = await apiFetch<{ users: AppUserPublic[]; sheetStatus: SheetStatus }>(
          '/api/staff/users',
          { method: 'POST', body: JSON.stringify(userForm) }
        );
        onDataUpdated(res);
        showOk(`Akun ${userForm.role} "${userForm.username}" berhasil ditambahkan.`);
      }
      setUserForm(emptyUserForm());
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  // ---- Google Sheets Handlers ----
  const handleConnectGoogleClick = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await onConnectGoogle();
      showOk('Akun Google terhubung! Sekarang Anda dapat membuat atau menghubungkan Google Sheets.');
    } catch (err) {
      showErr(err instanceof Error ? err : new Error('Gagal menghubungkan akun Google. Silakan coba lagi.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSheet = async (e: FormEvent) => {
    e.preventDefault();
    if (!googleConnected) {
      showErr(new Error('Klik Sign in with Google terlebih dahulu di bagian atas tab Google Sheets.'));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<TeacherStatePayload>('/api/staff/sheets/create', {
        method: 'POST',
        body: JSON.stringify({ title: newSheetTitle }),
      });
      persistLastSheetId(res.sheetStatus.spreadsheetId);
      setConnectUrl(res.sheetStatus.spreadsheetId || '');
      onDataUpdated(res);
      showOk('Google Sheets database berhasil dibuat lengkap dengan 6 tab (Users, Siswa, Nilai, Mapel_TP_KKTP, BankSoal, Pengaturan).');
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleConnectSheet = async (e: FormEvent) => {
    e.preventDefault();
    if (!connectUrl.trim()) return;
    if (!googleConnected) {
      showErr(new Error('Klik Sign in with Google terlebih dahulu di bagian atas tab Google Sheets.'));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<TeacherStatePayload>('/api/staff/sheets/connect', {
        method: 'POST',
        body: JSON.stringify({ spreadsheetIdOrUrl: connectUrl.trim() }),
      });
      persistLastSheetId(res.sheetStatus.spreadsheetId);
      onDataUpdated(res);
      setSettingsForm(res.settings);
      showOk(`Terhubung ke "${res.sheetStatus.spreadsheetTitle}". Data berhasil dimuat dari Google Sheets.`);
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAll = async () => {
    if (!googleConnected) {
      showErr(new Error('Klik Sign in with Google terlebih dahulu untuk menyinkronkan data.'));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ sheetStatus: SheetStatus }>('/api/staff/sheets/sync-all', {
        method: 'POST',
      });
      onDataUpdated({ sheetStatus: res.sheetStatus });
      showOk('Seluruh data berhasil disinkronkan ke Google Sheets.');
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  // ---- Student CRUD ----
  const handleSaveStudent = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (editingStudentId) {
        const res = await apiFetch<{
          students: StudentPublic[];
          leaderboard: LeaderboardEntry[];
          sheetStatus: SheetStatus;
        }>(`/api/staff/students/${editingStudentId}`, {
          method: 'PUT',
          body: JSON.stringify(stdForm),
        });
        onDataUpdated(res);
        setEditingStudentId(null);
        showOk('Data dan foto siswa berhasil diperbarui.');
      } else {
        const res = await apiFetch<{
          students: StudentPublic[];
          leaderboard: LeaderboardEntry[];
          sheetStatus: SheetStatus;
        }>('/api/staff/students', {
          method: 'POST',
          body: JSON.stringify(stdForm),
        });
        onDataUpdated(res);
        showOk(`Akun siswa "${stdForm.username}" berhasil ditambahkan.`);
      }
      setStdForm(emptyStudentForm());
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  // ---- TP & KKTP CRUD ----
  const handleSaveTp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (editingTpId) {
        const res = await apiFetch<{ objectives: ObjectiveTP[]; sheetStatus: SheetStatus }>(
          `/api/staff/objectives/${editingTpId}`,
          { method: 'PUT', body: JSON.stringify(tpForm) }
        );
        onDataUpdated(res);
        setEditingTpId(null);
        showOk('TP & KKTP berhasil diperbarui.');
      } else {
        const res = await apiFetch<{ objectives: ObjectiveTP[]; sheetStatus: SheetStatus }>(
          '/api/staff/objectives',
          { method: 'POST', body: JSON.stringify(tpForm) }
        );
        onDataUpdated(res);
        showOk('TP & KKTP baru berhasil disimpan.');
      }
      setTpForm({ mapel: 'Matematika', kodeTP: '', elemen: '', tujuanPembelajaran: '', kktp: '', kkm: 75 });
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  // ---- Questions CRUD ----
  const handleSaveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (editingQId) {
        const res = await apiFetch<{ questions: Question[]; sheetStatus: SheetStatus }>(
          `/api/staff/questions/${editingQId}`,
          { method: 'PUT', body: JSON.stringify(qForm) }
        );
        onDataUpdated(res);
        setEditingQId(null);
        showOk('Soal, gambar, dan pembahasan berhasil diperbarui.');
      } else {
        const res = await apiFetch<{ questions: Question[]; sheetStatus: SheetStatus }>(
          '/api/staff/questions',
          { method: 'POST', body: JSON.stringify(qForm) }
        );
        onDataUpdated(res);
        showOk('Soal baru berhasil ditambahkan ke bank soal.');
      }
      setQForm(emptyQuestionForm());
    } catch (err) {
      showErr(err);
    } finally {
      setBusy(false);
    }
  };

  const uniqueSubjects = Array.from(
    new Set(data.objectives.map((o) => o.mapel).concat(['Matematika', 'Bahasa Indonesia']))
  );
  const filteredQuestions = data.questions.filter((q) => {
    if (qFilterMapel !== 'Semua' && q.mapel !== qFilterMapel) return false;
    if (!qSearch.trim()) return true;
    const kw = qSearch.toLowerCase();
    return (
      q.pertanyaan.toLowerCase().includes(kw) ||
      q.kodeTP.toLowerCase().includes(kw) ||
      q.pembahasan.toLowerCase().includes(kw)
    );
  });

  const activeFieldLabel: Record<MathTargetField, string> = {
    stimulasiTeks: 'Teks Bacaan / Stimulus',
    pertanyaan: 'Pertanyaan',
    opsiA: 'Opsi A',
    opsiB: 'Opsi B',
    opsiC: 'Opsi C',
    opsiD: 'Opsi D',
    pembahasan: 'Pembahasan Lengkap',
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="skeuo-paper rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <AvatarBadge
            avatar={isAdmin ? 'shield' : 'book'}
            fotoUrl={currentUser.fotoUrl}
            nama={currentUser.nama}
            size="lg"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-muted">
              {currentUser.role === 'admin' ? 'Administrator' : 'Guru'} · {currentUser.username} ·    {data?.settings?.namaSekolah || 'SD Negeri Harapan Nusantara'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink truncate">
              Halo, {currentUser.nama}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted tabular-nums">
              <span>{data.users.length} user pengelola</span>
              <span aria-hidden="true">·</span>
              <span>{data.students.length} siswa</span>
              <span aria-hidden="true">·</span>
              <span>{data.questions.length} soal</span>
              <span aria-hidden="true">·</span>
              <span>
                {data.sheetStatus.connected ? `Sheet: ${data.sheetStatus.spreadsheetTitle}` : 'Belum sinkron Google Sheets'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {data.sheetStatus.connected && googleConnected && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSyncAll}
              className="skeuo-btn skeuo-btn-cream px-4 py-2 text-xs"
            >
              <RefreshCw size={15} /> Sinkronkan Sheet
            </button>
          )}
          <button
            type="button"
            onClick={() => exportLegerPdf(data.settings, data.leaderboard, data.students, data.objectives)}
            className="skeuo-btn skeuo-btn-cobalt px-4 py-2 text-xs"
          >
            <Printer size={15} /> Cetak Leger PDF
          </button>
        </div>
      </section>

      {notice && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
            notice.type === 'ok'
              ? 'border-[#8bc5a3] bg-[#edf8f1] text-[#145232]'
              : 'border-[#d79488] bg-[#fcebe8] text-[#7e2216]'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="skeuo-recessed rounded-2xl p-1.5 flex flex-wrap gap-1.5" role="tablist">
        {[
          { id: 'school', label: 'Sekolah & Logo', Icon: School },
          { id: 'users', label: 'Database User', Icon: ShieldCheck },
          { id: 'students', label: 'Siswa & Foto', Icon: Users },
          { id: 'tp', label: 'Mapel, TP & KKTP', Icon: Target },
          { id: 'questions', label: 'Bank Soal', Icon: BookOpen },
          { id: 'sheets', label: 'Google Sheets', Icon: FileSpreadsheet },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            onClick={() => setActiveTab(id as AdminTab)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === id
                ? 'bg-[#fffdf8] text-ink shadow-[0_2px_0_#c8b99f,0_2px_6px_rgba(43,36,29,0.1)]'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* ============ TAB 1: DATA SEKOLAH, LOGO & DATA GURU ============ */}
      {activeTab === 'school' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-ink">Identitas Sekolah, Logo &amp; Data Guru</h2>
            <p className="text-xs text-ink-muted mt-1 mb-4">
              Digunakan otomatis pada header aplikasi, kop surat <strong>Leger Nilai PDF</strong>, dan{' '}
              <strong>Transkrip Nilai PDF</strong>.
            </p>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              {/* Logo Upload */}
              <div className="skeuo-recessed rounded-2xl p-4 flex flex-wrap items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-white border border-[#cbbda4] flex items-center justify-center overflow-hidden shrink-0">
                  {isSafeImageSrc(settingsForm.logoUrl) ? (
                    <img
                      src={settingsForm.logoUrl}
                      alt="Logo sekolah"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <School size={30} className="text-ink-muted" />
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-ink">Logo Sekolah (Kop Surat PDF &amp; Header)</p>
                  <div className="flex flex-wrap gap-2">
                    <label className="skeuo-btn skeuo-btn-cream px-3 py-1.5 text-xs cursor-pointer">
                      <Upload size={14} />
                      <span>{uploadingLogo ? 'Memproses...' : 'Unggah Logo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleSchoolLogoUpload}
                        className="sr-only"
                        disabled={uploadingLogo}
                      />
                    </label>
                    {settingsForm.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setSettingsForm((f) => ({ ...f, logoUrl: '' }))}
                        className="skeuo-btn skeuo-btn-brick px-3 py-1.5 text-xs"
                      >
                        <X size={14} /> Hapus Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-ink mb-1">Nama Sekolah</label>
                  <input
                    type="text"
                    value={settingsForm.namaSekolah}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, namaSekolah: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">NPSN</label>
                  <input
                    type="text"
                    value={settingsForm.npsn}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, npsn: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Kelas Utama</label>
                  <input
                    type="text"
                    value={settingsForm.kelasDefault}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, kelasDefault: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-ink mb-1">Alamat Sekolah</label>
                  <input
                    type="text"
                    value={settingsForm.alamatSekolah || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, alamatSekolah: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Kecamatan</label>
                  <input
                    type="text"
                    value={settingsForm.kecamatan || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, kecamatan: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Kabupaten / Kota</label>
                  <input
                    type="text"
                    value={settingsForm.kabupaten || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, kabupaten: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Provinsi</label>
                  <input
                    type="text"
                    value={settingsForm.provinsi || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, provinsi: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Kode Pos</label>
                  <input
                    type="text"
                    value={settingsForm.kodePos || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, kodePos: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Telepon Sekolah</label>
                  <input
                    type="text"
                    value={settingsForm.teleponSekolah || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, teleponSekolah: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Email Sekolah (Kop PDF)</label>
                  <input
                    type="text"
                    value={settingsForm.emailSekolah || ''}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, emailSekolah: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#e5dac6] grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Nama Guru Kelas</label>
                  <input
                    type="text"
                    value={settingsForm.namaGuru}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, namaGuru: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">NIP Guru</label>
                  <input
                    type="text"
                    value={settingsForm.nipGuru}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, nipGuru: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Nama Kepala Sekolah</label>
                  <input
                    type="text"
                    value={settingsForm.namaKepalaSekolah}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, namaKepalaSekolah: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">NIP Kepala Sekolah</label>
                  <input
                    type="text"
                    value={settingsForm.nipKepalaSekolah}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, nipKepalaSekolah: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Tahun Ajaran</label>
                  <input
                    type="text"
                    value={settingsForm.tahunAjaran}
                    onChange={(e) => setSettingsForm((f) => ({ ...f, tahunAjaran: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">Semester</label>
                    <input
                      type="text"
                      value={settingsForm.semester}
                      onChange={(e) => setSettingsForm((f) => ({ ...f, semester: e.target.value }))}
                      className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">Kota Cetak</label>
                    <input
                      type="text"
                      value={settingsForm.kotaCetak}
                      onChange={(e) => setSettingsForm((f) => ({ ...f, kotaCetak: e.target.value }))}
                      className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <button type="submit" disabled={busy} className="skeuo-btn skeuo-btn-leaf w-full py-3 text-sm">
                Simpan Data Sekolah &amp; Logo
              </button>
            </form>
          </section>

          <section className="space-y-5 lg:col-span-5">
            <div className="skeuo-paper rounded-3xl p-6">
              <h3 className="font-display text-lg font-bold text-ink mb-3">Pratinjau Kop Surat PDF</h3>
              <div className="rounded-xl border border-[#cfc1a8] bg-white p-4 text-center">
                <div className="flex items-center justify-center gap-3">
                  {isSafeImageSrc(settingsForm.logoUrl) && (
                    <img
                      src={settingsForm.logoUrl}
                      alt="Preview logo"
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 object-contain shrink-0"
                    />
                  )}
                  <div className="text-center">
                    <p className="text-[11px] font-bold tracking-wide text-ink">
                      LEGER &amp; TRANSKRIP NILAI TKA SD
                    </p>
                    <p className="text-sm font-extrabold text-ink uppercase">
                      {settingsForm.namaSekolah || 'NAMA SEKOLAH'}
                    </p>
                    <p className="text-[10px] text-ink-muted">
                      {[settingsForm.alamatSekolah, settingsForm.kecamatan, settingsForm.kabupaten, settingsForm.provinsi]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p className="text-[10px] text-ink-muted font-mono">
                      NPSN: {settingsForm.npsn || '-'} · T.A. {settingsForm.tahunAjaran} ({settingsForm.semester})
                    </p>
                  </div>
                </div>
                <div className="mt-3 border-b-2 border-ink" />
                <div className="mt-0.5 border-b border-ink" />
              </div>
            </div>

            <div className="skeuo-paper rounded-3xl p-6 space-y-3">
              <h3 className="font-display text-lg font-bold text-ink">Cetak Dokumen PDF</h3>
              <button
                type="button"
                onClick={() => exportLegerPdf(data.settings, data.leaderboard, data.students, data.objectives)}
                className="skeuo-btn skeuo-btn-cobalt w-full py-2.5 text-sm"
              >
                <Printer size={16} /> Unduh Leger Nilai Kelas (PDF)
              </button>
              <p className="text-xs text-ink-muted">
                Untuk mengunduh <strong>Transkrip Nilai Lengkap + Foto Siswa</strong>, buka tab{' '}
                <strong>Siswa &amp; Foto</strong> lalu klik ikon cetak pada baris siswa.
              </p>
            </div>
          </section>
        </div>
      )}

      {/* ============ TAB 2: DATABASE USER MULTI-ROLE (CRUD) ============ */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-5">
            <h2 className="font-display text-xl font-bold text-ink">
              {editingUserId ? 'Edit User Pengelola' : 'Tambah User (Admin / Guru)'}
            </h2>
            <p className="text-xs text-ink-muted mt-1">
              Login menggunakan <strong>username &amp; password</strong> tanpa email.
              {!isAdmin && ' (Hanya Admin yang dapat menambah atau mengubah user.)'}
            </p>

            <form onSubmit={handleSaveUser} className="mt-4 space-y-3">
              {/* Profile Photo Upload */}
              <div className="skeuo-recessed rounded-2xl p-3.5 flex items-center gap-4">
                <AvatarBadge
                  avatar={userForm.role === 'admin' ? 'shield' : 'book'}
                  fotoUrl={userForm.fotoUrl}
                  nama={userForm.nama}
                  size="xl"
                />
                <div className="space-y-2">
                  <p className="text-xs font-bold text-ink">Foto Profil User</p>
                  <div className="flex flex-wrap gap-2">
                    <label className="skeuo-btn skeuo-btn-cream px-3 py-1.5 text-xs cursor-pointer">
                      <Upload size={13} />
                      <span>{uploadingUserPhoto ? 'Memproses...' : 'Unggah Foto'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleUserPhotoUpload}
                        className="sr-only"
                        disabled={uploadingUserPhoto || !isAdmin}
                      />
                    </label>
                    {userForm.fotoUrl && isAdmin && (
                      <button
                        type="button"
                        onClick={() => setUserForm((f) => ({ ...f, fotoUrl: '' }))}
                        className="skeuo-btn skeuo-btn-brick px-2.5 py-1.5 text-xs"
                      >
                        <X size={13} /> Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={userForm.nama}
                  onChange={(e) => setUserForm((f) => ({ ...f, nama: e.target.value }))}
                  placeholder="Contoh: Siti Aminah, S.Pd."
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Peran (Role)</label>
                  <select
                    disabled={!isAdmin}
                    value={userForm.role}
                    onChange={(e) => setUserForm((f) => ({ ...f, role: e.target.value as StaffRole }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                  >
                    <option value="guru">Guru</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">NIP</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={userForm.nip}
                    onChange={(e) => setUserForm((f) => ({ ...f, nip: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Jabatan</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={userForm.jabatan}
                    onChange={(e) => setUserForm((f) => ({ ...f, jabatan: e.target.value }))}
                    placeholder="Guru Kelas VI-A"
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Mata Pelajaran</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={userForm.mapel}
                    onChange={(e) => setUserForm((f) => ({ ...f, mapel: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#e5dac6]">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Username</label>
                  <input
                    type="text"
                    disabled={!isAdmin || Boolean(editingUserId)}
                    value={userForm.username}
                    onChange={(e) =>
                      setUserForm((f) => ({
                        ...f,
                        username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''),
                      }))
                    }
                    placeholder="guru1"
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">
                    {editingUserId ? 'Password Baru' : 'Password'}
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={userForm.password}
                    onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder={editingUserId ? 'Kosongkan jika tetap' : 'Min. 4 karakter'}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
                    required={!editingUserId}
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy || !isAdmin}
                  className="skeuo-btn skeuo-btn-cobalt flex-1 py-2.5 text-sm"
                >
                  {editingUserId ? 'Simpan Perubahan' : 'Tambah User'}
                </button>
                {editingUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUserId(null);
                      setUserForm(emptyUserForm());
                    }}
                    className="skeuo-btn skeuo-btn-cream px-3 py-2.5 text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-ink mb-4">
              Daftar User Admin &amp; Guru ({data.users.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#d9ccb4] text-xs text-ink-muted">
                    <th className="py-2.5 pr-3 font-bold">Profil</th>
                    <th className="py-2.5 pr-3 font-bold">Username</th>
                    <th className="py-2.5 pr-3 font-bold">Peran</th>
                    <th className="py-2.5 pr-3 font-bold">Status</th>
                    {isAdmin && <th className="py-2.5 font-bold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece2cf]">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge
                            avatar={u.role === 'admin' ? 'shield' : 'book'}
                            fotoUrl={u.fotoUrl}
                            nama={u.nama}
                            size="sm"
                          />
                          <div>
                            <p className="font-bold text-ink">{u.nama}</p>
                            <p className="text-[11px] text-ink-muted">
                              {u.jabatan || '-'} · NIP: {u.nip || '-'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold text-ink">{u.username}</td>
                      <td className="py-3 pr-3 capitalize font-semibold text-cobalt">{u.role}</td>
                      <td className="py-3 pr-3 text-xs font-semibold">
                        {u.aktif ? <span className="text-leaf">Aktif</span> : <span className="text-terracotta">Nonaktif</span>}
                      </td>
                      {isAdmin && (
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserId(u.id);
                                setUserForm({
                                  username: u.username,
                                  password: '',
                                  role: u.role,
                                  nama: u.nama,
                                  nip: u.nip,
                                  jabatan: u.jabatan,
                                  mapel: u.mapel,
                                  fotoUrl: u.fotoUrl || '',
                                  aktif: u.aktif,
                                });
                              }}
                              className="skeuo-btn skeuo-btn-cream p-2"
                            >
                              <Pencil size={14} />
                            </button>
                            {u.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    open: true,
                                    title: `Hapus user "${u.nama}"?`,
                                    message: `Akun ${u.role} dengan username "${u.username}" akan dihapus dari database.`,
                                    danger: true,
                                    confirmLabel: 'Ya, Hapus',
                                    action: async () => {
                                      const res = await apiFetch<{ users: AppUserPublic[]; sheetStatus: SheetStatus }>(
                                        `/api/staff/users/${u.id}`,
                                        { method: 'DELETE' }
                                      );
                                      onDataUpdated(res);
                                      showOk(`User "${u.username}" telah dihapus.`);
                                    },
                                  })
                                }
                                className="skeuo-btn skeuo-btn-brick p-2"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ============ TAB 3: AKUN & FOTO SISWA ============ */}
      {activeTab === 'students' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-5">
            <h2 className="font-display text-xl font-bold text-ink">
              {editingStudentId ? 'Edit Data & Foto Siswa' : 'Tambah Siswa Baru'}
            </h2>
            <p className="text-xs text-ink-muted mt-1">
              Foto &amp; biodata siswa otomatis muncul di dashboard, peringkat, dan Transkrip Nilai PDF.
            </p>
            <form onSubmit={handleSaveStudent} className="mt-4 space-y-3">
              <div className="skeuo-recessed rounded-2xl p-3.5 flex items-center gap-4">
                <AvatarBadge
                  avatar={stdForm.avatar}
                  fotoUrl={stdForm.fotoUrl}
                  nama={stdForm.nama}
                  size="xl"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs font-bold text-ink">Foto Siswa (Opsional)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="skeuo-btn skeuo-btn-cream px-3 py-1.5 text-xs cursor-pointer">
                      <Upload size={13} />
                      <span>{uploadingPhoto ? 'Memproses...' : 'Unggah Foto'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleStudentPhotoFile}
                        className="sr-only"
                        disabled={uploadingPhoto}
                      />
                    </label>
                    {stdForm.fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setStdForm((f) => ({ ...f, fotoUrl: '' }))}
                        className="skeuo-btn skeuo-btn-brick px-2.5 py-1.5 text-xs"
                      >
                        <X size={13} /> Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={stdForm.nama}
                  onChange={(e) => setStdForm((f) => ({ ...f, nama: e.target.value }))}
                  placeholder="Contoh: Aulia Rahma"
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">NISN</label>
                  <input
                    type="text"
                    value={stdForm.nisn}
                    onChange={(e) => setStdForm((f) => ({ ...f, nisn: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Kelas</label>
                  <input
                    type="text"
                    value={stdForm.kelas}
                    onChange={(e) => setStdForm((f) => ({ ...f, kelas: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Jenis Kelamin</label>
                  <select
                    value={stdForm.jenisKelamin}
                    onChange={(e) => setStdForm((f) => ({ ...f, jenisKelamin: e.target.value }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="">— Pilih —</option>
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Tempat, Tgl Lahir</label>
                  <input
                    type="text"
                    value={stdForm.tempatTanggalLahir}
                    onChange={(e) => setStdForm((f) => ({ ...f, tempatTanggalLahir: e.target.value }))}
                    placeholder="Bandung, 12 Mei 2014"
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">Nama Orang Tua / Wali</label>
                <input
                  type="text"
                  value={stdForm.namaOrangTua}
                  onChange={(e) => setStdForm((f) => ({ ...f, namaOrangTua: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">Alamat</label>
                <input
                  type="text"
                  value={stdForm.alamat}
                  onChange={(e) => setStdForm((f) => ({ ...f, alamat: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#e5dac6]">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Username Login</label>
                  <input
                    type="text"
                    disabled={Boolean(editingStudentId)}
                    value={stdForm.username}
                    onChange={(e) =>
                      setStdForm((f) => ({
                        ...f,
                        username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''),
                      }))
                    }
                    placeholder="aulia6a"
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono disabled:opacity-60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">
                    {editingStudentId ? 'Password Baru' : 'Password Login'}
                  </label>
                  <input
                    type="text"
                    value={stdForm.password}
                    onChange={(e) => setStdForm((f) => ({ ...f, password: e.target.value }))}
                    placeholder={editingStudentId ? 'Kosongkan jika tetap' : 'Min. 4 karakter'}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                    required={!editingStudentId}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">Lencana Cadangan</label>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStdForm((f) => ({ ...f, avatar: key }))}
                      className={`p-0.5 rounded-xl cursor-pointer ${
                        stdForm.avatar === key ? 'ring-2 ring-cobalt ring-offset-2 ring-offset-[#faf5ea]' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <AvatarBadge avatar={key} size="sm" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" disabled={busy} className="skeuo-btn skeuo-btn-cobalt flex-1 py-2.5 text-sm">
                  {editingStudentId ? 'Simpan Perubahan' : 'Tambah Siswa'}
                </button>
                {editingStudentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudentId(null);
                      setStdForm(emptyStudentForm());
                    }}
                    className="skeuo-btn skeuo-btn-cream px-3 py-2.5 text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-7">
            <h2 className="font-display text-xl font-bold text-ink mb-4">
              Daftar Akun Siswa ({data.students.length})
            </h2>
            {data.students.length === 0 ? (
              <div className="skeuo-recessed rounded-2xl p-8 text-center text-sm text-ink-muted">
                Belum ada siswa terdaftar. Tambahkan akun siswa pertama di formulir sebelah kiri.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#d9ccb4] text-xs text-ink-muted">
                      <th className="py-2.5 pr-3 font-bold">Siswa</th>
                      <th className="py-2.5 pr-3 font-bold">Username</th>
                      <th className="py-2.5 pr-3 font-bold text-center">Kelas</th>
                      <th className="py-2.5 pr-3 font-bold text-center">Poin</th>
                      <th className="py-2.5 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ece2cf]">
                    {data.students.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <AvatarBadge avatar={s.avatar} fotoUrl={s.fotoUrl} nama={s.nama} size="sm" />
                            <div>
                              <p className="font-bold text-ink">{s.nama}</p>
                              <p className="text-[11px] text-ink-muted font-mono">
                                NISN: {s.nisn || '-'}{s.fotoUrl ? ' · Foto' : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono font-semibold text-ink">{s.username}</td>
                        <td className="py-3 pr-3 text-center text-ink-muted">{s.kelas}</td>
                        <td className="py-3 pr-3 text-center font-mono font-bold tabular-nums text-cobalt">
                          {s.poin}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Cetak Transkrip PDF Lengkap"
                              onClick={() => {
                                const scores = data.scores.filter((r) => r.studentId === s.id);
                                const rank = data.leaderboard.find((e) => e.studentId === s.id);
                                exportTranskripPdf(data.settings, s, scores, data.objectives, rank);
                              }}
                              className="skeuo-btn skeuo-btn-cream p-2"
                            >
                              <Printer size={14} />
                            </button>
                            <button
                              type="button"
                              title="Edit Siswa"
                              onClick={() => {
                                setEditingStudentId(s.id);
                                setStdForm({
                                  username: s.username,
                                  password: '',
                                  nama: s.nama,
                                  nisn: s.nisn,
                                  kelas: s.kelas,
                                  avatar: s.avatar,
                                  fotoUrl: s.fotoUrl || '',
                                  jenisKelamin: s.jenisKelamin || '',
                                  tempatTanggalLahir: s.tempatTanggalLahir || '',
                                  namaOrangTua: s.namaOrangTua || '',
                                  alamat: s.alamat || '',
                                });
                              }}
                              className="skeuo-btn skeuo-btn-cream p-2"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              title="Hapus Siswa"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: `Hapus akun "${s.nama}"?`,
                                  message: 'Seluruh akun, foto, dan riwayat nilai siswa ini akan dihapus permanen.',
                                  danger: true,
                                  confirmLabel: 'Ya, Hapus',
                                  action: async () => {
                                    const res = await apiFetch<{
                                      students: StudentPublic[];
                                      scores: ScoreRecord[];
                                      leaderboard: LeaderboardEntry[];
                                      sheetStatus: SheetStatus;
                                    }>(`/api/staff/students/${s.id}`, { method: 'DELETE' });
                                    onDataUpdated(res);
                                    showOk(`Akun siswa "${s.nama}" telah dihapus.`);
                                  },
                                })
                              }
                              className="skeuo-btn skeuo-btn-brick p-2"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ============ TAB 4: MAPEL, TP & KKTP ============ */}
      {activeTab === 'tp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-4">
            <h2 className="font-display text-xl font-bold text-ink">
              {editingTpId ? 'Edit TP & KKTP' : 'Tambah TP & KKTP'}
            </h2>
            <form onSubmit={handleSaveTp} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-ink mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  list="mapel-options"
                  value={tpForm.mapel}
                  onChange={(e) => setTpForm((f) => ({ ...f, mapel: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  required
                />
                <datalist id="mapel-options">
                  <option value="Matematika" />
                  <option value="Bahasa Indonesia" />
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Kode TP</label>
                  <input
                    type="text"
                    value={tpForm.kodeTP}
                    onChange={(e) => setTpForm((f) => ({ ...f, kodeTP: e.target.value.toUpperCase() }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">KKM</label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={tpForm.kkm}
                    onChange={(e) => setTpForm((f) => ({ ...f, kkm: Number(e.target.value) }))}
                    className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-ink mb-1">Elemen</label>
                <input
                  type="text"
                  value={tpForm.elemen}
                  onChange={(e) => setTpForm((f) => ({ ...f, elemen: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink mb-1">Tujuan Pembelajaran (TP)</label>
                <textarea
                  rows={3}
                  value={tpForm.tujuanPembelajaran}
                  onChange={(e) => setTpForm((f) => ({ ...f, tujuanPembelajaran: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink mb-1">Kriteria Ketercapaian (KKTP)</label>
                <textarea
                  rows={3}
                  value={tpForm.kktp}
                  onChange={(e) => setTpForm((f) => ({ ...f, kktp: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  required
                />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="skeuo-btn skeuo-btn-leaf flex-1 py-2.5 text-sm">
                  {editingTpId ? 'Simpan Perubahan' : 'Simpan TP & KKTP'}
                </button>
                {editingTpId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTpId(null);
                      setTpForm({ mapel: 'Matematika', kodeTP: '', elemen: '', tujuanPembelajaran: '', kktp: '', kkm: 75 });
                    }}
                    className="skeuo-btn skeuo-btn-cream px-3 py-2.5 text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="skeuo-paper rounded-3xl p-6 lg:col-span-8">
            <h2 className="font-display text-xl font-bold text-ink mb-4">
              Database Mata Pelajaran, TP &amp; KKTP ({data.objectives.length})
            </h2>
            <div className="space-y-3">
              {data.objectives.map((tp) => (
                <article key={tp.id} className="skeuo-paper-flat rounded-2xl p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="font-mono font-bold text-ink">{tp.kodeTP}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-cobalt">{tp.mapel}</span>
                      {tp.elemen && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{tp.elemen}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">KKM {tp.kkm}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-ink">{tp.tujuanPembelajaran}</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      <strong>KKTP:</strong> {tp.kktp}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTpId(tp.id);
                        setTpForm({
                          mapel: tp.mapel,
                          kodeTP: tp.kodeTP,
                          elemen: tp.elemen,
                          tujuanPembelajaran: tp.tujuanPembelajaran,
                          kktp: tp.kktp,
                          kkm: tp.kkm,
                        });
                      }}
                      className="skeuo-btn skeuo-btn-cream p-2"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: `Hapus TP "${tp.kodeTP}"?`,
                          message: 'Data tujuan pembelajaran dan KKTP ini akan dihapus dari database.',
                          danger: true,
                          confirmLabel: 'Ya, Hapus',
                          action: async () => {
                            const res = await apiFetch<{ objectives: ObjectiveTP[]; sheetStatus: SheetStatus }>(
                              `/api/staff/objectives/${tp.id}`,
                              { method: 'DELETE' }
                            );
                            onDataUpdated(res);
                            showOk(`TP "${tp.kodeTP}" telah dihapus.`);
                          },
                        })
                      }
                      className="skeuo-btn skeuo-btn-brick p-2"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ============ TAB 5: BANK SOAL & GAMBAR ============ */}
      {activeTab === 'questions' && (
        <div className="space-y-6">
          <section className="skeuo-paper rounded-3xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">
                {editingQId ? 'Edit Soal, Gambar & Simbol Matematika' : 'Tambah Soal Baru (Gambar & Simbol Matematika)'}
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Simbol akan disisipkan ke kolom aktif: <strong className="text-cobalt">{activeFieldLabel[activeMathField]}</strong>
              </p>
            </div>

            <MathToolbar onInsert={handleInsertMath} />

            <form onSubmit={handleSaveQuestion} className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-ink mb-1">Mata Pelajaran</label>
                <select
                  value={qForm.mapel}
                  onChange={(e) => setQForm((f) => ({ ...f, mapel: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  {uniqueSubjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-ink mb-1">Kode TP</label>
                <select
                  value={qForm.kodeTP}
                  onChange={(e) => setQForm((f) => ({ ...f, kodeTP: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                >
                  {data.objectives.map((o) => (
                    <option key={o.id} value={o.kodeTP}>{o.kodeTP} ({o.mapel})</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-ink mb-1">Tingkat</label>
                <select
                  value={qForm.tingkat}
                  onChange={(e) => setQForm((f) => ({ ...f, tingkat: e.target.value as DifficultyLevel }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="Mudah">Mudah</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Sulit">Sulit</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-ink mb-1">Kunci Jawaban</label>
                <select
                  value={qForm.jawabanBenar}
                  onChange={(e) => setQForm((f) => ({ ...f, jawabanBenar: e.target.value as OptionKey }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                >
                  {(['A', 'B', 'C', 'D'] as OptionKey[]).map((k) => (
                    <option key={k} value={k}>Pilihan {k}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-12">
                <label className="block text-xs font-bold text-ink mb-1">Teks Bacaan / Stimulus (Opsional)</label>
                <textarea
                  rows={2}
                  value={qForm.stimulasiTeks}
                  onFocus={() => setActiveMathField('stimulasiTeks')}
                  onChange={(e) => setQForm((f) => ({ ...f, stimulasiTeks: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-12">
                <label className="block text-xs font-bold text-ink mb-1">Pertanyaan</label>
                <textarea
                  rows={2}
                  value={qForm.pertanyaan}
                  onFocus={() => setActiveMathField('pertanyaan')}
                  onChange={(e) => setQForm((f) => ({ ...f, pertanyaan: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="md:col-span-12 skeuo-recessed rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">Gambar Soal (Opsional)</span>
                  <div className="flex items-center gap-2">
                    <label className="skeuo-btn skeuo-btn-cream px-3 py-1.5 text-xs cursor-pointer">
                      <ImagePlus size={14} />
                      <span>{uploadingQImg === 'gambarSoal' ? 'Mengompres...' : 'Unggah Gambar Soal'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleQuestionImageFile('gambarSoal', e)}
                        className="sr-only"
                        disabled={uploadingQImg === 'gambarSoal'}
                      />
                    </label>
                    {qForm.gambarSoal && (
                      <button
                        type="button"
                        onClick={() => setQForm((f) => ({ ...f, gambarSoal: '' }))}
                        className="skeuo-btn skeuo-btn-brick px-2.5 py-1.5 text-xs"
                      >
                        <X size={13} /> Hapus
                      </button>
                    )}
                  </div>
                </div>
                {isSafeImageSrc(qForm.gambarSoal) && (
                  <img
                    src={qForm.gambarSoal}
                    alt="Pratinjau gambar soal"
                    referrerPolicy="no-referrer"
                    className="max-h-40 rounded-xl border border-[#c9bba2] bg-white p-1 object-contain"
                  />
                )}
              </div>

              {(['A', 'B', 'C', 'D'] as OptionKey[]).map((key) => {
                const imgField = `gambarOpsi${key}` as
                  | 'gambarOpsiA'
                  | 'gambarOpsiB'
                  | 'gambarOpsiC'
                  | 'gambarOpsiD';
                const textField = `opsi${key}` as 'opsiA' | 'opsiB' | 'opsiC' | 'opsiD';
                return (
                  <div key={key} className="md:col-span-6 skeuo-paper-flat rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-ink">Opsi {key}</label>
                      <div className="flex items-center gap-1.5">
                        <label className="skeuo-btn skeuo-btn-cream px-2 py-1 text-[11px] cursor-pointer">
                          <ImagePlus size={12} />
                          <span>{uploadingQImg === imgField ? '...' : 'Gambar'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => handleQuestionImageFile(imgField, e)}
                            className="sr-only"
                            disabled={uploadingQImg === imgField}
                          />
                        </label>
                        {qForm[imgField] && (
                          <button
                            type="button"
                            onClick={() => setQForm((f) => ({ ...f, [imgField]: '' }))}
                            className="skeuo-btn skeuo-btn-brick p-1"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={qForm[textField]}
                      onFocus={() => setActiveMathField(textField)}
                      onChange={(e) => setQForm((f) => ({ ...f, [textField]: e.target.value }))}
                      className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                      required
                    />
                    {isSafeImageSrc(qForm[imgField]) && (
                      <img
                        src={qForm[imgField]}
                        alt={`Pratinjau gambar opsi ${key}`}
                        referrerPolicy="no-referrer"
                        className="max-h-24 rounded-lg border border-[#d6c8b0] bg-white p-1 object-contain"
                      />
                    )}
                  </div>
                );
              })}

              <div className="md:col-span-12">
                <label className="block text-xs font-bold text-ink mb-1">Pembahasan Lengkap</label>
                <textarea
                  rows={3}
                  value={qForm.pembahasan}
                  onFocus={() => setActiveMathField('pembahasan')}
                  onChange={(e) => setQForm((f) => ({ ...f, pembahasan: e.target.value }))}
                  className="skeuo-input w-full rounded-xl px-3 py-2 text-sm"
                  required
                />
              </div>

              {(qForm.pertanyaan || qForm.gambarSoal || qForm.opsiA) && (
                <div className="md:col-span-12 rounded-2xl border border-[#b9d4ee] bg-[#f4f9fe] p-4 space-y-2">
                  <p className="text-xs font-bold text-cobalt">Pratinjau Tampilan Soal</p>
                  {qForm.stimulasiTeks && (
                    <p className="text-xs text-ink-muted"><MathText text={qForm.stimulasiTeks} /></p>
                  )}
                  <p className="text-sm font-bold text-ink"><MathText text={qForm.pertanyaan} /></p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-ink">
                    {(['A', 'B', 'C', 'D'] as OptionKey[]).map((k) => {
                      const val = qForm[`opsi${k}` as const];
                      if (!val) return null;
                      return (
                        <div key={k} className="flex items-center gap-1.5">
                          <span className="font-mono font-bold">{k}.</span>
                          <MathText text={val} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="md:col-span-12 flex gap-2">
                <button type="submit" disabled={busy} className="skeuo-btn skeuo-btn-cobalt px-5 py-2.5 text-sm">
                  {editingQId ? 'Simpan Perubahan Soal' : 'Tambah Soal'}
                </button>
                {editingQId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQId(null);
                      setQForm(emptyQuestionForm());
                    }}
                    className="skeuo-btn skeuo-btn-cream px-4 py-2.5 text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="skeuo-paper rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-ink">
                Daftar Bank Soal ({filteredQuestions.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="text"
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    placeholder="Cari soal atau TP..."
                    className="skeuo-input rounded-xl pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={qFilterMapel}
                  onChange={(e) => setQFilterMapel(e.target.value)}
                  className="skeuo-input rounded-xl px-3 py-1.5 text-xs"
                >
                  <option value="Semua">Semua Mapel</option>
                  {uniqueSubjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredQuestions.map((q) => (
                <article key={q.id} className="skeuo-paper-flat rounded-2xl p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="font-semibold text-cobalt">{q.mapel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{q.kodeTP}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.tingkat}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-bold text-leaf">Kunci: {q.jawabanBenar}</span>
                      {q.gambarSoal && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Bergambar</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-ink"><MathText text={q.pertanyaan} /></p>
                    <p className="mt-1 text-xs text-ink-muted line-clamp-2"><MathText text={q.pembahasan} /></p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQId(q.id);
                        setQForm({
                          mapel: q.mapel,
                          kodeTP: q.kodeTP,
                          tingkat: q.tingkat,
                          stimulasiTeks: q.stimulasiTeks,
                          pertanyaan: q.pertanyaan,
                          opsiA: q.opsiA,
                          opsiB: q.opsiB,
                          opsiC: q.opsiC,
                          opsiD: q.opsiD,
                          jawabanBenar: q.jawabanBenar,
                          pembahasan: q.pembahasan,
                          gambarSoal: q.gambarSoal || '',
                          gambarOpsiA: q.gambarOpsiA || '',
                          gambarOpsiB: q.gambarOpsiB || '',
                          gambarOpsiC: q.gambarOpsiC || '',
                          gambarOpsiD: q.gambarOpsiD || '',
                        });
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="skeuo-btn skeuo-btn-cream p-2"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: 'Hapus Soal Ini?',
                          message: `Soal "${q.pertanyaan.slice(0, 60)}..." akan dihapus.`,
                          danger: true,
                          confirmLabel: 'Ya, Hapus',
                          action: async () => {
                            const res = await apiFetch<{ questions: Question[]; sheetStatus: SheetStatus }>(
                              `/api/staff/questions/${q.id}`,
                              { method: 'DELETE' }
                            );
                            onDataUpdated(res);
                            showOk('Soal telah dihapus.');
                          },
                        })
                      }
                      className="skeuo-btn skeuo-btn-brick p-2"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ============ TAB 6: GOOGLE SHEETS SYNC ============ */}
      {activeTab === 'sheets' && (
        <div className="space-y-6">
          <section className="skeuo-paper rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-xl font-bold text-ink">
                {googleConnected ? 'Akun Google Sheets Terhubung' : 'Hubungkan Akun Google Sheets'}
              </h2>
              <p className="text-sm text-ink-muted mt-1">
                {googleConnected ? (
                  <>
                    Terhubung sebagai <strong className="text-ink">{googleEmail || data.sheetStatus.connectedByEmail || 'Akun Google'}</strong>.
                    Jika muncul kendala izin atau ingin ganti akun Google, klik tombol di samping dan pastikan izin{' '}
                    <strong>Google Sheets</strong> dicentang.
                  </>
                ) : (
                  <>
                    Login aplikasi tetap menggunakan <strong>username &amp; password</strong>. Hubungkan Google Sheets
                    di sini hanya saat Anda ingin mencadangkan atau menyinkronkan database (Users, Siswa, Nilai,
                    Mapel_TP_KKTP, BankSoal, Pengaturan) ke spreadsheet Anda. Pastikan Anda mencentang izin{' '}
                    <strong>Google Sheets</strong> pada jendela pop-up Google.
                  </>
                )}
              </p>
            </div>
            {googleConnected ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleConnectGoogleClick}
                className="skeuo-btn skeuo-btn-cream px-4 py-2.5 text-xs shrink-0"
              >
                <RefreshCw size={15} />
                <span>Hubungkan Ulang / Ganti Akun</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleConnectGoogleClick}
                className="gsi-material-button shrink-0"
              >
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                </svg>
                <span>Sign in with Google</span>
              </button>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="skeuo-paper rounded-3xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-ink">Buat Spreadsheet Database Baru</h2>
              <p className="text-sm text-ink-muted">
                Otomatis membuat 6 tab terstruktur termasuk tab <span className="font-mono">Users</span>, logo sekolah,
                foto siswa, TP/KKTP, dan bank soal.
              </p>
              <form onSubmit={handleCreateSheet} className="space-y-3">
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  className="skeuo-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                  required
                />
                <button
                  type="submit"
                  disabled={busy || !googleConnected}
                  className="skeuo-btn skeuo-btn-leaf w-full py-3 text-sm"
                >
                  <Plus size={17} />
                  <span>{busy ? 'Membuat Google Sheet...' : 'Buat Google Sheets Sekarang'}</span>
                </button>
              </form>
            </section>

            <section className="skeuo-paper rounded-3xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-ink">Hubungkan Spreadsheet yang Ada</h2>
              <p className="text-sm text-ink-muted">
                Tempel URL atau ID Google Sheets Anda untuk memuat ulang seluruh akun user, siswa, foto, dan nilai.
              </p>
              <form onSubmit={handleConnectSheet} className="space-y-3">
                <input
                  type="text"
                  value={connectUrl}
                  onChange={(e) => setConnectUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="skeuo-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                  required
                />
                <button
                  type="submit"
                  disabled={busy || !googleConnected}
                  className="skeuo-btn skeuo-btn-cobalt w-full py-3 text-sm"
                >
                  <FileSpreadsheet size={17} />
                  <span>{busy ? 'Menghubungkan...' : 'Hubungkan & Muat Data'}</span>
                </button>
              </form>

              {data.sheetStatus.connected && data.sheetStatus.spreadsheetUrl && (
                <div className="skeuo-recessed rounded-2xl p-4 space-y-2 text-xs">
                  <p className="font-bold text-leaf flex items-center gap-1.5">
                    <CheckCircle2 size={15} /> Terhubung ke: {data.sheetStatus.spreadsheetTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href={data.sheetStatus.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-cobalt hover:underline"
                    >
                      Buka di Google Sheets <ExternalLink size={13} />
                    </a>
                    <button type="button" onClick={onRefresh} className="font-bold text-ink hover:underline cursor-pointer">
                      Muat Ulang Status
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        danger={confirmState?.danger}
        confirmLabel={confirmState?.confirmLabel || 'Ya, Lanjutkan'}
        busy={busy}
        onConfirm={async () => {
          if (!confirmState) return;
          setBusy(true);
          try {
            await confirmState.action();
          } catch (err) {
            showErr(err);
          } finally {
            setBusy(false);
            setConfirmState(null);
          }
        }}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
