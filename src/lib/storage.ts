import type { AssistantConfig, CallRecord, ChatMessage, PhoneRule } from "../types";

const CONFIG_KEY = "ai_smart_calling_assistant_config_v1";
const NUMBERS_KEY = "ai_smart_calling_assistant_numbers_v1";
const HISTORY_KEY = "ai_smart_calling_assistant_history_v1";
const CHAT_KEY = "mahboob_ai_chat_history_v1";

export const DEFAULT_CONFIG: AssistantConfig = {
  enabled: true,
  activationScope: "selected",
  defaultLanguage: "auto",
  ownerName: "Alex",
  tone: "polite",
  voiceName: "Kore",
  voiceOutputEnabled: true,
  availabilityContext: "In a meeting and unable to pick up right now",
  greetingEn:
    "Hello, you are speaking with an AI calling assistant for Alex. They are in a meeting right now. How may I help or take a message for them?",
  greetingHi:
    "नमस्ते, आप Alex के AI कॉलिंग असिस्टेंट से बात कर रहे हैं। वे अभी एक मीटिंग में हैं। मैं आपकी क्या मदद कर सकता हूँ या उनके लिए कोई संदेश लिख लूँ?",
  customInstructions:
    "For parcel or food deliveries, politely ask them to leave the package at the reception desk. For urgent family calls, ask for a brief reason and reassure them Alex will call back soon. Always keep answers concise.",
  aiDisclosureEnabled: true,
  maskPhoneNumbers: false,
  saveTranscripts: true,
  retentionDays: 30,
  quietHoursEnabled: false,
  quietHoursStart: "22:30",
  quietHoursEnd: "07:00",
  handsFreeListening: true,
  whatsappNumber: "",
  whatsappAutoPrepare: true,
  whatsappReportLanguage: "hi",
  whatsappIncludeTranscript: true,
};

export const NUMBER_PRESET_TEMPLATES: Array<Omit<PhoneRule, "id" | "createdAt">> = [
  {
    name: "Delivery Desk",
    phone: "+91 98100 00001",
    label: "Delivery",
    enabled: true,
    rule: "custom_script",
    preferredLanguage: "hi",
    customScript: "Ask them to hand the parcel to building security or reception and confirm the order ID.",
  },
  {
    name: "Office Reception",
    phone: "+91 98100 00002",
    label: "Work",
    enabled: true,
    rule: "auto_handle",
    preferredLanguage: "en",
    customScript: "",
  },
  {
    name: "Home Family Line",
    phone: "+91 98100 00003",
    label: "Family",
    enabled: false,
    rule: "bypass",
    preferredLanguage: "auto",
    customScript: "",
  },
];

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadConfig(): AssistantConfig {
  if (typeof window === "undefined") return DEFAULT_CONFIG;
  const saved = safeParse<Partial<AssistantConfig>>(localStorage.getItem(CONFIG_KEY), {});
  return { ...DEFAULT_CONFIG, ...saved };
}

export function saveConfig(config: AssistantConfig): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

export function loadPhoneRules(): PhoneRule[] {
  if (typeof window === "undefined") return [];
  return safeParse<PhoneRule[]>(localStorage.getItem(NUMBERS_KEY), []);
}

export function savePhoneRules(rules: PhoneRule[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(NUMBERS_KEY, JSON.stringify(rules));
}

export function loadCallHistory(retentionDays = 30): CallRecord[] {
  if (typeof window === "undefined") return [];
  const list = safeParse<CallRecord[]>(localStorage.getItem(HISTORY_KEY), []);
  if (!retentionDays || retentionDays <= 0) return list;
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  return list.filter((rec) => {
    const t = Date.parse(rec.startedAt);
    return Number.isNaN(t) || t >= cutoff;
  });
}

export function saveCallHistory(records: CallRecord[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(HISTORY_KEY, JSON.stringify(records));
}

export function loadChatHistory(): ChatMessage[] {
  if (typeof window === "undefined") return [];
  return safeParse<ChatMessage[]>(localStorage.getItem(CHAT_KEY), []);
}

export function saveChatHistory(messages: ChatMessage[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CHAT_KEY, JSON.stringify(messages));
}

export function wipeAllLocalData(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CONFIG_KEY);
  localStorage.removeItem(NUMBERS_KEY);
  localStorage.removeItem(HISTORY_KEY);
  localStorage.removeItem(CHAT_KEY);
}

export function maskPhone(phone: string, enabled: boolean): string {
  if (!enabled) return phone;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  const last4 = digits.slice(-4);
  return `•••• •••• ${last4}`;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function normalizeWhatsAppDigits(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function isValidWhatsAppNumber(raw: string): boolean {
  const digits = normalizeWhatsAppDigits(raw);
  return digits.length >= 10 && digits.length <= 15;
}

export function buildWhatsAppDraftUrl(number: string, message: string): string | null {
  const digits = normalizeWhatsAppDigits(number);
  if (digits.length < 10 || digits.length > 15) return null;
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${digits}?text=${encoded}`;
}

export function buildPlainTextTranscript(record: CallRecord, maskNumbers = false): string {
  const displayPhone = maskPhone(record.callerPhone, maskNumbers);
  const header = [
    "MAHBOOB AI – Smart Calling Assistant - Complete Call Conversation",
    `Caller: ${record.callerName}`,
    `Phone: ${displayPhone}`,
    `Date: ${new Date(record.startedAt).toLocaleString()}`,
    `Duration: ${formatDuration(record.durationSec)}`,
    `Intent: ${record.callerIntent}`,
    `Urgent: ${record.urgent ? "Yes" : "No"}`,
    `Callback Suggested: ${record.callbackSuggested ? "Yes" : "No"}`,
    `AI Disclosure Played: ${record.disclosurePlayed ? "Yes" : "No"}`,
    "",
    "Summary:",
    record.summary,
  ];

  if (record.actionItems.length > 0) {
    header.push("", "Action Items:", ...record.actionItems.map((item) => `- ${item}`));
  }

  header.push("", "Conversation Transcript:");
  if (record.messages.length === 0) {
    header.push("(Transcript saving was disabled for this call.)");
  } else {
    for (const msg of record.messages) {
      const who = msg.role === "assistant" ? "AI Assistant" : record.callerName;
      const time = new Date(msg.timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      header.push(`[${time}] ${who}: ${msg.text}`);
    }
  }

  return header.join("\n");
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildFallbackWhatsAppReport(
  record: Pick<
    CallRecord,
    | "callerName"
    | "callerPhone"
    | "startedAt"
    | "durationSec"
    | "summary"
    | "callerIntent"
    | "actionItems"
    | "urgent"
    | "callbackSuggested"
    | "messages"
  >,
  language: "auto" | "en" | "hi" = "hi",
  includeTranscript = true
): string {
  const isHindi = language === "hi";
  const lines: string[] = [
    isHindi ? "*AI कॉल रिपोर्ट*" : "*AI Call Report*",
    `${isHindi ? "कॉलर" : "Caller"}: ${record.callerName} (${record.callerPhone})`,
    `${isHindi ? "समय" : "Time"}: ${new Date(record.startedAt).toLocaleString()} (${formatDuration(record.durationSec)})`,
    `${isHindi ? "विषय" : "Intent"}: ${record.callerIntent}${record.urgent ? (isHindi ? " · ज़रूरी" : " · Urgent") : ""}`,
    "",
    `${isHindi ? "सारांश" : "Summary"}: ${record.summary}`,
  ];

  if (record.actionItems.length > 0) {
    lines.push(
      "",
      isHindi ? "*ज़रूरी काम:*" : "*Action Items:*",
      ...record.actionItems.map((item) => `• ${item}`)
    );
  }

  if (record.callbackSuggested) {
    lines.push(
      "",
      isHindi ? "सलाह: इस कॉलर को वापस कॉल करें।" : "Suggestion: Consider calling this person back."
    );
  }

  if (includeTranscript && record.messages.length > 0) {
    lines.push("", isHindi ? "*पूरी बातचीत:*" : "*Full Conversation:*");
    for (const msg of record.messages) {
      lines.push(`${msg.role === "assistant" ? "AI" : record.callerName}: ${msg.text}`);
    }
  }

  lines.push(
    "",
    isHindi
      ? "_नोट: यह रिपोर्ट MAHBOOB AI – Smart Calling Assistant प्रोटोटाइप द्वारा तैयार की गई है।_"
      : "_Note: Prepared by MAHBOOB AI – Smart Calling Assistant prototype._"
  );

  return lines.join("\n");
}

