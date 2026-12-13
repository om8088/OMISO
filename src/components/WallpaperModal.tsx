import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import type { WallpaperPreset, WallpaperSettings } from '../types/translation';
import { WALLPAPER_PRESETS, optimizeWallpaperImageFile } from '../utils/wallpaper';

interface WallpaperModalProps {
  isOpen: boolean;
  settings: WallpaperSettings;
  onClose: () => void;
  onUpdateSettings: (next: WallpaperSettings) => void;
  onSetCustomImage: (dataUrl: string, fileName: string) => void;
  onClearCustomImage: () => void;
}

const BLUR_STEPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Sharp', value: 0 },
  { label: 'Soft', value: 6 },
  { label: 'Medium', value: 12 },
  { label: 'Deep', value: 20 },
];

const SCRIM_STEPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Light', value: 40 },
  { label: 'Balanced', value: 62 },
  { label: 'Rich', value: 78 },
  { label: 'Heavy', value: 90 },
];

const SURFACE_OPACITY_STEPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Sheer', value: 35 },
  { label: 'Translucent', value: 55 },
  { label: 'Frosted', value: 75 },
  { label: 'Solid', value: 95 },
];

const SURFACE_BLUR_STEPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Off', value: 0 },
  { label: 'Soft', value: 6 },
  { label: 'Medium', value: 12 },
  { label: 'Strong', value: 24 },
];

export function WallpaperModal({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
  onSetCustomImage,
  onClearCustomImage,
}: WallpaperModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setIsProcessing(true);
    try {
      const optimized = await optimizeWallpaperImageFile(file);
      onSetCustomImage(optimized.dataUrl, optimized.fileName);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to load the selected image.',
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const selectPreset = (preset: Exclude<WallpaperPreset, 'custom'>) => {
    onUpdateSettings({
      ...settings,
      preset,
    });
  };

  const hasBackdrop = settings.preset !== 'none' || Boolean(settings.customDataUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallpaper-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#e4e0d5] bg-[#fcfbf8]/95 shadow-xl backdrop-blur-md dark:border-white/15 dark:bg-[#0d1016]/92">
        <div className="flex items-center justify-between border-b border-[#ece8df] px-6 py-4 dark:border-white/10">
          <div>
            <h2
              id="wallpaper-modal-title"
              className="font-display text-lg font-semibold text-[#1d1c19] dark:text-[#ebe9e2]"
            >
              Wallpaper &amp; Translucent Boxes
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
              Upload a PC wallpaper and tune dark box translucency and glass blur.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallpaper customization"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-[#efece4] hover:text-[#1d1c19] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Upload from PC */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-stone-600 dark:text-zinc-400">
              Custom Wallpaper from PC
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Upload wallpaper image from computer"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              className="sr-only"
            />

            <div className="flex flex-col gap-3 rounded-xl border border-dashed border-[#d8d3c6] bg-[#f6f4ef]/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/15 dark:bg-black/35">
              <div className="flex min-w-0 items-center gap-3">
                {settings.customDataUrl ? (
                  <img
                    src={settings.customDataUrl}
                    alt="Current custom wallpaper preview"
                    className="h-12 w-16 shrink-0 rounded-lg border border-[#e4e0d5] object-cover dark:border-white/15"
                  />
                ) : (
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-[#e4e0d5] bg-[#fcfbf8] text-stone-400 dark:border-white/12 dark:bg-black/50 dark:text-zinc-500">
                    <ImagePlus className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                    {settings.customFileName || 'No PC image selected'}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-zinc-400">
                    PNG, JPG, or WebP · stored locally in browser
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {isProcessing ? 'Processing...' : 'Choose Image'}
                </button>
                {settings.customDataUrl && (
                  <button
                    type="button"
                    onClick={onClearCustomImage}
                    aria-label="Remove custom wallpaper"
                    className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#e4e0d5] px-2.5 text-stone-600 hover:bg-[#efece4] hover:text-red-700 dark:border-white/15 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {settings.customDataUrl && settings.preset !== 'custom' && (
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, preset: 'custom' })}
                className="text-xs font-medium text-indigo-800 hover:underline dark:text-indigo-400"
              >
                Use uploaded image ({settings.customFileName || 'Custom wallpaper'})
              </button>
            )}

            {uploadError && (
              <p role="alert" className="text-xs text-red-700 dark:text-red-400">
                {uploadError}
              </p>
            )}
          </div>

          {/* Studio Backdrop Presets */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-stone-600 dark:text-zinc-400">
              Studio Backdrops
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {WALLPAPER_PRESETS.map((preset) => {
                const active = settings.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectPreset(preset.id)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-indigo-700 bg-indigo-50/40 dark:border-indigo-400 dark:bg-indigo-950/45'
                        : 'border-[#e4e0d5] bg-[#f6f4ef]/60 hover:border-stone-300 dark:border-white/12 dark:bg-black/35 dark:hover:border-white/25'
                    }`}
                  >
                    <p className="text-sm font-medium text-[#1d1c19] dark:text-[#ebe9e2]">
                      {preset.label}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-400">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Translucent Text Box & Blur Controls */}
          <div className="space-y-4 border-t border-[#ece8df] pt-4 dark:border-white/10">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium text-stone-600 dark:text-zinc-400">
                Text Box Opacity
              </span>
              <div
                role="group"
                aria-label="Text box opacity"
                className="inline-flex items-center gap-1 rounded-lg border border-[#e4e0d5] bg-[#efece4] p-0.5 dark:border-white/12 dark:bg-black/45"
              >
                {SURFACE_OPACITY_STEPS.map((step) => {
                  const active =
                    step.value === 35
                      ? settings.surfaceOpacity <= 44
                      : step.value === 55
                        ? settings.surfaceOpacity > 44 && settings.surfaceOpacity <= 65
                        : step.value === 75
                          ? settings.surfaceOpacity > 65 && settings.surfaceOpacity <= 85
                          : settings.surfaceOpacity > 85;
                  return (
                    <button
                      key={step.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateSettings({ ...settings, surfaceOpacity: step.value })}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium ${
                        active
                          ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-stone-600 dark:text-zinc-400'
                      }`}
                    >
                      {step.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium text-stone-600 dark:text-zinc-400">
                Text Box Glass Blur
              </span>
              <div
                role="group"
                aria-label="Text box glass blur"
                className="inline-flex items-center gap-1 rounded-lg border border-[#e4e0d5] bg-[#efece4] p-0.5 dark:border-white/12 dark:bg-black/45"
              >
                {SURFACE_BLUR_STEPS.map((step) => {
                  const active =
                    step.value === 0
                      ? settings.surfaceBlurPx <= 0
                      : step.value === 6
                        ? settings.surfaceBlurPx > 0 && settings.surfaceBlurPx <= 8
                        : step.value === 12
                          ? settings.surfaceBlurPx > 8 && settings.surfaceBlurPx <= 16
                          : settings.surfaceBlurPx > 16;
                  return (
                    <button
                      key={step.label}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateSettings({ ...settings, surfaceBlurPx: step.value })}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium ${
                        active
                          ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-stone-600 dark:text-zinc-400'
                      }`}
                    >
                      {step.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium text-stone-600 dark:text-zinc-400">
                Wallpaper Blur
              </span>
              <div
                role="group"
                aria-label="Wallpaper blur"
                className="inline-flex items-center gap-1 rounded-lg border border-[#e4e0d5] bg-[#efece4] p-0.5 dark:border-white/12 dark:bg-black/45"
              >
                {BLUR_STEPS.map((step) => {
                  const active = settings.blurPx === step.value;
                  return (
                    <button
                      key={step.label}
                      type="button"
                      disabled={!hasBackdrop}
                      aria-pressed={active}
                      onClick={() => onUpdateSettings({ ...settings, blurPx: step.value })}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-45 ${
                        active
                          ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-stone-600 dark:text-zinc-400'
                      }`}
                    >
                      {step.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium text-stone-600 dark:text-zinc-400">
                Reading Tint Scrim
              </span>
              <div
                role="group"
                aria-label="Reading tint scrim"
                className="inline-flex items-center gap-1 rounded-lg border border-[#e4e0d5] bg-[#efece4] p-0.5 dark:border-white/12 dark:bg-black/45"
              >
                {SCRIM_STEPS.map((step) => {
                  const active = settings.overlayOpacity === step.value;
                  return (
                    <button
                      key={step.label}
                      type="button"
                      disabled={!hasBackdrop}
                      aria-pressed={active}
                      onClick={() => onUpdateSettings({ ...settings, overlayOpacity: step.value })}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-45 ${
                        active
                          ? 'bg-[#fcfbf8] text-[#1d1c19] shadow-xs dark:bg-white/15 dark:text-white'
                          : 'text-stone-600 dark:text-zinc-400'
                      }`}
                    >
                      {step.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-[#ece8df] pt-4 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg bg-indigo-900 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
