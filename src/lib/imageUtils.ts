export const MAX_SHEET_IMAGE_CHARS = 47000;

export function isSafeImageSrc(src: string | undefined | null): boolean {
  if (!src) return false;
  const s = src.trim();
  if (!s) return false;
  if (s.startsWith('https://')) return true;
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) &&
    s.length <= MAX_SHEET_IMAGE_CHARS
  ) {
    return true;
  }
  return false;
}

/**
 * Compresses an uploaded image file to JPEG data URL that fits safely inside
 * a single Google Sheets cell (<= 50,000 characters).
 */
export function compressImageForSheet(
  file: File,
  options: { maxWidth: number; maxHeight: number; squareCrop?: boolean }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      reject(new Error('Format gambar harus JPG, PNG, atau WebP.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Ukuran file maksimal 10 MB sebelum dikompresi.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar rusak atau tidak didukung.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }

        let targetW = options.maxWidth;
        let targetH = options.maxHeight;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (options.squareCrop) {
          const side = Math.min(img.width, img.height);
          sx = Math.round((img.width - side) / 2);
          sy = Math.round((img.height - side) / 2);
          sw = side;
          sh = side;
          targetW = Math.min(options.maxWidth, side);
          targetH = targetW;
        } else {
          const ratio = Math.min(options.maxWidth / img.width, options.maxHeight / img.height, 1);
          targetW = Math.max(1, Math.round(img.width * ratio));
          targetH = Math.max(1, Math.round(img.height * ratio));
        }

        canvas.width = targetW;
        canvas.height = targetH;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

        // Iteratively reduce quality until comfortably under Google Sheets cell limit
        const qualities = [0.78, 0.66, 0.54, 0.42, 0.32];
        for (const q of qualities) {
          const dataUrl = canvas.toDataURL('image/jpeg', q);
          if (dataUrl.length <= MAX_SHEET_IMAGE_CHARS) {
            resolve(dataUrl);
            return;
          }
        }

        // Last resort: downscale by 60% and retry
        canvas.width = Math.max(64, Math.round(targetW * 0.6));
        canvas.height = Math.max(64, Math.round(targetH * 0.6));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        const fallback = canvas.toDataURL('image/jpeg', 0.45);
        if (fallback.length <= MAX_SHEET_IMAGE_CHARS) {
          resolve(fallback);
          return;
        }
        reject(new Error('Gambar terlalu detail untuk disimpan ke sel Google Sheets. Gunakan gambar lebih sederhana atau tempel URL gambar https://.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
