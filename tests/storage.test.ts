import { describe, expect, it } from "vitest";
import {
  buildFallbackWhatsAppReport,
  buildPlainTextTranscript,
  buildWhatsAppDraftUrl,
  formatDuration,
  isValidWhatsAppNumber,
  maskPhone,
} from "../src/lib/storage";
import type { CallRecord } from "../src/types";

describe("Storage & privacy utilities", () => {
  it("masks phone numbers when privacy masking is enabled", () => {
    expect(maskPhone("+91 98765 43210", true)).toBe("•••• •••• 3210");
    expect(maskPhone("+91 98765 43210", false)).toBe("+91 98765 43210");
    expect(maskPhone("123", true)).toBe("••••");
  });

  it("formats call durations accurately", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(125.4)).toBe("2:05");
    expect(formatDuration(-10)).toBe("0:00");
  });

  it("validates WhatsApp numbers and builds safe wa.me draft links", () => {
    expect(isValidWhatsAppNumber("+91 98765 43210")).toBe(true);
    expect(isValidWhatsAppNumber("12345")).toBe(false);
    expect(buildWhatsAppDraftUrl("123", "Hello")).toBeNull();
    expect(buildWhatsAppDraftUrl("+91 98765 43210", "नमस्ते Rahul")).toBe(
      `https://wa.me/919876543210?text=${encodeURIComponent("नमस्ते Rahul")}`
    );
  });

  it("builds masked plain-text transcripts and bilingual WhatsApp reports", () => {
    const record: CallRecord = {
      id: "r1",
      callerName: "Rahul",
      callerPhone: "+91 98111 22233",
      startedAt: "2026-12-12T10:00:00.000Z",
      endedAt: "2026-12-12T10:01:05.000Z",
      durationSec: 65,
      languageMode: "hi",
      detectedLanguages: ["Hindi"],
      summary: "Asked for callback regarding meeting.",
      callerIntent: "Meeting Request",
      actionItems: ["Call Rahul back"],
      urgent: false,
      callbackSuggested: true,
      disclosurePlayed: true,
      source: "prototype_simulator",
      messages: [
        {
          id: "m1",
          role: "assistant",
          text: "नमस्ते, मैं AI असिस्टेंट हूँ।",
          timestamp: "2026-12-12T10:00:02.000Z",
        },
        {
          id: "m2",
          role: "caller",
          text: "मीटिंग के बारे में कॉल बैक करवा दें।",
          timestamp: "2026-12-12T10:00:20.000Z",
        },
      ],
    };

    const txt = buildPlainTextTranscript(record, true);
    expect(txt).toContain("•••• •••• 2233");
    expect(txt).not.toContain("98111");
    expect(txt).toContain("AI Disclosure Played: Yes");
    expect(txt).toContain("मीटिंग के बारे में");

    const waHi = buildFallbackWhatsAppReport(record, "hi", true);
    expect(waHi).toContain("*AI कॉल रिपोर्ट*");
    expect(waHi).toContain("*पूरी बातचीत:*");
  });
});
