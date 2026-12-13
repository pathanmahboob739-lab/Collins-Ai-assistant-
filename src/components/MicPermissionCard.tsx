import { CheckCircle2, Mic, MicOff, Square } from "lucide-react";
import { useMicPermission } from "../hooks/useMicPermission";

interface MicPermissionCardProps {
  compact?: boolean;
}

export function MicPermissionCard({ compact = false }: MicPermissionCardProps) {
  const {
    status,
    errorMessage,
    isTesting,
    audioLevel,
    requestPermission,
    testMicrophone,
  } = useMicPermission();

  const isGranted = status === "granted";
  const isBlocked = status === "denied" || status === "unsupported";

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
        isGranted
          ? "bg-[#0D132B] border-blue-400/25"
          : isBlocked
            ? "bg-[#0D132B] border-rose-400/30"
            : "bg-gradient-to-r from-blue-500/12 via-[#0D132B] to-violet-500/12 border-blue-400/35"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isGranted
                ? "bg-blue-500/20 text-blue-300"
                : isBlocked
                  ? "bg-rose-500/15 text-rose-300"
                  : "bg-violet-500/20 text-violet-200"
            }`}
          >
            {isGranted ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : isBlocked ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">
              {isGranted
                ? "Microphone Allowed & Ready"
                : status === "denied"
                  ? "Microphone Permission Blocked"
                  : status === "unsupported"
                    ? "Microphone Unavailable in This Browser"
                    : "Allow Microphone for Voice Calls"}
            </h2>
            {!compact && (
              <p className="text-xs text-[#9FAAD0] mt-0.5 leading-relaxed">
                {isGranted
                  ? "MAHBOOB AI can listen to callers in Hindi and English. Tap Test Mic anytime to check your audio input."
                  : "Tap Allow Mic so the browser prompts for audio permission before you start a Hindi or English voice call."}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isGranted ? (
            <button
              type="button"
              onClick={() => void testMicrophone()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/20 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isTesting ? (
                <>
                  <Square className="w-3.5 h-3.5 text-rose-300 fill-rose-300" />
                  <span>Stop Test</span>
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-blue-300" />
                  <span>Test Mic</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void requestPermission()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-xs font-semibold shadow-[0_8px_22px_-6px_rgba(99,102,241,0.65)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>{status === "denied" ? "Retry Allow Mic" : "Allow Mic"}</span>
            </button>
          )}
        </div>
      </div>

      {isTesting && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] text-blue-200">
            <span>Speak now to verify your microphone (auto-stops in 8s)</span>
            <span className="font-mono tabular-nums">{audioLevel}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#070B1D] overflow-hidden border border-indigo-400/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-400 to-violet-400 transition-all duration-75"
              style={{ width: `${Math.max(4, audioLevel)}%` }}
            />
          </div>
        </div>
      )}

      {errorMessage && (
        <p className="text-xs text-rose-200 leading-relaxed bg-rose-500/10 border border-rose-400/20 rounded-xl p-3">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
