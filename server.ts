import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  buildLocalCallFallbackReply,
  buildLocalCommandFallback,
  buildLocalSummarizeFallback,
  getApiErrorInfo,
  isQuotaError,
  parseRetryAfterSeconds,
  type IncomingConfig,
  type IncomingHistoryMessage,
} from "./server/quotaAndFallbacks.ts";
import {
  buildExotelPassthruPayload,
  buildTwilioIncomingTwiml,
  buildTwilioReplyTwiml,
  detectCallLanguage,
  isGoodbyePhrase,
  isValidBridgeToken,
  isWhatsAppCloudConfigured,
  normalizeE164Digits,
} from "./server/telephonyBridge.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface IncomingContactRule {
  name?: string;
  phone?: string;
  rule?: string;
  customScript?: string;
  preferredLanguage?: "auto" | "en" | "hi";
}

let textQuotaCooldownUntil = 0;
let ttsQuotaCooldownUntil = 0;
const recentGeminiTimestamps: number[] = [];

function recordGeminiRequest(): void {
  const now = Date.now();
  recentGeminiTimestamps.push(now);
  while (recentGeminiTimestamps.length > 0 && now - recentGeminiTimestamps[0] > 60_000) {
    recentGeminiTimestamps.shift();
  }
}

function getQuotaStatus() {
  const now = Date.now();
  while (recentGeminiTimestamps.length > 0 && now - recentGeminiTimestamps[0] > 60_000) {
    recentGeminiTimestamps.shift();
  }
  const textRetryAfterSec = Math.max(0, Math.ceil((textQuotaCooldownUntil - now) / 1000));
  const ttsRetryAfterSec = Math.max(0, Math.ceil((ttsQuotaCooldownUntil - now) / 1000));
  return {
    limited: textRetryAfterSec > 0,
    retryAfterSec: textRetryAfterSec,
    ttsLimited: ttsRetryAfterSec > 0,
    ttsRetryAfterSec,
    rpmUsed: recentGeminiTimestamps.length,
  };
}



async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries?: number; channel?: "text" | "tts" } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const channel = options.channel ?? "text";
  let attempt = 0;
  while (true) {
    try {
      recordGeminiRequest();
      return await fn();
    } catch (err) {
      const e = err as { status?: number; code?: number; message?: string };
      const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : 0;
      const msg = e?.message || "";
      if (isQuotaError(err)) {
        const retrySec = parseRetryAfterSeconds(msg);
        const until = Date.now() + retrySec * 1000;
        if (channel === "tts") {
          ttsQuotaCooldownUntil = Math.max(ttsQuotaCooldownUntil, until);
        } else {
          textQuotaCooldownUntil = Math.max(textQuotaCooldownUntil, until);
        }
        throw err;
      }
      const isTransient = status === 503 || status === 500 || /UNAVAILABLE|overloaded|high demand/i.test(msg);
      if (!isTransient || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}



function buildSystemInstruction(
  config: IncomingConfig,
  language: "auto" | "en" | "hi",
  callerName: string,
  contactRule: IncomingContactRule | null,
  isGreeting: boolean
): string {
  const owner = (config.ownerName || "the owner").trim();
  const tone = (config.tone || "polite and warm").trim();
  const availability = (config.availabilityContext || "unavailable right now").trim();
  const customRules = (config.customInstructions || "").trim();
  const disclosureOn = config.aiDisclosureEnabled !== false;

  const languageRule =
    language === "hi"
      ? "Respond strictly in natural, warm, intelligent conversational Hindi using Devanagari script (e.g., नमस्ते, जी बिल्कुल, मैं समझ गया). Listen closely to details like names, times, dates, order numbers, or urgency, and politely confirm them before offering to pass the message to the owner."
      : language === "en"
        ? "Respond strictly in clear, natural conversational English. Keep sentences short and warm like a real phone call. Confirm key details like names, times, and urgency."
        : "Auto-detect the caller's language. If the caller speaks Hindi or Hinglish, reply naturally in intelligent conversational Hindi (Devanagari script). If the caller speaks English, reply naturally in English. For the very first greeting when language is auto, use a brief bilingual Hindi + English greeting.";

  const contactNote = contactRule?.customScript
    ? `Special instruction specifically for caller "${contactRule.name || callerName}": ${contactRule.customScript}`
    : contactRule?.name
      ? `The caller is a saved contact named "${contactRule.name}" with rule "${contactRule.rule || "auto_handle"}".`
      : `The caller is "${callerName || "an unknown caller"}".`;

  const disclosureRule = disclosureOn
    ? "PRIVACY DISCLOSURE REQUIREMENT: On the first turn of the call, you MUST clearly and politely inform the caller that they are speaking with an AI calling assistant answering on behalf of the owner. Do not pretend to be a human."
    : "Caller disclosure setting is turned off by the user. Still be honest if asked directly whether you are an AI assistant.";

  const greetingTemplate =
    isGreeting && language === "en" && config.greetingEn
      ? `Use this customized opening greeting as your guide: "${config.greetingEn}"`
      : isGreeting && language === "hi" && config.greetingHi
        ? `Use this customized Hindi opening greeting as your guide: "${config.greetingHi}"`
        : "";

  return [
    `You are MAHBOOB AI, the Smart Calling Assistant answering a phone call on behalf of ${owner}.`,
    `Voice persona & tone: ${tone}.`,
    `Owner availability right now: ${availability}.`,
    contactNote,
    customRules ? `User's custom response rules & FAQs:\n${customRules}` : "",
    disclosureRule,
    greetingTemplate,
    languageRule,
    "Keep every spoken reply concise (1 to 3 natural sentences, max ~45 words) so it sounds fast, human-friendly, and natural over a phone call.",
    "Never use markdown, bullet points, emojis, or stage directions in the reply text.",
    "Return JSON strictly matching the schema.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildApp() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: false }));

  app.get("/favicon.ico", (_req, res) => {
    const iconPath = path.resolve(__dirname, "public", "icon.svg");
    if (fs.existsSync(iconPath)) {
      res.type("image/svg+xml").sendFile(iconPath);
      return;
    }
    res.status(204).end();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      quotaStatus: getQuotaStatus(),
    });
  });

  app.post("/api/call/respond", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        });
      }

      const body = req.body ?? {};
      const isGreeting = Boolean(body.isGreeting);
      const callerMessage = typeof body.callerMessage === "string" ? body.callerMessage.trim() : "";
      const language: "auto" | "en" | "hi" =
        body.language === "hi" || body.language === "en" ? body.language : "auto";
      const callerName = typeof body.callerName === "string" ? body.callerName.trim() : "Caller";
      const history: IncomingHistoryMessage[] = Array.isArray(body.history)
        ? body.history
            .filter(
              (m: IncomingHistoryMessage) =>
                m && (m.role === "caller" || m.role === "assistant") && typeof m.text === "string"
            )
            .slice(-14)
        : [];
      const config: IncomingConfig = body.config && typeof body.config === "object" ? body.config : {};
      const contactRule: IncomingContactRule | null =
        body.contactRule && typeof body.contactRule === "object" ? body.contactRule : null;

      if (!isGreeting && !callerMessage) {
        return res.status(400).json({ error: "callerMessage is required when isGreeting is false." });
      }

      const systemInstruction = buildSystemInstruction(
        config,
        language,
        callerName,
        contactRule,
        isGreeting
      );

      const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];

      for (const turn of history) {
        contents.push({
          role: turn.role === "caller" ? "user" : "model",
          parts: [{ text: turn.text }],
        });
      }

      if (isGreeting) {
        contents.push({
          role: "user",
          parts: [
            {
              text: `[Incoming call connected from ${callerName}. Deliver your opening phone greeting now.]`,
            },
          ],
        });
      } else {
        contents.push({
          role: "user",
          parts: [{ text: callerMessage }],
        });
      }

      const quota = getQuotaStatus();
      if (quota.limited) {
        return res.json({
          ...buildLocalCallFallbackReply(config, language, callerName, callerMessage, isGreeting),
          fallbackUsed: true,
          retryAfterSec: quota.retryAfterSec,
          fallbackReason: `API quota limit active (${quota.retryAfterSec}s cooldown) — backup assistant reply used.`,
        });
      }

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: "Short natural spoken reply with no markdown or emojis.",
                },
                detectedLanguage: {
                  type: Type.STRING,
                  description: "Language of the reply: 'en', 'hi', or 'bilingual'.",
                },
                intent: {
                  type: Type.STRING,
                  description:
                    "Short 1-3 word intent classification like 'Delivery', 'Meeting Request', 'Personal Check-in', 'Urgent Matter', 'General Inquiry', or 'Greeting'.",
                },
                shouldTakeMessage: {
                  type: Type.BOOLEAN,
                  description: "True if the caller still needs to leave details or a callback message.",
                },
              },
              required: ["reply", "detectedLanguage", "intent", "shouldTakeMessage"],
            },
          },
        })
      );

      const rawText = (response.text ?? "").trim();
      const parsed = JSON.parse(rawText) as {
        reply?: string;
        detectedLanguage?: string;
        intent?: string;
        shouldTakeMessage?: boolean;
      };

      const reply = (parsed.reply || "").trim();
      if (!reply) {
        return res.status(502).json({ error: "Model returned an empty response." });
      }

      const detectedLanguage =
        parsed.detectedLanguage === "hi" || parsed.detectedLanguage === "bilingual"
          ? parsed.detectedLanguage
          : "en";

      return res.json({
        reply,
        detectedLanguage,
        intent: parsed.intent || "General Inquiry",
        shouldTakeMessage: Boolean(parsed.shouldTakeMessage),
        disclosureIncluded: isGreeting && config.aiDisclosureEnabled !== false,
        fallbackUsed: false,
      });
    } catch (err) {
      const info = getApiErrorInfo(err);
      console.error("[/api/call/respond]", err);
      if (info.status === 429 || info.status === 503) {
        const body = req.body ?? {};
        const fallback = buildLocalCallFallbackReply(
          body.config && typeof body.config === "object" ? body.config : {},
          body.language === "hi" || body.language === "en" ? body.language : "auto",
          typeof body.callerName === "string" ? body.callerName.trim() : "Caller",
          typeof body.callerMessage === "string" ? body.callerMessage.trim() : "",
          Boolean(body.isGreeting)
        );
        return res.json({
          ...fallback,
          fallbackUsed: true,
          retryAfterSec: info.retryAfterSec || 15,
          fallbackReason: info.message,
        });
      }
      return res.status(info.status).json({ error: info.message, code: info.code, retryAfterSec: info.retryAfterSec });
    }
  });

  app.post("/api/call/tts", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        });
      }

      const body = req.body ?? {};
      const text = typeof body.text === "string" ? body.text.trim() : "";
      const language = typeof body.language === "string" ? body.language : "en";
      const allowedVoices = new Set(["Kore", "Zephyr", "Puck", "Charon", "Fenrir"]);
      const voiceName = allowedVoices.has(body.voiceName) ? body.voiceName : "Kore";

      if (!text) {
        return res.status(400).json({ error: "text is required for speech synthesis." });
      }

      const stylePrompt =
        language === "hi"
          ? "Warm, clear, natural Indian Hindi phone assistant speaking politely at a calm pace"
          : language === "bilingual"
            ? "Warm, natural bilingual English and Hindi phone assistant speaking clearly at a calm pace"
            : "Warm, clear, natural professional phone assistant speaking calmly and politely";

      const quota = getQuotaStatus();
      if (quota.ttsLimited) {
        return res.status(429).json({
          error: `Voice TTS quota cooldown (${quota.ttsRetryAfterSec}s). Using device voice fallback.`,
          code: "QUOTA_EXCEEDED",
          retryAfterSec: quota.ttsRetryAfterSec,
        });
      }

      const response = await withGeminiRetry(
        () =>
          ttsAi.models.generateContent({
            model: "gemini-3.8-flash-lite-tts",
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: text.slice(0, 600),
                    speechMetadata: {
                      style: stylePrompt,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        { maxRetries: 1, channel: "tts" }
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: "No audio data returned from TTS model." });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
      });
    } catch (err) {
      const info = getApiErrorInfo(err);
      console.error("[/api/call/tts]", err);
      return res.status(info.status).json({ error: info.message, code: info.code, retryAfterSec: info.retryAfterSec });
    }
  });

  app.post("/api/call/summarize", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        });
      }

      const body = req.body ?? {};
      const transcript: IncomingHistoryMessage[] = Array.isArray(body.transcript)
        ? body.transcript.filter(
            (m: IncomingHistoryMessage) =>
              m && (m.role === "caller" || m.role === "assistant") && typeof m.text === "string"
          )
        : [];
      const callerName = typeof body.callerName === "string" ? body.callerName : "Caller";
      const callerPhone = typeof body.callerPhone === "string" ? body.callerPhone : "Unknown";
      const reportLanguage: "auto" | "en" | "hi" =
        body.reportLanguage === "en" || body.reportLanguage === "hi" ? body.reportLanguage : "hi";
      const includeTranscript = body.includeTranscript !== false;
      const durationSec = typeof body.durationSec === "number" ? Math.max(0, Math.round(body.durationSec)) : 0;

      if (transcript.length === 0) {
        return res.status(400).json({ error: "transcript is required." });
      }

      const formatted = transcript
        .map((m) => `${m.role === "caller" ? callerName : "AI Assistant"}: ${m.text}`)
        .join("\n");

      const reportLangRule =
        reportLanguage === "hi"
          ? "Write whatsappReport in clear, natural Hindi (Devanagari script)."
          : reportLanguage === "en"
            ? "Write whatsappReport in clear, concise English."
            : "Write whatsappReport bilingually with a short Hindi summary followed by an English summary.";

      const quota = getQuotaStatus();
      if (quota.limited) {
        return res.json(
          buildLocalSummarizeFallback(
            transcript,
            callerName,
            callerPhone,
            durationSec,
            reportLanguage,
            includeTranscript
          )
        );
      }

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `Summarize this phone call handled by the AI Smart Calling Assistant and prepare a ready-to-send WhatsApp report.\n\nCaller: ${callerName}\nPhone: ${callerPhone}\nDuration Seconds: ${durationSec}\nInclude Transcript In WhatsApp Report: ${includeTranscript ? "Yes" : "No"}\n\nTranscript:\n${formatted}`,
          config: {
            systemInstruction: `You create accurate post-call reports for the phone owner. ${reportLangRule} Format whatsappReport cleanly for WhatsApp using short lines and minimal asterisks (*bold* headings only). Include caller name, number, intent, urgency, concise summary, and action items. If Include Transcript is Yes, append the full conversation text cleanly at the bottom of whatsappReport. Keep summary in clear English for the History list.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description: "1 to 2 sentence summary of who called and what they wanted.",
                },
                callerIntent: {
                  type: Type.STRING,
                  description: "Short label like 'Delivery Update', 'Meeting Scheduling', 'Urgent Request', 'Inquiry'.",
                },
                actionItems: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Up to 3 short action items for the owner.",
                },
                urgent: {
                  type: Type.BOOLEAN,
                  description: "True if the caller sounded urgent or asked for an immediate callback.",
                },
                callbackSuggested: {
                  type: Type.BOOLEAN,
                  description: "True if the owner should call back.",
                },
                whatsappReport: {
                  type: Type.STRING,
                  description: "Formatted WhatsApp post-call report message ready for the owner to review and send.",
                },
              },
              required: [
                "summary",
                "callerIntent",
                "actionItems",
                "urgent",
                "callbackSuggested",
                "whatsappReport",
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json({
        summary: parsed.summary || "Call completed with AI assistant.",
        callerIntent: parsed.callerIntent || "General Inquiry",
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.slice(0, 3) : [],
        urgent: Boolean(parsed.urgent),
        callbackSuggested: Boolean(parsed.callbackSuggested),
        whatsappReport: typeof parsed.whatsappReport === "string" ? parsed.whatsappReport.trim() : "",
        fallbackUsed: false,
      });
    } catch (err) {
      const info = getApiErrorInfo(err);
      console.error("[/api/call/summarize]", err);
      if (info.status === 429 || info.status === 503) {
        const body = req.body ?? {};
        const transcript: IncomingHistoryMessage[] = Array.isArray(body.transcript)
          ? body.transcript.filter(
              (m: IncomingHistoryMessage) =>
                m && (m.role === "caller" || m.role === "assistant") && typeof m.text === "string"
            )
          : [];
        return res.json(
          buildLocalSummarizeFallback(
            transcript,
            typeof body.callerName === "string" ? body.callerName : "Caller",
            typeof body.callerPhone === "string" ? body.callerPhone : "Unknown",
            typeof body.durationSec === "number" ? Math.max(0, Math.round(body.durationSec)) : 0,
            body.reportLanguage === "en" || body.reportLanguage === "hi" ? body.reportLanguage : "hi",
            body.includeTranscript !== false
          )
        );
      }
      return res.status(info.status).json({ error: info.message, code: info.code, retryAfterSec: info.retryAfterSec });
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        });
      }

      const body = req.body ?? {};
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const language: "auto" | "en" | "hi" =
        body.language === "hi" || body.language === "en" ? body.language : "auto";
      const ownerName = typeof body.ownerName === "string" ? body.ownerName.trim() : "the user";
      const history: Array<{ role: "user" | "assistant"; text: string }> = Array.isArray(body.history)
        ? body.history
            .filter(
              (m: { role?: string; text?: string }) =>
                m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string"
            )
            .slice(-14)
        : [];

      if (!message) {
        return res.status(400).json({ error: "message is required." });
      }

      const langRule =
        language === "hi"
          ? "Reply strictly in clear, natural Hindi (Devanagari script)."
          : language === "en"
            ? "Reply strictly in clear, helpful English."
            : "Match the user's language naturally: reply in Hindi (Devanagari) for Hindi/Hinglish queries, and in English for English queries.";

      const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
      for (const turn of history) {
        contents.push({
          role: turn.role === "user" ? "user" : "model",
          parts: [{ text: turn.text }],
        });
      }
      contents.push({ role: "user", parts: [{ text: message }] });

      const quota = getQuotaStatus();
      if (quota.limited) {
        return res.status(429).json({
          error: `API quota limit reached. Please wait ${quota.retryAfterSec}s before retrying.`,
          code: "QUOTA_EXCEEDED",
          retryAfterSec: quota.retryAfterSec,
        });
      }

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents,
          config: {
            systemInstruction: `You are MAHBOOB AI, an intelligent personal AI voice and chat assistant helping ${ownerName}. Answer general questions clearly, accurately, and concisely like a top AI assistant. Be warm and practical. ${langRule} Avoid markdown noise unless truly helpful for readability. Return JSON strictly matching the schema.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: "Helpful, natural response text.",
                },
                detectedLanguage: {
                  type: Type.STRING,
                  description: "Language of the reply: 'en', 'hi', or 'bilingual'.",
                },
              },
              required: ["reply", "detectedLanguage"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        reply?: string;
        detectedLanguage?: string;
      };
      const reply = (parsed.reply || "").trim();
      if (!reply) {
        return res.status(502).json({ error: "Model returned an empty chat reply." });
      }

      const detectedLanguage =
        parsed.detectedLanguage === "hi" || parsed.detectedLanguage === "bilingual"
          ? parsed.detectedLanguage
          : "en";

      return res.json({ reply, detectedLanguage });
    } catch (err) {
      const info = getApiErrorInfo(err);
      console.error("[/api/chat]", err);
      return res.status(info.status).json({ error: info.message, code: info.code, retryAfterSec: info.retryAfterSec });
    }
  });

  app.post("/api/command/parse", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
        });
      }

      const body = req.body ?? {};
      const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
      const language: "auto" | "en" | "hi" =
        body.language === "hi" || body.language === "en" ? body.language : "auto";
      const contacts: Array<{ id?: string; name?: string; phone?: string }> = Array.isArray(
        body.contacts
      )
        ? body.contacts.slice(0, 40)
        : [];

      if (!transcript) {
        return res.status(400).json({ error: "transcript is required." });
      }

      const contactsSummary =
        contacts.length > 0
          ? contacts.map((c) => `- ${c.name || "Unnamed"}: ${c.phone || ""}`).join("\n")
          : "(No saved contacts yet)";

      const quota = getQuotaStatus();
      if (quota.limited) {
        return res.json({
          ...buildLocalCommandFallback(transcript, contacts),
          fallbackUsed: true,
          retryAfterSec: quota.retryAfterSec,
        });
      }

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `User voice command: "${transcript}"\n\nSaved contacts:\n${contactsSummary}\n\nPreferred language: ${language}`,
          config: {
            systemInstruction:
              "You interpret voice commands for the MAHBOOB AI – Smart Calling Assistant app in Hindi, Hinglish, or English. Map clear intents to one action:\n- 'navigate': open a screen (targetTab: 'home' | 'numbers' | 'simulator' | 'chat' | 'history' | 'settings', optional settingsSubTab: 'responses' | 'whatsapp' | 'privacy' | 'android').\n- 'call_contact': user wants to call a contact (e.g., 'Rahul ko call karo', 'Call Delivery Desk'). Fill contactName and contactPhone (from saved contacts if matched, else empty string). NEVER imply the call has already started; spokenConfirmation should ask the user to confirm permission on screen.\n- 'search_contact': user wants to find/search a contact by name or number. Fill searchQuery.\n- 'toggle_assistant': turn AI calling assistant ON or OFF. Fill assistantEnabled true/false.\n- 'set_language': switch default language to 'hi', 'en', or 'auto'. Fill languageMode.\n- 'open_incoming_test': user wants to test/preview an incoming call screen.\n- 'open_chat_with_query': general question or ChatGPT-style prompt (e.g. 'What is...', 'Explain...', 'Kya hota hai...'). Put the user's question in chatPrompt.\n- 'unknown': unclear command.\nAlways write a short, natural spokenConfirmation matching the user's language (Hindi Devanagari for Hindi/Hinglish commands, English for English commands).",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                action: {
                  type: Type.STRING,
                  description:
                    "One of: navigate, call_contact, search_contact, toggle_assistant, set_language, open_incoming_test, open_chat_with_query, unknown",
                },
                targetTab: {
                  type: Type.STRING,
                  description: "home, numbers, simulator, chat, history, settings, or empty string",
                },
                settingsSubTab: {
                  type: Type.STRING,
                  description: "responses, whatsapp, privacy, android, or empty string",
                },
                contactName: {
                  type: Type.STRING,
                  description: "Matched or spoken contact name, or empty string.",
                },
                contactPhone: {
                  type: Type.STRING,
                  description: "Matched contact phone number, or empty string.",
                },
                searchQuery: {
                  type: Type.STRING,
                  description: "Search term for contact search, or empty string.",
                },
                assistantEnabled: {
                  type: Type.BOOLEAN,
                  description: "True to enable assistant, false to pause (only used for toggle_assistant).",
                },
                languageMode: {
                  type: Type.STRING,
                  description: "hi, en, auto, or empty string.",
                },
                chatPrompt: {
                  type: Type.STRING,
                  description: "Question to send to AI Chat, or empty string.",
                },
                spokenConfirmation: {
                  type: Type.STRING,
                  description: "Short natural confirmation sentence in Hindi or English.",
                },
              },
              required: ["action", "spokenConfirmation"],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? "{}").trim());
      return res.json({ ...parsed, fallbackUsed: false });
    } catch (err) {
      const info = getApiErrorInfo(err);
      console.error("[/api/command/parse]", err);
      if (info.status === 429 || info.status === 503) {
        const body = req.body ?? {};
        const transcript = typeof body.transcript === "string" ? body.transcript.trim() : "";
        const contacts: Array<{ id?: string; name?: string; phone?: string }> = Array.isArray(
          body.contacts
        )
          ? body.contacts.slice(0, 40)
          : [];
        return res.json({
          ...buildLocalCommandFallback(transcript, contacts),
          fallbackUsed: true,
          retryAfterSec: info.retryAfterSec || 15,
        });
      }
      return res.status(info.status).json({ error: info.message, code: info.code, retryAfterSec: info.retryAfterSec });
    }
  });

  app.get("/api/telephony/status", (req, res) => {
    const base = (process.env.APP_URL || `${req.protocol}://${req.get("host") || "localhost:3000"}`).replace(/\/+$/, "");
    const tokenProtected = Boolean(process.env.TELEPHONY_WEBHOOK_TOKEN?.trim());
    return res.json({
      ok: true,
      twilioIncomingUrl: `${base}/api/telephony/twilio/incoming`,
      twilioTurnUrl: `${base}/api/telephony/twilio/turn`,
      exotelIncomingUrl: `${base}/api/telephony/exotel/incoming`,
      whatsappSendUrl: `${base}/api/whatsapp/send-report`,
      whatsappCloudConfigured: isWhatsAppCloudConfigured(process.env),
      webhookTokenProtected: tokenProtected,
      recordingEnabled: false,
      quotaStatus: getQuotaStatus(),
    });
  });

  app.post("/api/telephony/twilio/incoming", (req, res) => {
    const providedHeader = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : undefined;
    const providedQuery = typeof req.query.token === "string" ? req.query.token : undefined;
    if (!isValidBridgeToken(process.env.TELEPHONY_WEBHOOK_TOKEN, providedHeader, providedQuery)) {
      return res.status(401).type("text/plain").send("Unauthorized telephony webhook token.");
    }

    const base = (process.env.APP_URL || `${req.protocol}://${req.get("host") || "localhost:3000"}`).replace(/\/+$/, "");
    const langParam = req.query.lang === "en" ? "en" : "hi";
    const ownerName = process.env.DEFAULT_OWNER_NAME?.trim() || "Mahboob";
    const tokenSuffix = providedQuery ? `&token=${encodeURIComponent(providedQuery)}` : "";
    const xml = buildTwilioIncomingTwiml({
      ownerName,
      language: langParam,
      actionUrl: `${base}/api/telephony/twilio/turn?lang=${langParam}${tokenSuffix}`,
    });
    return res.status(200).type("text/xml").send(xml);
  });

  app.post("/api/telephony/twilio/turn", async (req, res) => {
    const providedHeader = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : undefined;
    const providedQuery = typeof req.query.token === "string" ? req.query.token : undefined;
    if (!isValidBridgeToken(process.env.TELEPHONY_WEBHOOK_TOKEN, providedHeader, providedQuery)) {
      return res.status(401).type("text/plain").send("Unauthorized telephony webhook token.");
    }

    const base = (process.env.APP_URL || `${req.protocol}://${req.get("host") || "localhost:3000"}`).replace(/\/+$/, "");
    const ownerName = process.env.DEFAULT_OWNER_NAME?.trim() || "Mahboob";
    const speechText = typeof req.body?.SpeechResult === "string" ? req.body.SpeechResult.trim() : "";
    const callerName = typeof req.body?.From === "string" ? req.body.From.trim() : "Caller";
    const langHint: "auto" | "hi" | "en" =
      req.query.lang === "en" ? "en" : req.query.lang === "hi" ? "hi" : "auto";
    const detectedLang = detectCallLanguage(speechText, langHint);
    const tokenSuffix = providedQuery ? `&token=${encodeURIComponent(providedQuery)}` : "";
    const actionUrl = `${base}/api/telephony/twilio/turn?lang=${detectedLang}${tokenSuffix}`;
    const endCall = speechText.length > 0 && isGoodbyePhrase(speechText);

    if (!speechText) {
      const xml = buildTwilioReplyTwiml({
        reply:
          detectedLang === "hi"
            ? "Maaf kijiye, main aapki aawaz saaf nahi sun paya. Kripya dobara boliye."
            : "Sorry, I could not hear that clearly. Please repeat your message.",
        language: detectedLang,
        actionUrl,
        endCall: false,
      });
      return res.status(200).type("text/xml").send(xml);
    }

    const quota = getQuotaStatus();
    if (!process.env.GEMINI_API_KEY || quota.limited) {
      const fallback = buildLocalCallFallbackReply(
        { ownerName, aiDisclosureEnabled: true },
        detectedLang,
        callerName,
        speechText,
        false
      );
      const xml = buildTwilioReplyTwiml({
        reply: fallback.reply,
        language: fallback.detectedLanguage === "en" ? "en" : "hi",
        actionUrl,
        endCall,
      });
      return res.status(200).type("text/xml").send(xml);
    }

    try {
      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: `Caller said over phone: "${speechText}". Reply briefly (1-2 natural sentences) in ${detectedLang === "hi" ? "Hindi" : "English"} as MAHBOOB AI for ${ownerName}. Do not use markdown or emojis.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );
      const replyText = (response.text ?? "").trim() ||
        (detectedLang === "hi"
          ? "Dhanyawad, maine aapka sandesh note kar liya hai."
          : "Thank you, I have noted your message.");
      const xml = buildTwilioReplyTwiml({
        reply: replyText,
        language: detectedLang,
        actionUrl,
        endCall,
      });
      return res.status(200).type("text/xml").send(xml);
    } catch (err) {
      console.error("[/api/telephony/twilio/turn]", err);
      const fallback = buildLocalCallFallbackReply(
        { ownerName, aiDisclosureEnabled: true },
        detectedLang,
        callerName,
        speechText,
        false
      );
      const xml = buildTwilioReplyTwiml({
        reply: fallback.reply,
        language: fallback.detectedLanguage === "en" ? "en" : "hi",
        actionUrl,
        endCall,
      });
      return res.status(200).type("text/xml").send(xml);
    }
  });

  app.get("/api/telephony/exotel/incoming", (req, res) => {
    const providedHeader = typeof req.headers["x-bridge-token"] === "string" ? req.headers["x-bridge-token"] : undefined;
    const providedQuery = typeof req.query.token === "string" ? req.query.token : undefined;
    if (!isValidBridgeToken(process.env.TELEPHONY_WEBHOOK_TOKEN, providedHeader, providedQuery)) {
      return res.status(401).json({ error: "Unauthorized telephony webhook token." });
    }
    const base = (process.env.APP_URL || `${req.protocol}://${req.get("host") || "localhost:3000"}`).replace(/\/+$/, "");
    const ownerName = process.env.DEFAULT_OWNER_NAME?.trim() || "Mahboob";
    return res.json(buildExotelPassthruPayload({ ownerName, webhookBaseUrl: base }));
  });

  app.post("/api/whatsapp/send-report", async (req, res) => {
    const body = req.body ?? {};
    const rawTo = typeof body.to === "string" ? body.to : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const toDigits = normalizeE164Digits(rawTo);

    if (toDigits.length < 7 || toDigits.length > 15) {
      return res.status(400).json({ ok: false, error: "Invalid WhatsApp recipient number." });
    }
    if (!message || message.length > 4000) {
      return res.status(400).json({ ok: false, error: "Report message must be 1 to 4000 characters." });
    }

    if (!isWhatsAppCloudConfigured(process.env)) {
      return res.status(503).json({
        ok: false,
        configured: false,
        error:
          "Meta WhatsApp Business Cloud API is not configured on the server. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable background delivery, or use the pre-filled wa.me draft button.",
      });
    }

    try {
      const token = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
      const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
      const graphRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toDigits,
          type: "text",
          text: { preview_url: false, body: message },
        }),
      });
      const graphData = (await graphRes.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };
      if (!graphRes.ok) {
        return res.status(graphRes.status).json({
          ok: false,
          configured: true,
          error: graphData.error?.message || "WhatsApp Cloud API rejected the message.",
        });
      }
      return res.json({
        ok: true,
        configured: true,
        messageId: graphData.messages?.[0]?.id || null,
      });
    } catch (err) {
      console.error("[/api/whatsapp/send-report]", err);
      return res.status(502).json({
        ok: false,
        configured: true,
        error: err instanceof Error ? err.message : "Failed to reach Meta WhatsApp Cloud API.",
      });
    }
  });

  return app;
}

async function startServer() {
  const app = buildApp();

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MAHBOOB AI – Smart Calling Assistant running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
