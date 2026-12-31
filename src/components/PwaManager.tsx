"use client";

import { useEffect, useState } from "react";
import { Download, Share, WifiOff, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "gr_pwa_prompt_dismissed";

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState<boolean>(false);
  const [dismissed, setDismissed] = useState<boolean>(true);
  const [isOffline, setIsOffline] = useState<boolean>(false);

  useEffect(() => {
    // Register service worker
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => reg.update().catch(() => undefined))
        .catch(() => {
          // Ignore registration error in restricted environments
        });
    }

    // Track online/offline state
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Check if already installed in standalone mode
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;

    let wasDismissed = false;
    try {
      wasDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      wasDismissed = false;
    }
    setDismissed(wasDismissed);

    if (standalone) {
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }

    // Android / Chromium install prompt
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosHint(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    // iOS Safari Add to Home Screen hint
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari && !wasDismissed) {
      setShowIosHint(true);
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setShowIosHint(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage error
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    try {
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
    } catch {
      // Ignored
    }
  };

  return (
    <>
      {isOffline && (
        <div className="fixed top-2 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-orange-400/50 bg-orange-950/95 px-3.5 py-1 font-mono text-[11px] font-semibold text-orange-200 shadow-lg backdrop-blur">
          <WifiOff className="h-3.5 w-3.5" />
          <span>Mode Offline</span>
        </div>
      )}

      {!dismissed && (deferredPrompt || showIosHint) && (
        <div className="fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-[55] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-amber-400/45 bg-[#191512]/95 p-3 text-stone-100 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur">
          <img
            src="/icons/icon-192.png"
            alt="Gun Roulette"
            className="h-10 w-10 shrink-0 rounded-xl border border-amber-400/35"
          />

          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-amber-100">
              Pasang Gun Roulette
            </div>
            {deferredPrompt ? (
              <div className="text-[11px] text-stone-400">
                Main layar penuh seperti aplikasi native.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1 text-[10.5px] leading-snug text-stone-300">
                <span>Tap</span>
                <Share className="inline h-3 w-3 text-sky-300" />
                <span>Bagikan →</span>
                <strong className="text-amber-200">Tambah ke Layar Utama</strong>
              </div>
            )}
          </div>

          {deferredPrompt && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-stone-950 transition hover:bg-amber-300"
            >
              <Download className="h-3.5 w-3.5" />
              Install
            </button>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Tutup ajakan install"
            className="shrink-0 rounded-lg p-1 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}
