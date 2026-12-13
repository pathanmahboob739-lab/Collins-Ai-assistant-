import { useState } from "react";
import { Check, Copy, Download, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "sidebar" | "header" | "card";
}

export function PWAInstallButton({ variant = "sidebar" }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const currentUrl =
    typeof window !== "undefined" ? window.location.origin : "this app URL";

  async function handleClick() {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  }

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  const trigger =
    variant === "header" ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install app"
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-blue-500/25 to-violet-500/25 border border-indigo-400/30 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-blue-300" />
        <span>Install</span>
      </button>
    ) : variant === "card" ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-sm font-semibold shadow-[0_8px_24px_-6px_rgba(99,102,241,0.65)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>{isInstallable ? "Install App" : "How to Install"}</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-full flex items-center justify-center gap-2 px-3.5 min-h-[42px] rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-xs font-semibold shadow-[0_8px_20px_-6px_rgba(99,102,241,0.6)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );

  return (
    <>
      {trigger}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install MAHBOOB AI"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03050F]/80 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0D132B] border border-indigo-400/20 shadow-2xl">
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-indigo-300/25 mx-auto mt-3" />

            <div className="flex items-center justify-between px-6 py-4 border-b border-indigo-400/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-white" />
                </div>
                <h2 className="text-base font-bold text-white">Install MAHBOOB AI</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm text-[#CFD8F2]">
              {isIOS ? (
                <div className="space-y-2">
                  <p className="font-semibold text-white">iPhone / iPad (Safari)</p>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-[#B6C0E0]">
                    <li>Open this app directly in Safari (not inside a preview frame).</li>
                    <li>Tap the <strong className="text-white">Share</strong> button in the bottom toolbar.</li>
                    <li>Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.</li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="font-semibold text-white">Android Phone (Chrome)</p>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed text-[#B6C0E0]">
                    <li>Open the shared app link directly in <strong className="text-white">Google Chrome</strong> on your Android phone.</li>
                    <li>Tap the <strong className="text-white">three-dot menu (⋮)</strong> in the top-right corner.</li>
                    <li>Select <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.</li>
                  </ol>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#9FAAD0]">App Link</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={currentUrl}
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-xs font-mono text-blue-200 truncate"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="min-h-[40px] px-3 rounded-xl bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-blue-300" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedUrl ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/15 text-xs text-[#9FAAD0] leading-relaxed">
                <strong className="text-white">PWA vs Native APK:</strong> Installing adds this full bilingual AI assistant to your home screen as a Progressive Web App (no Play Store required). To compile a native <span className="font-mono text-indigo-200">.apk</span> with automatic SIM-call answering, build a native Android Studio (Kotlin) wrapper using the permissions in <strong className="text-white">Settings → Android Setup</strong>.
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#151E42] hover:bg-[#1D2856] text-sm font-medium text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
