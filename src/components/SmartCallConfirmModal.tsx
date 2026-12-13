import { Phone, PhoneCall, ShieldCheck, X } from "lucide-react";
import { maskPhone } from "../lib/storage";

interface SmartCallConfirmModalProps {
  contactName: string;
  contactPhone: string;
  maskPhoneNumbers: boolean;
  aiDisclosureEnabled: boolean;
  onStartAICall: () => void;
  onCancel: () => void;
}

export function SmartCallConfirmModal({
  contactName,
  contactPhone,
  maskPhoneNumbers,
  aiDisclosureEnabled,
  onStartAICall,
  onCancel,
}: SmartCallConfirmModalProps) {
  const dialDigits = contactPhone.replace(/[^+\d]/g, "");
  const canDialTel = dialDigits.replace(/\D/g, "").length >= 5;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm phone call permission"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03050F]/85 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0D132B] border border-blue-400/25 shadow-2xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-indigo-300/25 mx-auto mt-3" />

        <div className="flex items-center justify-between px-6 py-4 border-b border-indigo-400/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-white">Call Permission Required</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel call"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="p-4 rounded-2xl bg-[#070B1D] border border-indigo-400/15 text-center space-y-1">
            <p className="text-lg font-bold text-white truncate">{contactName || "Caller"}</p>
            <p className="text-sm font-mono text-blue-200 tabular-nums">
              {canDialTel ? maskPhone(contactPhone, maskPhoneNumbers) : "No phone number provided"}
            </p>
          </div>

          <div className="space-y-2 text-xs text-[#B6C0E0] leading-relaxed">
            <p>
              MAHBOOB AI never starts or records a call without your explicit permission. Choose how you would like to continue:
            </p>
            <ul className="space-y-1.5 text-[#9FAAD0]">
              <li>
                • <strong className="text-white">Open Phone Dialer</strong> opens your Android phone app so you place the real SIM call directly.
              </li>
              <li>
                • <strong className="text-white">Start AI Call Simulation</strong> launches a live voice conversation where MAHBOOB AI{" "}
                {aiDisclosureEnabled
                  ? "clearly introduces itself as an AI assistant."
                  : "helps on your behalf (turn AI disclosure ON in Privacy for compliance)."}
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onStartAICall}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-sm font-semibold shadow-[0_10px_24px_-6px_rgba(99,102,241,0.65)] transition-all cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Allow &amp; Start AI Call Simulation</span>
            </button>

            {canDialTel && (
              <a
                href={`tel:${dialDigits}`}
                onClick={onCancel}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/20 text-white text-sm font-medium transition-colors"
              >
                <Phone className="w-4 h-4 text-blue-300" />
                <span>Allow &amp; Open Android Dialer</span>
              </a>
            )}

            <button
              type="button"
              onClick={onCancel}
              className="w-full min-h-[44px] rounded-xl text-xs font-medium text-[#9FAAD0] hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
