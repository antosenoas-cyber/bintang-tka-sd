import { useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Feather,
  Flame,
  Shield,
  Star,
  Sun,
} from 'lucide-react';
import { isSafeImageSrc } from '../lib/imageUtils.ts';

const AVATAR_CONFIG: Record<string, { label: string; bg: string; fg: string; Icon: typeof Star }> = {
  star: { label: 'Bintang', bg: 'from-[#f6c453] to-[#c97a12]', fg: 'text-[#3a2204]', Icon: Star },
  book: { label: 'Buku', bg: 'from-[#4d93e2] to-[#1d63b8]', fg: 'text-white', Icon: BookOpen },
  leaf: { label: 'Daun', bg: 'from-[#3fb07a] to-[#1f754c]', fg: 'text-white', Icon: Feather },
  flame: { label: 'Semangat', bg: 'from-[#e56d57] to-[#b53d2c]', fg: 'text-white', Icon: Flame },
  compass: { label: 'Penjelajah', bg: 'from-[#45a0b5] to-[#1e6a7c]', fg: 'text-white', Icon: Compass },
  shield: { label: 'Pelindung', bg: 'from-[#7a6d5d] to-[#4f463c]', fg: 'text-white', Icon: Shield },
  sun: { label: 'Mentari', bg: 'from-[#f3b046] to-[#cf770d]', fg: 'text-[#3a2002]', Icon: Sun },
  award: { label: 'Juara', bg: 'from-[#e39b38] to-[#a9610b]', fg: 'text-white', Icon: Award },
};

export const AVATAR_KEYS = Object.keys(AVATAR_CONFIG);

export function AvatarBadge({
  avatar,
  fotoUrl,
  nama,
  size = 'md',
}: {
  avatar: string;
  fotoUrl?: string;
  nama?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const cfg = AVATAR_CONFIG[avatar] || AVATAR_CONFIG.star;
  const Icon = cfg.Icon;
  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'xl'
        ? 'w-20 h-20 rounded-2xl'
        : size === 'lg'
          ? 'w-14 h-14 rounded-2xl'
          : 'w-11 h-11 rounded-xl';
  const iconSize = size === 'sm' ? 18 : size === 'xl' ? 36 : size === 'lg' ? 28 : 22;

  const validFoto = !imgFailed && isSafeImageSrc(fotoUrl);

  if (validFoto) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden bg-[#efe7d8] border-2 border-[#c8b99f] shadow-[0_2px_0_rgba(43,36,29,0.22)]`}
      >
        <img
          src={fotoUrl}
          alt={nama ? `Foto ${nama}` : 'Foto siswa'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} bg-gradient-to-b ${cfg.bg} ${cfg.fg} flex items-center justify-center shrink-0 border border-black/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_0_rgba(43,36,29,0.2)]`}
      aria-label={nama ? `Lencana ${nama}` : cfg.label}
    >
      <Icon size={iconSize} strokeWidth={2.2} />
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="skeuo-paper w-full max-w-md rounded-2xl p-6">
        <h3 id="confirm-dialog-title" className="font-display text-xl font-bold text-ink">
          {title}
        </h3>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">{message}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="skeuo-btn skeuo-btn-cream px-4 py-2 text-sm"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`skeuo-btn ${danger ? 'skeuo-btn-brick' : 'skeuo-btn-cobalt'} px-4 py-2 text-sm`}
          >
            {busy ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
