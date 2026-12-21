import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.setCustomParameters({ prompt: 'select_account consent' });

let isSigningIn = false;
// Access token is cached strictly in memory (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

function mapGoogleAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : '';
  switch (code) {
    case 'auth/popup-blocked':
      return new Error('Pop-up masuk Google diblokir browser. Izinkan pop-up untuk situs ini lalu coba lagi.');
    case 'auth/popup-closed-by-user':
      return new Error('Jendela masuk Google ditutup sebelum selesai. Klik Sign in with Google lalu izinkan akses Google Sheets.');
    case 'auth/cancelled-popup-request':
      return new Error('Permintaan masuk Google dibatalkan karena ada pop-up lain. Coba klik sekali lagi.');
    case 'auth/unauthorized-domain':
      return new Error('Domain aplikasi ini belum diizinkan pada pengaturan otentikasi Google.');
    case 'auth/operation-not-allowed':
      return new Error('Login Google belum aktif pada konfigurasi proyek.');
    case 'auth/network-request-failed':
      return new Error('Koneksi ke Google gagal. Periksa jaringan internet Anda lalu coba lagi.');
    default:
      return new Error(msg || 'Gagal menghubungkan akun Google. Silakan coba lagi.');
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Tidak memperoleh izin akses Google Sheets. Pastikan Anda mencentang izin Google Sheets saat masuk.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    throw mapGoogleAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logoutGoogle = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};
