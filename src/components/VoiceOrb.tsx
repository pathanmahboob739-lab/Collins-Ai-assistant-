import { useState } from "react";
import { AudioWaveform } from "lucide-react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking" | "paused";

interface VoiceOrbProps {
  state: OrbState;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_CLASSES: Record<NonNullable<VoiceOrbProps["size"]>, string> = {
  sm: "w-24 h-24 sm:w-28 sm:h-28",
  md: "w-36 h-36 sm:w-44 sm:h-44",
  lg: "w-44 h-44 sm:w-56 sm:h-56",
};

export function VoiceOrb({ state, size = "md", onClick, ariaLabel }: VoiceOrbProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const isActive = state === "listening" || state === "speaking" || state === "thinking";
  const ringColor =
    state === "listening"
      ? "border-blue-400/45"
      : state === "speaking"
        ? "border-violet-400/50"
        : state === "thinking"
          ? "border-indigo-300/45"
          : "border-indigo-400/15";

  const orbMotion =
    state === "paused"
      ? "opacity-45 grayscale-[35%] scale-95"
      : state === "listening"
        ? "animate-orb-listen"
        : state === "speaking"
          ? "animate-orb-breathe scale-[1.03]"
          : state === "thinking"
            ? "animate-orb-breathe opacity-95"
            : "animate-orb-breathe";

  const content = (
    <div className={`relative flex items-center justify-center ${SIZE_CLASSES[size]} select-none`}>
      {/* Ambient soft radial aura */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-500 ${
          state === "paused"
            ? "opacity-10 bg-slate-500"
            : state === "listening"
              ? "opacity-55 bg-blue-500/45"
              : state === "speaking"
                ? "opacity-60 bg-violet-500/45"
                : "opacity-35 bg-gradient-to-tr from-blue-600/45 to-violet-500/45"
        }`}
      />

      {/* Acoustic ripple rings when active */}
      {isActive && (
        <>
          <span
            aria-hidden="true"
            className={`absolute inset-2 rounded-full border ${ringColor} animate-ring-expand`}
          />
          <span
            aria-hidden="true"
            className={`absolute inset-2 rounded-full border ${ringColor} animate-ring-expand`}
            style={{ animationDelay: "0.9s" }}
          />
        </>
      )}

      {/* Main generated glass orb */}
      <div
        className={`relative w-full h-full rounded-full overflow-hidden border border-indigo-300/20 bg-[#0A0F28] shadow-[0_18px_50px_-12px_rgba(79,70,229,0.55)] transition-all duration-300 ${orbMotion}`}
      >
        {!imgFailed ? (
          <img
            src="/src/assets/images/ai_voice_orb_1797083525009.jpg"
            alt="AI Smart Calling Assistant voice orb"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover scale-[1.32]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600">
            <AudioWaveform className="w-1/3 h-1/3 text-white/90" />
          </div>
        )}

        {/* Subtle inner sheen */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-gradient-to-t from-[#060816]/40 via-transparent to-blue-200/10 pointer-events-none"
        />
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || "Interact with AI calling assistant"}
        className="group rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-4 focus-visible:ring-offset-[#060816] transition-transform active:scale-95 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
}
