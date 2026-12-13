export interface IncomingHistoryMessage {
  role: "caller" | "assistant";
  text: string;
}

export interface IncomingConfig {
  ownerName?: string;
  tone?: string;
  availabilityContext?: string;
  customInstructions?: string;
  greetingEn?: string;
  greetingHi?: string;
  aiDisclosureEnabled?: boolean;
  defaultLanguage?: "auto" | "en" | "hi";
}

export function extractErrorText(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string }; message?: string };
      return parsed.error?.message || parsed.message || rawMessage;
    } catch {
      return rawMessage;
    }
  }
  return rawMessage;
}

export function parseRetryAfterSeconds(raw: string): number {
  const secMatch = raw.match(/retry(?:\s+in|\s+after|Delay["']?\s*[:=]\s*["']?)\s*(\d+(?:\.\d+)?)\s*s?/i);
  if (secMatch) {
    const val = Math.ceil(Number(secMatch[1]));
    if (Number.isFinite(val) && val > 0 && val <= 120) return val;
  }
  return 20;
}

export function isQuotaError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : 0;
  const msg = e?.message || "";
  return status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg);
}

export function getApiErrorInfo(err: unknown): {
  status: number;
  message: string;
  retryAfterSec?: number;
  code?: string;
} {
  const e = err as { status?: number; code?: number; message?: string };
  const rawMessage = extractErrorText(e?.message || "Unexpected Gemini API error");
  const numericStatus =
    typeof e?.status === "number"
      ? e.status
      : typeof e?.code === "number" && e.code >= 400 && e.code < 600
        ? e.code
        : 500;

  if (/API_KEY_INVALID|API key not valid/i.test(rawMessage)) {
    return {
      status: 400,
      code: "API_KEY_INVALID",
      message: "Gemini API key is invalid. Please check your key in Settings > Secrets.",
    };
  }
  if (/PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      code: "PERMISSION_DENIED",
      message: "Gemini API permission denied. Please verify your key in Settings > Secrets.",
    };
  }
  if (numericStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    const retryAfterSec = parseRetryAfterSeconds(rawMessage);
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      retryAfterSec,
      message: `API quota limit reached. Please wait about ${retryAfterSec}s before trying again.`,
    };
  }
  if (numericStatus === 503 || /UNAVAILABLE|high demand/i.test(rawMessage)) {
    return {
      status: 503,
      code: "SERVICE_BUSY",
      retryAfterSec: 10,
      message: "The AI service is briefly busy. Please tap retry in a moment.",
    };
  }
  return { status: numericStatus, message: rawMessage };
}

export function buildLocalCallFallbackReply(
  config: IncomingConfig,
  language: "auto" | "en" | "hi",
  callerName: string,
  callerMessage: string,
  isGreeting: boolean
): {
  reply: string;
  detectedLanguage: "en" | "hi" | "bilingual";
  intent: string;
  shouldTakeMessage: boolean;
  disclosureIncluded: boolean;
} {
  const owner = (config.ownerName || "the owner").trim();
  const disclosureOn = config.aiDisclosureEnabled !== false;
  const hasDevanagari = /[\u0900-\u097F]/.test(callerMessage);
  const useHindi =
    language === "hi" ||
    (language === "auto" &&
      (hasDevanagari ||
        isGreeting ||
        /\b(namaste|hello|bhai|haan|ji|kya|hai|call|baat|delivery|parcel)\b/i.test(callerMessage)));

  if (isGreeting) {
    if (language === "en") {
      return {
        reply: disclosureOn
          ? `Hello ${callerName}, you are speaking with the AI calling assistant for ${owner}. ${owner} is unavailable right now. Please share your message and I will note it down.`
          : `Hello ${callerName}, ${owner} is unavailable right now. Please leave a short message and I will pass it on.`,
        detectedLanguage: "en",
        intent: "Greeting",
        shouldTakeMessage: true,
        disclosureIncluded: disclosureOn,
      };
    }
    if (language === "hi") {
      return {
        reply: disclosureOn
          ? `नमस्ते ${callerName} जी, मैं ${owner} की तरफ़ से उनका AI कॉलिंग असिस्टेंट बोल रहा हूँ। वे अभी उपलब्ध नहीं हैं। कृपया अपना संदेश बताइए, मैं नोट कर लेता हूँ।`
          : `नमस्ते ${callerName} जी, ${owner} अभी उपलब्ध नहीं हैं। कृपया अपना संदेश बताइए।`,
        detectedLanguage: "hi",
        intent: "Greeting",
        shouldTakeMessage: true,
        disclosureIncluded: disclosureOn,
      };
    }
    return {
      reply: disclosureOn
        ? `नमस्ते ${callerName}, मैं ${owner} का AI कॉलिंग असिस्टेंट हूँ। Hello, ${owner} is unavailable right now. कृपया अपना संदेश बताएं।`
        : `नमस्ते ${callerName}, ${owner} अभी उपलब्ध नहीं हैं। Please leave your message.`,
      detectedLanguage: "bilingual",
      intent: "Greeting",
      shouldTakeMessage: true,
      disclosureIncluded: disclosureOn,
    };
  }

  const urgent = /urgent|emergency|jaldi|zaroori|जरूरी|तुरंत|जल्दी|immediately/i.test(callerMessage);
  const delivery = /delivery|parcel|courier|gate|package|डिलीवरी|पार्सल|गेट/i.test(callerMessage);
  const meeting = /meeting|time|schedule|appointment|मीटिंग|समय/i.test(callerMessage);
  const intent = urgent ? "Urgent Matter" : delivery ? "Delivery" : meeting ? "Meeting Request" : "Message Taken";

  if (useHindi) {
    const reply = urgent
      ? `जी ${callerName} जी, मैंने आपका ज़रूरी संदेश नोट कर लिया है। मैं ${owner} को तुरंत कॉल बैक करने के लिए इसकी जानकारी दे दूँगा।`
      : delivery
        ? `जी धन्यवाद, पार्सल/डिलीवरी का संदेश नोट कर लिया है। कृपया बता दें कि क्या कोई OTP या नाम लिखना है? मैं ${owner} को बता दूँगा।`
        : meeting
          ? `जी ठीक है, मैंने मीटिंग के बारे में आपका संदेश नोट कर लिया है। ${owner} उपलब्ध होते ही आपको समय की पुष्टि कर देंगे।`
          : `जी बिल्कुल, मैंने आपका संदेश नोट कर लिया है। ${owner} उपलब्ध होते ही आपसे संपर्क करेंगे। क्या कुछ और बताना है?`;
    return {
      reply,
      detectedLanguage: "hi",
      intent,
      shouldTakeMessage: true,
      disclosureIncluded: false,
    };
  }

  const reply = urgent
    ? `Thank you ${callerName}. I have marked your message as urgent and will pass it to ${owner} for a callback as soon as possible.`
    : delivery
      ? `Thank you for calling about the delivery. I have noted your update for ${owner}.`
      : meeting
        ? `Got it, I have noted your meeting request and ${owner} will confirm the time with you shortly.`
        : `Thank you ${callerName}, I have noted your message for ${owner}. Anything else you would like me to include?`;
  return {
    reply,
    detectedLanguage: "en",
    intent,
    shouldTakeMessage: true,
    disclosureIncluded: false,
  };
}

export function buildLocalCommandFallback(
  transcript: string,
  contacts: Array<{ id?: string; name?: string; phone?: string }>
) {
  const q = transcript.trim();
  const lower = q.toLowerCase();
  const isHindi =
    /[\u0900-\u097F]/.test(q) || /\b(kholo|karo|band|chalu|dhoondo|batao|call|mera)\b/i.test(lower);

  if (/\b(incoming|ring)\b|इनकमिंग|टेस्ट कॉल/i.test(lower)) {
    return {
      action: "open_incoming_test",
      spokenConfirmation: isHindi
        ? "इनकमिंग कॉल टेस्ट स्क्रीन खोल रहा हूँ।"
        : "Opening the incoming call preview screen.",
    };
  }
  if (/\b(history|logs?|transcripts?)\b|हिस्ट्री|रिकॉर्ड/i.test(lower)) {
    return {
      action: "navigate",
      targetTab: "history",
      spokenConfirmation: isHindi ? "कॉल हिस्ट्री खोल रहा हूँ।" : "Opening Call History.",
    };
  }
  if (/\b(settings?|android|setup|whatsapp|privacy)\b|सेटिंग/i.test(lower)) {
    const sub = /android|setup/i.test(lower)
      ? "android"
      : /whatsapp/i.test(lower)
        ? "whatsapp"
        : /privacy/i.test(lower)
          ? "privacy"
          : "responses";
    return {
      action: "navigate",
      targetTab: "settings",
      settingsSubTab: sub,
      spokenConfirmation: isHindi ? "सेटिंग्स खोल रहा हूँ।" : "Opening Settings.",
    };
  }
  if (/\b(chat|chatgpt)\b|चैट/i.test(lower)) {
    return {
      action: "navigate",
      targetTab: "chat",
      spokenConfirmation: isHindi ? "AI चैट खोल रहा हूँ।" : "Opening AI Chat.",
    };
  }
  if (/\b(home|dashboard)\b|होम/i.test(lower)) {
    return {
      action: "navigate",
      targetTab: "home",
      spokenConfirmation: isHindi ? "होम स्क्रीन खोल रहा हूँ।" : "Opening Home.",
    };
  }
  if (/\b(turn off|pause|disable|stop assistant)\b|बंद करो|पॉज़/i.test(lower)) {
    return {
      action: "toggle_assistant",
      assistantEnabled: false,
      spokenConfirmation: isHindi ? "AI असिस्टेंट को पॉज़ कर दिया है।" : "Assistant paused.",
    };
  }
  if (/\b(turn on|enable|start assistant|activate)\b|चालू करो|ऑन करो/i.test(lower)) {
    return {
      action: "toggle_assistant",
      assistantEnabled: true,
      spokenConfirmation: isHindi ? "AI असिस्टेंट चालू कर दिया है।" : "Assistant activated.",
    };
  }
  if (/\b(hindi)\b|हिन्दी|हिंदी/i.test(lower)) {
    return {
      action: "set_language",
      languageMode: "hi",
      spokenConfirmation: "भाषा हिंदी कर दी गई है।",
    };
  }
  if (/\b(english)\b|इंग्लिश/i.test(lower)) {
    return {
      action: "set_language",
      languageMode: "en",
      spokenConfirmation: "Language switched to English.",
    };
  }
  if (/\b(call|dial)\b|कॉल करो|कॉल लगाओ/i.test(lower)) {
    const matched = contacts.find((c) => {
      const name = (c.name || "").trim().toLowerCase();
      if (!name) return false;
      const firstWord = name.split(/\s+/)[0];
      return lower.includes(name) || (firstWord.length >= 3 && lower.includes(firstWord));
    });
    const cleanName =
      matched?.name ||
      q.replace(/\b(ko|call|karo|lagao|dial|please)\b|कॉल|करो|लगाओ|को/gi, "").trim() ||
      "Caller";
    return {
      action: "call_contact",
      contactName: cleanName,
      contactPhone: matched?.phone || "",
      spokenConfirmation: isHindi
        ? `${cleanName} को कॉल करने के लिए स्क्रीन पर अनुमति दें।`
        : `Please confirm permission on screen to call ${cleanName}.`,
    };
  }
  if (/\b(search|find)\b|खोजो|ढूंढो/i.test(lower)) {
    const searchQuery = q
      .replace(/\b(search|find|contact|number|ko|dhoondo|khojo)\b|खोजो|ढूंढो/gi, "")
      .trim();
    return {
      action: "search_contact",
      searchQuery,
      spokenConfirmation: isHindi
        ? `${searchQuery || "कॉन्टैक्ट"} खोज रहा हूँ।`
        : `Searching contacts for ${searchQuery || "all"}.`,
    };
  }
  if (/\b(numbers?|contacts?)\b|कॉन्टैक्ट|नंबर/i.test(lower)) {
    return {
      action: "navigate",
      targetTab: "numbers",
      spokenConfirmation: isHindi ? "कॉन्टैक्ट लिस्ट खोल रहा हूँ।" : "Opening Contacts.",
    };
  }
  return {
    action: "open_chat_with_query",
    chatPrompt: q,
    spokenConfirmation: isHindi
      ? "इसे AI चैट में खोल रहा हूँ।"
      : "Opening that question in AI Chat.",
  };
}

export function buildLocalSummarizeFallback(
  transcript: IncomingHistoryMessage[],
  callerName: string,
  callerPhone: string,
  durationSec: number,
  reportLanguage: "auto" | "en" | "hi",
  includeTranscript: boolean
) {
  const callerTexts = transcript
    .filter((m) => m.role === "caller")
    .map((m) => m.text)
    .join(" ");
  const urgent = /urgent|emergency|jaldi|zaroori|जरूरी|तुरंत|जल्दी|immediately/i.test(callerTexts);
  const delivery = /delivery|parcel|gate|courier|पार्सल|डिलीवरी/i.test(callerTexts);
  const meeting = /meeting|time|schedule|मीटिंग|समय/i.test(callerTexts);
  const callerIntent = urgent
    ? "Urgent Request"
    : delivery
      ? "Delivery Update"
      : meeting
        ? "Meeting Scheduling"
        : "General Inquiry";
  const lastCallerLine = transcript.filter((m) => m.role === "caller").slice(-1)[0]?.text || "";
  const summary = lastCallerLine
    ? `${callerName} said: "${lastCallerLine.slice(0, 120)}"`
    : `Call handled with ${callerName} (${transcript.length} turns).`;
  const lines = transcript
    .map((m) => `${m.role === "caller" ? callerName : "AI Assistant"}: ${m.text}`)
    .join("\n");
  const header =
    reportLanguage === "en"
      ? `*MAHBOOB AI – Call Report*\nCaller: ${callerName}\nNumber: ${callerPhone}\nDuration: ${durationSec}s\nIntent: ${callerIntent}\nUrgent: ${urgent ? "Yes" : "No"}\n\n*Summary:*\n${summary}`
      : `*MAHBOOB AI – कॉल रिपोर्ट*\nकॉलर: ${callerName}\nनंबर: ${callerPhone}\nसमय: ${durationSec} सेकंड\nविषय: ${callerIntent}\nज़रूरी: ${urgent ? "हाँ" : "नहीं"}\n\n*सारांश:*\n${summary}`;
  const whatsappReport = includeTranscript
    ? `${header}\n\n*पूरी बातचीत / Transcript:*\n${lines}`
    : header;
  return {
    summary,
    callerIntent,
    actionItems: urgent ? ["Call back immediately"] : ["Review transcript and follow up if needed"],
    urgent,
    callbackSuggested: urgent || meeting || Boolean(lastCallerLine),
    whatsappReport,
    fallbackUsed: true,
  };
}
