import { useMemo, useState } from "react";
import { Check, Copy, Download, PhoneForwarded, ShieldAlert, Smartphone } from "lucide-react";
import { getAndroidBridgeFiles } from "../lib/androidBridgeKit";
import { downloadTextFile } from "../lib/storage";

const CAPABILITY_ROWS = [
  {
    feature: "Hindi & English AI Voice Conversation",
    pwa: "Works now (Live Call Simulator & AI Chat)",
    native: "Works inside real calls via Telephony SIP Bridge",
  },
  {
    feature: "Start Outgoing Call With User Consent",
    pwa: "Opens real Android dialer (tel:) after confirmation",
    native: "Can initiate & track calls directly after permission",
  },
  {
    feature: "Automatic SIM Incoming Call Answering",
    pwa: "Not possible in browser / PWA",
    native: "Requires APK + Conditional Call Forwarding / Telephony Bridge",
  },
  {
    feature: "Device Contacts & Call Log Access",
    pwa: "Manual add, search & Android Chrome Contact Picker",
    native: "Requires READ_CONTACTS & READ_CALL_LOG permissions",
  },
  {
    feature: "Background Call Screening (Screen Locked)",
    pwa: "Not possible in browser / PWA",
    native: "Requires CallScreeningService role (Android 10+)",
  },
  {
    feature: "Post-Call WhatsApp Report",
    pwa: "Prepares real wa.me draft (you tap Send)",
    native: "Auto-send requires Meta WhatsApp Business Cloud API",
  },
];

export function AndroidIntegrationPanel() {
  const backendOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://your-mahboob-ai-server.run.app";
  const files = useMemo(() => getAndroidBridgeFiles(backendOrigin), [backendOrigin]);

  const [selectedFileId, setSelectedFileId] = useState(files[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bridgeNumber, setBridgeNumber] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const selectedFile = files.find((f) => f.id === selectedFileId) || files[0];
  const cleanBridge = bridgeNumber.replace(/[^+\d]/g, "");
  const hasBridge = cleanBridge.replace(/\D/g, "").length >= 7;

  const forwardingCodes = [
    {
      id: "no-answer",
      label: "No-Answer Forwarding",
      code: hasBridge ? `*61*${cleanBridge}#` : "*61*+91XXXXXXXXXX#",
      note: "Forwards unanswered calls to your AI telephony bridge",
    },
    {
      id: "busy",
      label: "Busy Forwarding",
      code: hasBridge ? `*67*${cleanBridge}#` : "*67*+91XXXXXXXXXX#",
      note: "Forwards calls when your line is busy",
    },
    {
      id: "disable",
      label: "Cancel All Forwarding",
      code: "##002#",
      note: "Turns off conditional forwarding anytime",
    },
  ];

  async function copyText(id: string, value: string, kind: "file" | "code") {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === "file") {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId(null), 1800);
      } else {
        setCopiedCode(id);
        window.setTimeout(() => setCopiedCode(null), 1800);
      }
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="space-y-6">
      {/* PWA vs Native Honest Comparison */}
      <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
        <div className="px-5 py-4 border-b border-indigo-400/10 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-violet-300 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-white">
              PWA vs Native Android — Clear Capability Guide
            </h2>
            <p className="text-xs text-[#9FAAD0] mt-0.5">
              Stock Android browsers block automatic SIM call answering and live GSM uplink audio. Here is exactly what works here vs what needs a native APK.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-indigo-400/10 text-[11px] uppercase tracking-wider text-[#8D99C2]">
              <tr>
                <th className="px-5 py-3 font-medium">Feature</th>
                <th className="px-5 py-3 font-medium">Web App / PWA (Now)</th>
                <th className="px-5 py-3 font-medium">Native Android APK</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-400/10">
              {CAPABILITY_ROWS.map((row) => (
                <tr key={row.feature}>
                  <td className="px-5 py-3 font-medium text-white min-w-[180px]">{row.feature}</td>
                  <td className="px-5 py-3 text-blue-200 min-w-[200px]">{row.pwa}</td>
                  <td className="px-5 py-3 text-[#B6C0E0] min-w-[220px]">{row.native}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Carrier Conditional Call Forwarding Helper */}
      <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-300 flex items-center justify-center shrink-0">
            <PhoneForwarded className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Carrier Conditional Call Forwarding Codes
            </h2>
            <p className="text-xs text-[#9FAAD0] mt-0.5 leading-relaxed">
              Enter your telephony bridge number (from Exotel, Twilio, Telnyx, or LiveKit SIP) to generate USSD codes for real SIM-to-AI call routing.
            </p>
          </div>
        </div>

        <label className="block max-w-sm space-y-1.5">
          <span className="text-xs font-medium text-[#B6C0E0]">Your Telephony Bridge Number</span>
          <input
            type="tel"
            value={bridgeNumber}
            onChange={(e) => setBridgeNumber(e.target.value)}
            placeholder="+91 98000 00000"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm font-mono text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400"
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {forwardingCodes.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-[#070B1D] border border-indigo-400/15 space-y-2"
            >
              <p className="text-xs font-semibold text-white">{item.label}</p>
              <p className="text-sm font-mono text-blue-300 tabular-nums break-all">{item.code}</p>
              <p className="text-[11px] text-[#8D99C2]">{item.note}</p>
              <button
                type="button"
                onClick={() => void copyText(item.id, item.code, "code")}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-blue-300 hover:text-blue-200 cursor-pointer"
              >
                {copiedCode === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode === item.id ? "Copied" : "Copy code"}</span>
              </button>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-[#7D8AB4]">
          Note: Carrier support varies by operator and plan. Verify charges and forwarding behavior with your mobile network before enabling.
        </p>
      </section>

      {/* Live Telephony Webhooks & GitHub Actions APK */}
      <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 space-y-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-white">
            Live Telephony Webhooks &amp; GitHub Actions APK Build
          </h2>
          <p className="text-xs text-[#9FAAD0]">
            Point your Twilio / Exotel forwarded number to these real backend webhook URLs (no silent recording; AI disclosure always included). Push to GitHub to trigger <span className="font-mono text-blue-200">.github/workflows/build-android-apk.yml</span> for your installable Debug or Signed Release APK.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            {
              id: "twilio-in",
              label: "Twilio Incoming Webhook (POST)",
              url: `${backendOrigin}/api/telephony/twilio/incoming`,
            },
            {
              id: "exotel-in",
              label: "Exotel Passthru Info (GET)",
              url: `${backendOrigin}/api/telephony/exotel/incoming`,
            },
            {
              id: "telephony-status",
              label: "Bridge Status Check (GET)",
              url: `${backendOrigin}/api/telephony/status`,
            },
            {
              id: "wa-cloud",
              label: "WhatsApp Cloud API Sender (POST)",
              url: `${backendOrigin}/api/whatsapp/send-report`,
            },
          ].map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-[#090E23] border border-indigo-400/10 p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#9FAAD0]">{item.label}</p>
                <p className="text-xs font-mono text-blue-200 truncate">{item.url}</p>
              </div>
              <button
                type="button"
                onClick={() => void copyText(item.id, item.url, "code")}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedCode === item.id ? (
                  <Check className="w-3.5 h-3.5 text-blue-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedCode === item.id ? "Copied" : "Copy"}</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Native Android Studio Starter Kit */}
      <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
        <div className="px-5 py-4 border-b border-indigo-400/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-white">
                Native Android Calling Integration Kit (Kotlin + XML)
              </h2>
              <p className="text-xs text-[#9FAAD0]">
                Pre-configured with your backend URL (<span className="font-mono text-blue-200">{backendOrigin}</span>) and 429 quota handling.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                "MAHBOOB_AI_Android_Setup_Guide.md",
                files.map((f) => `### ${f.filename}\n\n\`\`\`${f.language}\n${f.content}\n\`\`\``).join("\n\n---\n\n")
              )
            }
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Full Kit</span>
          </button>
        </div>

        {/* File selector tabs */}
        <div className="flex items-center gap-1.5 px-4 py-3 bg-[#090E23] border-b border-indigo-400/10 overflow-x-auto">
          {files.map((f) => {
            const active = f.id === selectedFile.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFileId(f.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-mono whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-indigo-500/30 text-white border border-blue-400/40"
                    : "text-[#9FAAD0] hover:text-white border border-transparent"
                }`}
              >
                {f.filename}
              </button>
            );
          })}
        </div>

        <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-indigo-400/10 bg-[#0D132B]">
          <p className="text-xs text-[#9FAAD0]">{selectedFile.description}</p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadTextFile(selectedFile.filename, selectedFile.content)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-blue-300" />
              <span>Save File</span>
            </button>
            <button
              type="button"
              onClick={() => void copyText(selectedFile.id, selectedFile.content, "file")}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 cursor-pointer"
            >
              {copiedId === selectedFile.id ? (
                <Check className="w-3.5 h-3.5 text-blue-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === selectedFile.id ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs font-mono text-blue-100/90 overflow-x-auto max-h-[380px] leading-relaxed bg-[#070B1D]">
          {selectedFile.content}
        </pre>
      </section>
    </div>
  );
}
