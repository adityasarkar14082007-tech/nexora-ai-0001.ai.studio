import { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, Upload } from 'lucide-react';
import { formatBytes } from '../utils/everydayUtils.ts';

function readImageElement(file: File): Promise<{ img: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image file. Try PNG, JPG, or WebP.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Browser could not export this image format.'));
        else resolve(blob);
      },
      mime,
      quality,
    );
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function baseName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export function ImageCompressTool() {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [origDims, setOrigDims] = useState<{ w: number; h: number } | null>(null);

  const [quality, setQuality] = useState(72);
  const [maxWidth, setMaxWidth] = useState<'0' | '1920' | '1280' | '800' | '600'>('1280');
  const [outputMime, setOutputMime] = useState<'image/jpeg' | 'image/webp'>('image/jpeg');

  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultDims, setResultDims] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const runSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [sourceUrl, resultUrl]);

  const processImage = async (
    file: File,
    q: number,
    maxW: number,
    mime: 'image/jpeg' | 'image/webp',
  ) => {
    const seq = ++runSeqRef.current;
    setBusy(true);
    setError(null);
    let tempUrl = '';
    try {
      const loaded = await readImageElement(file);
      tempUrl = loaded.url;
      if (seq !== runSeqRef.current) return;
      const { img } = loaded;
      setOrigDims({ w: img.naturalWidth, h: img.naturalHeight });

      let targetW = img.naturalWidth;
      let targetH = img.naturalHeight;
      if (maxW > 0 && targetW > maxW) {
        targetH = Math.round((img.naturalHeight * maxW) / targetW);
        targetW = maxW;
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is unavailable in this browser.');

      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const blob = await canvasToBlob(canvas, mime, q / 100);
      if (seq !== runSeqRef.current) return;
      const nextUrl = URL.createObjectURL(blob);
      setResultBlob(blob);
      setResultUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setResultDims({ w: targetW, h: targetH });
    } catch (err) {
      if (seq === runSeqRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to compress image.');
      }
    } finally {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      if (seq === runSeqRef.current) setBusy(false);
    }
  };

  const handleSelectFile = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file (PNG, JPG, WebP).');
      return;
    }
    const nextSrcUrl = URL.createObjectURL(file);
    setSourceFile(file);
    setSourceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextSrcUrl;
    });
    void processImage(file, quality, Number(maxWidth), outputMime);
  };

  const savingsPct =
    sourceFile && resultBlob
      ? Math.round(((sourceFile.size - resultBlob.size) / sourceFile.size) * 100)
      : null;

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleSelectFile(e.dataTransfer.files[0]);
        }}
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-subtle/60 px-5 py-7 text-center"
      >
        <ImageIcon className="h-6 w-6 text-ink-subtle" />
        <p className="mt-2 text-sm font-medium text-ink">
          {sourceFile ? sourceFile.name : 'Drop an image here or choose a file'}
        </p>
        <p className="mt-1 text-xs text-ink-subtle">
          Compressed locally in your browser—your images never leave your device.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            handleSelectFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-line-strong bg-elevated px-4 text-xs font-medium text-ink hover:bg-hover transition-colors"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{sourceFile ? 'Choose another image' : 'Select image'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink">
          {error}
        </div>
      )}

      {sourceFile && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs">
              <span className="flex justify-between font-medium text-ink">
                <span>Quality</span>
                <span className="font-mono tabular-nums">{quality}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={95}
                value={quality}
                onChange={(e) => {
                  const q = Number(e.target.value);
                  setQuality(q);
                  void processImage(sourceFile, q, Number(maxWidth), outputMime);
                }}
                className="w-full accent-[var(--accent)]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="block font-medium text-ink">Max width</span>
              <select
                value={maxWidth}
                onChange={(e) => {
                  const mw = e.target.value as typeof maxWidth;
                  setMaxWidth(mw);
                  void processImage(sourceFile, quality, Number(mw), outputMime);
                }}
                className="w-full min-h-[38px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
              >
                <option value="0">Original size</option>
                <option value="1920">1920 px (HD)</option>
                <option value="1280">1280 px (Standard)</option>
                <option value="800">800 px (Web)</option>
                <option value="600">600 px (Small)</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="block font-medium text-ink">Output codec</span>
              <select
                value={outputMime}
                onChange={(e) => {
                  const m = e.target.value as typeof outputMime;
                  setOutputMime(m);
                  void processImage(sourceFile, quality, Number(maxWidth), m);
                }}
                className="w-full min-h-[38px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
              >
                <option value="image/jpeg">JPEG (Smallest for photos)</option>
                <option value="image/webp">WebP (Modern & sharp)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-elevated p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-ink">Original</span>
                <span className="font-mono text-ink-subtle tabular-nums">
                  {formatBytes(sourceFile.size)}
                  {origDims ? ` · ${origDims.w}×${origDims.h}` : ''}
                </span>
              </div>
              {sourceUrl && (
                <img
                  src={sourceUrl}
                  alt="Original preview"
                  className="h-48 w-full rounded-lg border border-line bg-subtle object-contain"
                />
              )}
            </div>

            <div className="rounded-xl border border-line bg-elevated p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-ink">
                  Compressed{savingsPct !== null ? (savingsPct >= 0 ? ` (−${savingsPct}%)` : ` (+${Math.abs(savingsPct)}%)`) : ''}
                </span>
                <span className="font-mono text-ink-subtle tabular-nums">
                  {busy ? 'Working…' : resultBlob ? formatBytes(resultBlob.size) : '—'}
                  {resultDims ? ` · ${resultDims.w}×${resultDims.h}` : ''}
                </span>
              </div>
              {resultUrl && (
                <img
                  src={resultUrl}
                  alt="Compressed preview"
                  className="h-48 w-full rounded-lg border border-line bg-subtle object-contain"
                />
              )}
            </div>
          </div>

          {resultBlob && (
            <button
              type="button"
              onClick={() => {
                const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
                triggerDownload(resultBlob, `${baseName(sourceFile.name)}-compressed.${ext}`);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Download compressed image ({formatBytes(resultBlob.size)})</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function ImageConvertTool() {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [targetFormat, setTargetFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [quality, setQuality] = useState(90);
  const [fillWhite, setFillWhite] = useState(true);
  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [convertedUrl, setConvertedUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const runSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (convertedUrl) URL.revokeObjectURL(convertedUrl);
    };
  }, [convertedUrl]);

  const convert = async (
    file: File,
    format: 'image/png' | 'image/jpeg' | 'image/webp',
    q: number,
    whiteBg: boolean,
  ) => {
    const seq = ++runSeqRef.current;
    setBusy(true);
    setError(null);
    let tempUrl = '';
    try {
      const loaded = await readImageElement(file);
      tempUrl = loaded.url;
      if (seq !== runSeqRef.current) return;
      const { img } = loaded;
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      setDims({ w: img.naturalWidth, h: img.naturalHeight });

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      if (format === 'image/jpeg' && whiteBg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);

      const blob = await canvasToBlob(canvas, format, format === 'image/png' ? 1 : q / 100);
      if (seq !== runSeqRef.current) return;
      const nextUrl = URL.createObjectURL(blob);
      setConvertedBlob(blob);
      setConvertedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch (err) {
      if (seq === runSeqRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to convert image.');
      }
    } finally {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
      if (seq === runSeqRef.current) setBusy(false);
    }
  };

  const handleSelectFile = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please pick a PNG, JPG, WebP, or GIF image.');
      return;
    }
    setSourceFile(file);
    void convert(file, targetFormat, quality, fillWhite);
  };

  const extLabel =
    targetFormat === 'image/png' ? 'PNG' : targetFormat === 'image/webp' ? 'WebP' : 'JPG';
  const ext = targetFormat === 'image/png' ? 'png' : targetFormat === 'image/webp' ? 'webp' : 'jpg';

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleSelectFile(e.dataTransfer.files[0]);
        }}
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-subtle/60 px-5 py-7 text-center"
      >
        <ImageIcon className="h-6 w-6 text-ink-subtle" />
        <p className="mt-2 text-sm font-medium text-ink">
          {sourceFile ? sourceFile.name : 'Convert PNG, JPG, or WebP offline'}
        </p>
        <p className="mt-1 text-xs text-ink-subtle">
          Instant local format conversion with zero uploads.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleSelectFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-line-strong bg-elevated px-4 text-xs font-medium text-ink hover:bg-hover transition-colors"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>{sourceFile ? 'Choose another image' : 'Select image'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="space-y-1.5 text-xs">
          <span className="block font-medium text-ink">Convert to</span>
          <select
            value={targetFormat}
            onChange={(e) => {
              const f = e.target.value as typeof targetFormat;
              setTargetFormat(f);
              if (sourceFile) void convert(sourceFile, f, quality, fillWhite);
            }}
            className="w-full min-h-[38px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
          >
            <option value="image/png">PNG (Lossless + transparency)</option>
            <option value="image/jpeg">JPG (Compact photo)</option>
            <option value="image/webp">WebP (Modern web format)</option>
          </select>
        </label>

        {targetFormat !== 'image/png' && (
          <label className="space-y-1.5 text-xs">
            <span className="flex justify-between font-medium text-ink">
              <span>Quality</span>
              <span className="font-mono tabular-nums">{quality}%</span>
            </span>
            <input
              type="range"
              min={20}
              max={100}
              value={quality}
              onChange={(e) => {
                const q = Number(e.target.value);
                setQuality(q);
                if (sourceFile) void convert(sourceFile, targetFormat, q, fillWhite);
              }}
              className="w-full accent-[var(--accent)]"
            />
          </label>
        )}

        {targetFormat === 'image/jpeg' && (
          <label className="flex items-center gap-2 pt-5 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={fillWhite}
              onChange={(e) => {
                const v = e.target.checked;
                setFillWhite(v);
                if (sourceFile) void convert(sourceFile, targetFormat, quality, v);
              }}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>Fill transparent areas with white</span>
          </label>
        )}
      </div>

      {sourceFile && convertedUrl && convertedBlob && (
        <div className="space-y-4 rounded-xl border border-line bg-elevated p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-ink">
              Ready as {extLabel}
              {dims ? ` · ${dims.w}×${dims.h}` : ''}
            </span>
            <span className="font-mono text-ink-subtle tabular-nums">
              {formatBytes(sourceFile.size)} → {busy ? '…' : formatBytes(convertedBlob.size)}
            </span>
          </div>

          <img
            src={convertedUrl}
            alt="Converted preview"
            className="max-h-64 w-full rounded-lg border border-line bg-subtle object-contain"
          />

          <button
            type="button"
            onClick={() => triggerDownload(convertedBlob, `${baseName(sourceFile.name)}.${ext}`)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Download {extLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
