import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  School,
  ShieldCheck,
  User,
} from 'lucide-react';
import { isSafeImageSrc } from '../lib/imageUtils.ts';

interface AuthGateProps {
  needsBootstrap: boolean;
  sheetConnected: boolean;
  schoolName: string;
  logoUrl?: string;
  userCount: number;
  studentCount: number;
  questionCount: number;
  onLogin: (username: string, password: string) => Promise<void>;
  onBootstrapAdmin: (payload: {
    namaSekolah: string;
    nama: string;
    nip: string;
    username: string;
    password: string;
  }) => Promise<void>;
}

export function AuthGate({
  needsBootstrap,
  sheetConnected,
  schoolName,
  logoUrl,
  userCount,
  studentCount,
  questionCount,
  onLogin,
  onBootstrapAdmin,
}: AuthGateProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [namaSekolah, setNamaSekolah] = useState(schoolName || '');
  const [nama, setNama] = useState('');
  const [nip, setNip] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (schoolName && !namaSekolah) {
      setNamaSekolah(schoolName);
    }
  }, [schoolName, namaSekolah]);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!username.trim() || !password) {
      setFormError('Masukkan username dan password Anda.');
      return;
    }
    setSubmitting(true);
    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const cleanPass = password.trim();
    if (!namaSekolah.trim()) {
      setFormError('Nama sekolah wajib diisi.');
      return;
    }
    if (!nama.trim()) {
      setFormError('Nama lengkap admin wajib diisi.');
      return;
    }
    if (cleanUser.length < 3) {
      setFormError('Username admin minimal 3 karakter (huruf kecil, angka, titik, atau garis bawah).');
      return;
    }
    if (cleanPass.length < 5) {
      setFormError('Password admin minimal 5 karakter (tidak termasuk spasi di awal/akhir).');
      return;
    }
    setSubmitting(true);
    try {
      await onBootstrapAdmin({
        namaSekolah: namaSekolah.trim(),
        nama: nama.trim(),
        nip: nip.trim(),
        username: cleanUser,
        password: cleanPass,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat akun admin awal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="skeuo-desk min-h-screen flex flex-col">
      <header className="skeuo-wood-bar px-6 py-3.5 text-[#fff6e8]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            {isSafeImageSrc(logoUrl) && (
              <img
                src={logoUrl}
                alt={`Logo ${schoolName}`}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg bg-white p-0.5 object-contain border border-[#d8b989]"
              />
            )}
            <span className="font-display text-xl font-bold tracking-tight">Si Mul TKA</span>
          </div>
          <span className="hidden sm:inline text-xs font-medium text-[#f2dfc4] truncate">
            {schoolName}
          </span>
          <span className="text-xs font-semibold text-[#f5d89e] whitespace-nowrap shrink-0">
            {needsBootstrap ? 'Pengaturan Awal' : 'Masuk Sistem'}
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 md:px-6 md:py-12">
        <div className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Left Hero Visual */}
          <section className="skeuo-paper relative flex flex-col overflow-hidden rounded-3xl lg:col-span-7">
            <div className="relative h-64 w-full overflow-hidden bg-[#d8cbb5] sm:h-80 lg:h-full lg:min-h-[480px]">
              <img
                src="/src/assets/images/hero_study_desk_1797636560478.jpg"
                alt="Meja belajar siswa SD dengan buku catatan, penggaris kayu, sempoa, dan buku pelajaran"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#241b12]/90 via-[#241b12]/44 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 text-[#fffaf0]">
                <p className="text-xs font-semibold tracking-wide text-[#f2d29b]">
                  {schoolName}
                </p>
                <h1 className="mt-1.5 max-w-xl font-display text-3xl font-bold leading-tight text-balance sm:text-4xl">
                  Belajar TKA Jadi Seru, Terarah, dan Terukur
                </h1>
                <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[#f3e8d6]">
                  Platform latihan TKA SD untuk Admin, Guru, dan Siswa dengan login username &amp; password tanpa
                  verifikasi email, bank soal bergambar &amp; simbol matematika, Google Sheets, serta cetak PDF otomatis.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#eddab8] tabular-nums">
                  <span>{questionCount} soal tersedia</span>
                  <span aria-hidden="true">·</span>
                  <span>{userCount} user pengelola</span>
                  <span aria-hidden="true">·</span>
                  <span>{studentCount} siswa terdaftar</span>
                  <span aria-hidden="true">·</span>
                  <span>{sheetConnected ? 'Google Sheets terhubung' : 'Siap sinkron Google Sheets'}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Right Tactile Login / First-Run Setup Card */}
          <section className="skeuo-paper flex flex-col justify-between rounded-3xl p-6 sm:p-8 lg:col-span-5">
            {needsBootstrap ? (
              <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-[#339a68] to-[#217a4f] text-white flex items-center justify-center shrink-0 border border-[#165536] shadow-[0_2px_0_#165536]">
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-ink leading-tight">
                      Buat Akun Admin Pertama
                    </h2>
                    <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                      Siapkan akun administrator pertama untuk mengelola data sekolah, logo, user guru, dan siswa.
                    </p>
                  </div>
                </div>

                {formError && (
                  <div className="rounded-xl border border-[#d79488] bg-[#fcebe8] p-3 text-xs font-medium text-[#7e2216] flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Nama Sekolah</label>
                  <div className="relative">
                    <School size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input
                      type="text"
                      value={namaSekolah}
                      onChange={(e) => setNamaSekolah(e.target.value)}
                      placeholder="Contoh: SD Negeri 1 Nusantara"
                      className="skeuo-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Nama Lengkap Admin</label>
                  <input
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Budi Santoso, S.Pd."
                    className="skeuo-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink mb-1">NIP (Opsional)</label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="198501012010011001"
                    className="skeuo-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">Username Admin</label>
                    <input
                      type="text"
                      autoComplete="username"
                      minLength={3}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                      placeholder="admin"
                      className="skeuo-input w-full rounded-xl px-3.5 py-2.5 text-sm font-mono"
                      required
                    />
                    <p className="mt-1 text-[11px] text-ink-muted">Min. 3 karakter: huruf, angka, titik, _ atau -</p>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink mb-1">Password Admin</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={5}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 5 karakter"
                        className="skeuo-input w-full rounded-xl pl-3.5 pr-9 py-2.5 text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="skeuo-btn skeuo-btn-leaf w-full py-3 text-sm mt-2"
                >
                  <ShieldCheck size={17} />
                  <span>{submitting ? 'Membuat Akun Admin...' : 'Simpan & Masuk ke Si Mul TKA'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-ink">Masuk Si Mul TKA</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    Gunakan <strong>username</strong> dan <strong>password</strong> akun Admin, Guru, atau Siswa.
                    Tidak memerlukan verifikasi email.
                  </p>
                </div>

                {formError && (
                  <div className="rounded-xl border border-[#d79488] bg-[#fcebe8] p-3 text-xs font-medium text-[#7e2216] flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="login-username" className="block text-xs font-bold text-ink mb-1.5">
                    Username
                  </label>
                  <div className="relative">
                    <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username"
                      className="skeuo-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-bold text-ink mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password"
                      className="skeuo-input w-full rounded-xl pl-10 pr-4 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="skeuo-btn skeuo-btn-cobalt w-full py-3 text-sm mt-2"
                >
                  <Lock size={16} />
                  <span>{submitting ? 'Memeriksa akun...' : 'Masuk'}</span>
                </button>
              </form>
            )}

            <div className="mt-6 border-t border-[#e2d6c0] pt-4 text-xs text-ink-muted flex items-center justify-between gap-2">
              <span>Login: Username &amp; Password</span>
              <span>Admin · Guru · Siswa</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
