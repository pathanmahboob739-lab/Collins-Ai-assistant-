export type AppTab = "home" | "numbers" | "chat" | "simulator" | "history" | "settings";

export type SettingsSubTab = "responses" | "whatsapp" | "privacy" | "android";

export type LanguageMode = "auto" | "en" | "hi";

export type ActivationScope = "selected" | "unknown" | "all";

export type NumberRuleAction = "auto_handle" | "ask_first" | "bypass" | "custom_script";

export type AssistantTone = "polite" | "brief" | "friendly";

export type GeminiVoiceName = "Kore" | "Zephyr" | "Puck" | "Charon" | "Fenrir";

export interface PhoneRule {
  id: string;
  name: string;
  phone: string;
  label: string;
  enabled: boolean;
  rule: NumberRuleAction;
  preferredLanguage: LanguageMode;
  customScript: string;
  createdAt: string;
}

export interface AssistantConfig {
  enabled: boolean;
  activationScope: ActivationScope;
  defaultLanguage: LanguageMode;
  ownerName: string;
  tone: AssistantTone;
  voiceName: GeminiVoiceName;
  voiceOutputEnabled: boolean;
  availabilityContext: string;
  greetingEn: string;
  greetingHi: string;
  customInstructions: string;
  aiDisclosureEnabled: boolean;
  maskPhoneNumbers: boolean;
  saveTranscripts: boolean;
  retentionDays: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  handsFreeListening: boolean;
  whatsappNumber: string;
  whatsappAutoPrepare: boolean;
  whatsappReportLanguage: LanguageMode;
  whatsappIncludeTranscript: boolean;
}

export interface CallMessage {
  id: string;
  role: "caller" | "assistant";
  text: string;
  timestamp: string;
  detectedLanguage?: "en" | "hi" | "bilingual";
  intent?: string;
  disclosureIncluded?: boolean;
  fallbackUsed?: boolean;
}

export interface CallRecord {
  id: string;
  callerName: string;
  callerPhone: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  languageMode: LanguageMode;
  detectedLanguages: string[];
  summary: string;
  callerIntent: string;
  actionItems: string[];
  urgent: boolean;
  callbackSuggested: boolean;
  disclosurePlayed: boolean;
  whatsappReport?: string;
  source: "prototype_simulator";
  messages: CallMessage[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  detectedLanguage?: "en" | "hi" | "bilingual";
}

export interface VoiceCommandResult {
  action:
    | "navigate"
    | "call_contact"
    | "search_contact"
    | "toggle_assistant"
    | "set_language"
    | "open_incoming_test"
    | "open_chat_with_query"
    | "unknown";
  targetTab?: string;
  settingsSubTab?: string;
  contactName?: string;
  contactPhone?: string;
  searchQuery?: string;
  assistantEnabled?: boolean;
  languageMode?: string;
  chatPrompt?: string;
  spokenConfirmation: string;
  fallbackUsed?: boolean;
  retryAfterSec?: number;
}

export const VOICE_OPTIONS: Array<{
  id: GeminiVoiceName;
  label: string;
  description: string;
}> = [
  { id: "Kore", label: "Kore", description: "Warm & balanced" },
  { id: "Zephyr", label: "Zephyr", description: "Light & clear" },
  { id: "Puck", label: "Puck", description: "Energetic & friendly" },
  { id: "Charon", label: "Charon", description: "Calm & deep" },
  { id: "Fenrir", label: "Fenrir", description: "Direct & confident" },
];

export const RULE_ACTION_LABELS: Record<NumberRuleAction, string> = {
  auto_handle: "AI Auto-Handle",
  ask_first: "Ask First",
  bypass: "Bypass AI",
  custom_script: "Custom Script",
};

export const TONE_LABELS: Record<AssistantTone, string> = {
  polite: "Polite & Warm",
  brief: "Brief & Professional",
  friendly: "Casual & Friendly",
};

export const LANGUAGE_LABELS: Record<LanguageMode, string> = {
  auto: "Auto (EN / HI)",
  en: "English",
  hi: "Hindi (हिन्दी)",
};
