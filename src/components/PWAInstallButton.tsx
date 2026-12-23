import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex items-center justify-center gap-2 rounded-lg border border-line-strong bg-elevated text-ink transition-colors hover:bg-hover whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'w-full min-h-[42px] px-3 text-sm font-medium'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 rounded-lg border border-line-strong bg-elevated text-ink transition-colors hover:bg-hover whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3 text-xs font-medium' : 'w-full min-h-[42px] px-3 text-sm font-medium'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>Install app</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl border border-line bg-elevated p-6">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-base font-semibold text-ink">
                  Install NEXORA AI on iPhone or iPad
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-ink-muted list-decimal pl-5">
                <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch NEXORA AI full-screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto z-50 flex items-center gap-2 rounded-lg border border-line bg-accent px-3.5 py-2.5 text-xs font-medium text-accent-ink"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — viewing cached interface. Reconnect to query models.</span>
    </div>
  );
}
