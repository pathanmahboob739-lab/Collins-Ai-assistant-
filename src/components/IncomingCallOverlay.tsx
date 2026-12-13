import { useState } from "react";
import { Mic, Phone, PhoneOff, ShieldCheck } from "lucide-react";
import { maskPhone } from "../lib/storage";
import { VoiceOrb } from "./VoiceOrb";

interface IncomingCallOverlayProps {
  callerName: string;
  callerPhone: string;
  maskPhoneNumbers: boolean;
  disclosureEnabled: boolean;
  languageLabel: string;
  onAcceptWithAI: () => void;
  onDecline: () => void;
}

export function IncomingCallOverlay({
  callerName,
  callerPhone,
  maskPhoneNumbers,
  disclosureEnabled,
  languageLabel,
  onAcceptWithAI,
  onDecline,
}: IncomingCallOverlayProps) {
  const [micPermissionState, setMicPermissionState] = useState<
    "unchecked" | "granted" | "denied"
  >("unchecked");
  const [checkingMic, setCheckingMic] = useState(false);

  async function requestMicAndAccept() {
    setCheckingMic(true);
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        setMicPermissionState("granted");
      }
    } catch {
      setMicPermissionState("denied");
    } finally {
      setCheckingMic(false);
      onAcceptWithAI();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Simulated incoming call"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#050816] px-6 py-10 sm:py-14"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(59,130,246,0.22),_transparent_55%),radial-gradient(ellipse_at_bottom,_rgba(139,92,246,0.22),_transparent_60%)] pointer-events-none"
      />

      {/* Top honest simulation banner */}
      <div className="relative z-10 text-center space-y-1.5 max-w-sm">
        <p className="text-xs font-medium text-blue-300 tracking-wide">
          Simulated Incoming Call · {languageLabel}
        </p>
        <p className="text-[11px] text-[#8D99C2] leading-relaxed">
          Preview of the Android AI answering screen. Real SIM calls require native Android call-screening permissions.
        </p>
      </div>

      {/* Caller identity + animated voice orb */}
      <div className="relative z-10 flex flex-col items-center text-center space-y-6 my-auto">
        <VoiceOrb state="listening" size="lg" />

        <div className="space-y-1.5">
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            {callerName || "Unknown Caller"}
          </h2>
          <p className="text-base font-mono text-blue-200/90 tabular-nums">
            {maskPhone(callerPhone, maskPhoneNumbers)}
          </p>
        </div>

        <div className="max-w-xs space-y-2 text-xs text-[#B6C0E0]">
          <p className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-300 shrink-0" />
            <span>
              {disclosureEnabled
                ? "AI will inform the caller they are speaking with an assistant."
                : "Caller AI disclosure is turned off in Privacy settings."}
            </span>
          </p>
          <p className="flex items-center justify-center gap-1.5 text-[#8D99C2]">
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>
              {micPermissionState === "granted"
                ? "Microphone permission granted."
                : micPermissionState === "denied"
                  ? "Mic unavailable — text mode will be ready."
                  : "Tapping Answer checks browser microphone permission."}
            </span>
          </p>
        </div>
      </div>

      {/* Action buttons */}
      <div className="relative z-10 w-full max-w-sm flex items-center justify-center gap-10">
        <button
          type="button"
          onClick={onDecline}
          className="flex flex-col items-center gap-2.5 cursor-pointer group"
        >
          <span className="w-16 h-16 rounded-full bg-rose-500/90 group-hover:bg-rose-500 text-white flex items-center justify-center shadow-[0_12px_30px_-8px_rgba(244,63,94,0.65)] transition-transform active:scale-95">
            <PhoneOff className="w-6 h-6" />
          </span>
          <span className="text-xs font-medium text-[#CFD8F2]">Decline</span>
        </button>

        <button
          type="button"
          disabled={checkingMic}
          onClick={() => void requestMicAndAccept()}
          className="flex flex-col items-center gap-2.5 cursor-pointer group disabled:opacity-70"
        >
          <span className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 group-hover:from-blue-400 group-hover:to-violet-400 text-white flex items-center justify-center shadow-[0_12px_30px_-6px_rgba(99,102,241,0.85)] transition-transform active:scale-95">
            <Phone className="w-6 h-6" />
          </span>
          <span className="text-xs font-semibold text-white whitespace-nowrap">
            {checkingMic ? "Checking..." : "Answer with AI"}
          </span>
        </button>
      </div>
    </div>
  );
}
