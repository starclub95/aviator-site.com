export function formatInrFromCents(cents: number, showDecimals = true): string {
  const inr = (Number.isFinite(cents) ? cents : 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(inr);
}

export function formatInr(amount: number, showDecimals = true): string {
  const val = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(val);
}

export function formatMultiplier(mult: number): string {
  const val = Number.isFinite(mult) && mult >= 1 ? mult : 1;
  return `${val.toFixed(2)}x`;
}

export function getMultiplierChipClass(mult: number): string {
  if (mult >= 10) {
    return 'text-[#ec4899] bg-[#2a1728] border-[#ec4899]/25';
  }
  if (mult >= 2) {
    return 'text-[#a855f7] bg-[#211a2e] border-[#a855f7]/25';
  }
  return 'text-[#38bdf8] bg-[#16212e] border-[#38bdf8]/25';
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function compressImageToDataUrl(file: File, maxWidth = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Please upload a PNG, JPG, or WEBP image.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(1, img.width));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = file.type === 'image/png' ? 'image/jpeg' : file.type;
        resolve(canvas.toDataURL(outputMime, quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const SUPPORT_TELEGRAM_URL = 'https://t.me/CustomersHelpCare';
