import { describe, expect, it } from "vitest";
import {
  buildLocalCallFallbackReply,
  buildLocalCommandFallback,
  buildLocalSummarizeFallback,
  extractErrorText,
  getApiErrorInfo,
  isQuotaError,
  parseRetryAfterSeconds,
} from "../server/quotaAndFallbacks";

describe("Quota & error handling helpers", () => {
  it("extracts readable message from JSON-wrapped Gemini errors", () => {
    const raw = JSON.stringify({ error: { message: "Model is overloaded" } });
    expect(extractErrorText(raw)).toBe("Model is overloaded");
    expect(extractErrorText("Plain error text")).toBe("Plain error text");
  });

  it("parses retry delay seconds accurately from multiple formats", () => {
    expect(parseRetryAfterSeconds("Please retry in 12.2s.")).toBe(13);
    expect(parseRetryAfterSeconds('{"retryDelay":"30s"}')).toBe(30);
    expect(parseRetryAfterSeconds("Unknown rate limit")).toBe(20);
  });

  it("identifies quota errors from status code or message", () => {
    expect(isQuotaError({ status: 429, message: "Too many requests" })).toBe(true);
    expect(isQuotaError({ message: "RESOURCE_EXHAUSTED quota hit" })).toBe(true);
    expect(isQuotaError({ status: 400, message: "Bad request" })).toBe(false);
  });

  it("maps API errors to friendly status, code, and retryAfterSec", () => {
    const quota = getApiErrorInfo({ status: 429, message: "Please retry in 9s" });
    expect(quota.status).toBe(429);
    expect(quota.code).toBe("QUOTA_EXCEEDED");
    expect(quota.retryAfterSec).toBe(9);

    const busy = getApiErrorInfo({ status: 503, message: "UNAVAILABLE" });
    expect(busy.status).toBe(503);
    expect(busy.code).toBe("SERVICE_BUSY");
  });
});

describe("Bilingual backup call replies (Hindi & English)", () => {
  it("includes AI identity disclosure on Hindi greeting when enabled", () => {
    const result = buildLocalCallFallbackReply(
      { ownerName: "Mahboob", aiDisclosureEnabled: true },
      "hi",
      "Rahul",
      "",
      true
    );
    expect(result.detectedLanguage).toBe("hi");
    expect(result.disclosureIncluded).toBe(true);
    expect(result.reply).toContain("AI");
    expect(result.reply).toContain("Mahboob");
  });

  it("respects disabled disclosure on English greeting", () => {
    const result = buildLocalCallFallbackReply(
      { ownerName: "Mahboob", aiDisclosureEnabled: false },
      "en",
      "John",
      "",
      true
    );
    expect(result.detectedLanguage).toBe("en");
    expect(result.disclosureIncluded).toBe(false);
    expect(result.reply).toContain("John");
  });

  it("detects urgent Hindi caller intent accurately", () => {
    const result = buildLocalCallFallbackReply(
      { ownerName: "Mahboob" },
      "auto",
      "Amit",
      "भाई बहुत जरूरी काम है जल्दी कॉल बैक करो",
      false
    );
    expect(result.detectedLanguage).toBe("hi");
    expect(result.intent).toBe("Urgent Matter");
  });

  it("detects English delivery intent accurately", () => {
    const result = buildLocalCallFallbackReply(
      { ownerName: "Mahboob" },
      "en",
      "Courier",
      "Your parcel delivery is waiting at the main gate.",
      false
    );
    expect(result.detectedLanguage).toBe("en");
    expect(result.intent).toBe("Delivery");
  });
});

describe("Local Hindi/Hinglish/English command parser fallback", () => {
  const contacts = [{ id: "1", name: "Rahul Sharma", phone: "+91 98111 22233" }];

  it("matches contact call intent with permission prompt (never claims call started)", () => {
    const cmd = buildLocalCommandFallback("Rahul ko call karo", contacts);
    expect(cmd.action).toBe("call_contact");
    expect(cmd.contactName).toBe("Rahul Sharma");
    expect(cmd.contactPhone).toBe("+91 98111 22233");
    expect(cmd.spokenConfirmation).toContain("अनुमति");
  });

  it("handles navigation, assistant toggle, and language commands", () => {
    expect(buildLocalCommandFallback("History kholo", contacts)).toMatchObject({
      action: "navigate",
      targetTab: "history",
    });
    expect(buildLocalCommandFallback("Turn off assistant", contacts)).toMatchObject({
      action: "toggle_assistant",
      assistantEnabled: false,
    });
    expect(buildLocalCommandFallback("Switch to Hindi", contacts)).toMatchObject({
      action: "set_language",
      languageMode: "hi",
    });
  });
});

describe("Post-call summary & WhatsApp report fallback", () => {
  it("builds a Hindi WhatsApp report with transcript and urgent flag", () => {
    const report = buildLocalSummarizeFallback(
      [
        { role: "assistant", text: "नमस्ते, मैं AI असिस्टेंट हूँ।" },
        { role: "caller", text: "मेरा पार्सल गेट पर है, जल्दी आ जाओ।" },
      ],
      "Delivery",
      "+919800000000",
      30,
      "hi",
      true
    );
    expect(report.urgent).toBe(true);
    expect(report.fallbackUsed).toBe(true);
    expect(report.whatsappReport).toContain("कॉल रिपोर्ट");
    expect(report.whatsappReport).toContain("मेरा पार्सल गेट पर है");
  });

  it("omits transcript section when includeTranscript is false", () => {
    const report = buildLocalSummarizeFallback(
      [{ role: "caller", text: "Check tomorrow meeting time." }],
      "Office",
      "+919800000001",
      15,
      "en",
      false
    );
    expect(report.callerIntent).toBe("Meeting Scheduling");
    expect(report.whatsappReport).not.toContain("Transcript:");
  });
});
