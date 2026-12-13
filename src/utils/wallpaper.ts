import type { WallpaperPreset, WallpaperSettings } from '../types/translation';

export const WALLPAPER_META_KEY = 'kotonoha.wallpaper.meta.v1';
const WALLPAPER_DB_NAME = 'kotonoha-wallpaper-db';
const WALLPAPER_STORE_NAME = 'assets';
const WALLPAPER_IMAGE_KEY = 'custom-wallpaper';

export const DEFAULT_WALLPAPER_SETTINGS: WallpaperSettings = {
  preset: 'twilight',
  customDataUrl: null,
  customFileName: null,
  blurPx: 6,
  overlayOpacity: 62,
  surfaceOpacity: 55,
  surfaceBlurPx: 12,
};

export const WALLPAPER_PRESETS: ReadonlyArray<{
  id: Exclude<WallpaperPreset, 'custom'>;
  label: string;
  description: string;
}> = [
  { id: 'none', label: 'Clean Canvas', description: 'Pure archival Paper or Night surface' },
  { id: 'washi', label: 'Washi Mist', description: 'Soft layered indigo & mineral wash' },
  { id: 'twilight', label: 'Kyoto Dusk', description: 'Deep dusk gradient for calm reading' },
  { id: 'matcha', label: 'Matcha Calm', description: 'Subtle sage & cedar tonal field' },
];

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension = 1920,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: maxDimension, height: maxDimension };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width, height };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function openWallpaperDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(WALLPAPER_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WALLPAPER_STORE_NAME)) {
        db.createObjectStore(WALLPAPER_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open wallpaper DB'));
  });
}

export async function saveCustomWallpaperBlob(dataUrl: string | null): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openWallpaperDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WALLPAPER_STORE_NAME, 'readwrite');
      const store = tx.objectStore(WALLPAPER_STORE_NAME);
      if (dataUrl) {
        store.put(dataUrl, WALLPAPER_IMAGE_KEY);
      } else {
        store.delete(WALLPAPER_IMAGE_KEY);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Best-effort fallback to localStorage if IndexedDB is blocked
    try {
      if (dataUrl) {
        window.localStorage.setItem('kotonoha.wallpaper.img_fallback.v1', dataUrl);
      } else {
        window.localStorage.removeItem('kotonoha.wallpaper.img_fallback.v1');
      }
    } catch {
      // Ignore storage quota overflow
    }
  }
}

export async function loadCustomWallpaperBlob(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const db = await openWallpaperDb();
    const result = await new Promise<string | null>((resolve) => {
      const tx = db.transaction(WALLPAPER_STORE_NAME, 'readonly');
      const store = tx.objectStore(WALLPAPER_STORE_NAME);
      const req = store.get(WALLPAPER_IMAGE_KEY);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
    db.close();
    if (result) return result;
  } catch {
    // Fall through to localStorage check
  }
  try {
    return window.localStorage.getItem('kotonoha.wallpaper.img_fallback.v1');
  } catch {
    return null;
  }
}

export function loadWallpaperSettingsMeta(): WallpaperSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_WALLPAPER_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(WALLPAPER_META_KEY);
    if (!raw) return DEFAULT_WALLPAPER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WallpaperSettings>;
    const preset: WallpaperPreset =
      parsed.preset === 'washi' ||
      parsed.preset === 'twilight' ||
      parsed.preset === 'matcha' ||
      parsed.preset === 'custom'
        ? parsed.preset
        : 'none';
    return {
      preset,
      customDataUrl: null,
      customFileName: typeof parsed.customFileName === 'string' ? parsed.customFileName : null,
      blurPx:
        typeof parsed.blurPx === 'number'
          ? Math.max(0, Math.min(24, parsed.blurPx))
          : DEFAULT_WALLPAPER_SETTINGS.blurPx,
      overlayOpacity:
        typeof parsed.overlayOpacity === 'number'
          ? Math.max(15, Math.min(94, parsed.overlayOpacity))
          : DEFAULT_WALLPAPER_SETTINGS.overlayOpacity,
      surfaceOpacity:
        typeof parsed.surfaceOpacity === 'number'
          ? Math.max(25, Math.min(100, parsed.surfaceOpacity))
          : DEFAULT_WALLPAPER_SETTINGS.surfaceOpacity,
      surfaceBlurPx:
        typeof parsed.surfaceBlurPx === 'number'
          ? Math.max(0, Math.min(24, parsed.surfaceBlurPx))
          : DEFAULT_WALLPAPER_SETTINGS.surfaceBlurPx,
    };
  } catch {
    return DEFAULT_WALLPAPER_SETTINGS;
  }
}

export function saveWallpaperSettingsMeta(settings: WallpaperSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      WALLPAPER_META_KEY,
      JSON.stringify({
        preset: settings.preset,
        customFileName: settings.customFileName,
        blurPx: settings.blurPx,
        overlayOpacity: settings.overlayOpacity,
        surfaceOpacity: settings.surfaceOpacity,
        surfaceBlurPx: settings.surfaceBlurPx,
      }),
    );
  } catch {
    // Ignore storage errors
  }
}

export async function optimizeWallpaperImageFile(
  file: File,
): Promise<{ dataUrl: string; fileName: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP, or GIF).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return { dataUrl: rawDataUrl, fileName: file.name };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.src = rawDataUrl;
  });

  const { width, height } = computeScaledDimensions(img.naturalWidth, img.naturalHeight, 1920);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: rawDataUrl, fileName: file.name };
  }

  ctx.drawImage(img, 0, 0, width, height);
  const webpDataUrl = canvas.toDataURL('image/webp', 0.86);
  const dataUrl = webpDataUrl.startsWith('data:image/webp')
    ? webpDataUrl
    : canvas.toDataURL('image/jpeg', 0.86);

  return {
    dataUrl,
    fileName: file.name,
  };
}
