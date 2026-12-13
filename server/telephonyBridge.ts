export interface TwimlOptions {
  ownerName: string;
  language?: "auto" | "hi" | "en";
  actionUrl: string;
}

export interface TwimlReplyOptions {
  reply: string;
  language: "hi" | "en";
  actionUrl: string;
  endCall: boolean;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function detectCallLanguage(
  text: string,
  hint: "auto" | "hi" | "en" = "auto"
): "hi" | "en" {
  if (hint === "hi") return "hi";
  if (hint === "en") return "en";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (/\b(namaste|hello|bhai|ji|kaise|nahi|haan|mera|aap|kal|batao|baje|paise|order|ghar|call karo|baat)\b/i.test(text)) {
    return /namaste|bhai|ji|kaise|nahi|haan|mera|aap|kal|batao|baje|paise|ghar|baat/i.test(text)
      ? "hi"
      : "en";
  }
  return "hi";
}

export function isGoodbyePhrase(text: string): boolean {
  return /\b(bye|goodbye|alvida|dhanyawad|thank you|thanks|rakhta hoon|rakhti hoon|ok bye|theek hai bye)\b|धन्यवाद|अलविदा|नमस्ते जी|रखता हूँ|रखती हूँ/i.test(
    text
  );
}

export function getTwilioSpeechLang(language: "hi" | "en"): "hi-IN" | "en-IN" {
  return language === "hi" ? "hi-IN" : "en-IN";
}

export function buildTwilioIncomingTwiml(opts: TwimlOptions): string {
  const owner = (opts.ownerName || "Mahboob").trim() || "Mahboob";
  const lang: "hi" | "en" = opts.language === "en" ? "en" : "hi";
  const speechLang = getTwilioSpeechLang(lang);
  const greeting =
    lang === "hi"
      ? `Namaste, aap ${owner} ke AI calling assistant MAHBOOB AI se baat kar rahe hain. Kripya apna sandesh bataiye.`
      : `Hello, you are speaking with MAHBOOB AI, the AI calling assistant for ${owner}. Please share your message.`;
  const fallback =
    lang === "hi"
      ? "Koi aawaz nahi mili. Dhanyawad, main call samapt kar raha hoon."
      : "I did not hear anything. Thank you, ending the call now.";

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Response>`,
    `  <Gather input="speech" language="${speechLang}" speechTimeout="auto" action="${escapeXml(opts.actionUrl)}" method="POST">`,
    `    <Say language="${speechLang}">${escapeXml(greeting)}</Say>`,
    `  </Gather>`,
    `  <Say language="${speechLang}">${escapeXml(fallback)}</Say>`,
    `  <Hangup/>`,
    `</Response>`,
  ].join("\n");
}

export function buildTwilioReplyTwiml(opts: TwimlReplyOptions): string {
  const speechLang = getTwilioSpeechLang(opts.language);
  const safeReply = escapeXml(opts.reply);

  if (opts.endCall) {
    const closing =
      opts.language === "hi"
        ? "Aapka sandesh note kar liya gaya hai. Dhanyawad."
        : "Your message has been noted. Thank you and goodbye.";
    return [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<Response>`,
      `  <Say language="${speechLang}">${safeReply}</Say>`,
      `  <Say language="${speechLang}">${escapeXml(closing)}</Say>`,
      `  <Hangup/>`,
      `</Response>`,
    ].join("\n");
  }

  const promptAgain =
    opts.language === "hi"
      ? "Kya aap kuch aur kehna chahenge?"
      : "Is there anything else you would like me to note?";

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<Response>`,
    `  <Gather input="speech" language="${speechLang}" speechTimeout="auto" action="${escapeXml(opts.actionUrl)}" method="POST">`,
    `    <Say language="${speechLang}">${safeReply}</Say>`,
    `    <Say language="${speechLang}">${escapeXml(promptAgain)}</Say>`,
    `  </Gather>`,
    `  <Hangup/>`,
    `</Response>`,
  ].join("\n");
}

export function buildExotelPassthruPayload(opts: {
  ownerName: string;
  webhookBaseUrl: string;
}): {
  assistant: string;
  disclosure: string;
  languageOptions: string[];
  recordingEnabled: boolean;
  twilioCompatibleTurnUrl: string;
} {
  const base = opts.webhookBaseUrl.replace(/\/+$/, "");
  const owner = (opts.ownerName || "Mahboob").trim() || "Mahboob";
  return {
    assistant: "MAHBOOB AI",
    disclosure: `Namaste, you are speaking with MAHBOOB AI, the AI calling assistant for ${owner}.`,
    languageOptions: ["hi-IN", "en-IN"],
    recordingEnabled: false,
    twilioCompatibleTurnUrl: `${base}/api/telephony/twilio/turn`,
  };
}

export function isWhatsAppCloudConfigured(env: Record<string, string | undefined>): boolean {
  return Boolean(env.WHATSAPP_ACCESS_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim());
}

export function normalizeE164Digits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function isValidBridgeToken(
  expectedToken: string | undefined,
  providedHeader: string | undefined,
  providedQuery: string | undefined
): boolean {
  const expected = expectedToken?.trim();
  if (!expected) return true;
  const candidate = (providedHeader || providedQuery || "").trim();
  return candidate.length > 0 && candidate === expected;
}
