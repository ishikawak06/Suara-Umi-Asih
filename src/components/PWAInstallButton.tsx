import React, { useState } from 'react';
import { Download, MonitorDown, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5" />
        ) : (
          <MonitorDown className="h-3.5 w-3.5" />
        )}
        Install App
      </button>

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-lg">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3
                  id="pwa-install-title"
                  className="text-base font-semibold text-slate-900"
                >
                  Install SuaraCraft sebagai Aplikasi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jalankan langsung seperti aplikasi desktop atau mobile tanpa tab browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Tutup panduan instalasi"
                className="rounded-md p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 list-decimal list-inside">
                <li>
                  Ketuk tombol <span className="font-semibold text-slate-900">Share</span> di bilah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih{' '}
                  <span className="font-semibold text-slate-900">Add to Home Screen</span>.
                </li>
                <li>
                  Ketuk <span className="font-semibold text-slate-900">Add</span> untuk memasang SuaraCraft.
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-700">
                <p>
                  Pada browser Chrome atau Edge, Anda dapat menginstal aplikasi ini kapan saja:
                </p>
                <ol className="space-y-2 list-decimal list-inside text-xs leading-relaxed text-slate-600">
                  <li>
                    Klik ikon menu <span className="font-semibold text-slate-900">⋮</span> di pojok kanan atas browser (atau ikon instal di bilah alamat).
                  </li>
                  <li>
                    Pilih <span className="font-semibold text-slate-900">Save and share</span> →{' '}
                    <span className="font-semibold text-slate-900">Install page as app...</span> (atau{' '}
                    <span className="font-semibold text-slate-900">Install SuaraCraft</span>).
                  </li>
                  <li>
                    Jika sedang di pratinjau iframe, buka URL aplikasi di tab baru agar opsi instalasi browser aktif penuh.
                  </li>
                </ol>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-sm"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-700" />
      <span>Mode Offline — Data proyek lokal tetap tersedia.</span>
    </div>
  );
};
