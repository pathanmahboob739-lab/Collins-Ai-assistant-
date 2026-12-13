import { describe, expect, it } from "vitest";
import {
  buildExotelPassthruPayload,
  buildTwilioIncomingTwiml,
  buildTwilioReplyTwiml,
  detectCallLanguage,
  escapeXml,
  isGoodbyePhrase,
  isValidBridgeToken,
  isWhatsAppCloudConfigured,
  normalizeE164Digits,
} from "../server/telephonyBridge";

describe("telephonyBridge", () => {
  it("escapes XML characters safely to prevent TwiML injection", () => {
    expect(escapeXml(`Hi <Caller> & "Friend" 'test'`)).toBe(
      "Hi &lt;Caller&gt; &amp; &quot;Friend&quot; &apos;test&apos;"
    );
  });

  it("detects Hindi, Hinglish, and English call text accurately", () => {
    expect(detectCallLanguage("नमस्ते मुझे कॉल करना है")).toBe("hi");
    expect(detectCallLanguage("Bhai kal baje baat karo")).toBe("hi");
    expect(detectCallLanguage("Please tell him the parcel arrived", "en")).toBe("en");
  });

  it("recognizes Hindi and English goodbye phrases", () => {
    expect(isGoodbyePhrase("Okay thank you, bye!")).toBe(true);
    expect(isGoodbyePhrase("धन्यवाद, अब रखता हूँ")).toBe(true);
    expect(isGoodbyePhrase("Can you tell him I called about delivery?")).toBe(false);
  });

  it("builds valid Twilio incoming TwiML with AI disclosure and zero silent recording", () => {
    const xml = buildTwilioIncomingTwiml({
      ownerName: "Mahboob & Co",
      language: "hi",
      actionUrl: "https://example.run.app/api/telephony/twilio/turn?token=abc&lang=hi",
    });
    expect(xml).toContain("<Response>");
    expect(xml).toContain("MAHBOOB AI");
    expect(xml).toContain("Mahboob &amp; Co");
    expect(xml).toContain('language="hi-IN"');
    expect(xml).toContain("token=abc&amp;lang=hi");
    expect(xml).not.toContain("<Record");
  });

  it("builds reply TwiML with Hangup when endCall is true and Gather when continuing", () => {
    const hangupXml = buildTwilioReplyTwiml({
      reply: "Dhanyawad!",
      language: "hi",
      actionUrl: "https://example.run.app/api/telephony/twilio/turn",
      endCall: true,
    });
    expect(hangupXml).toContain("<Hangup/>");
    expect(hangupXml).not.toContain("<Gather");

    const loopXml = buildTwilioReplyTwiml({
      reply: "Sure, I have noted your message.",
      language: "en",
      actionUrl: "https://example.run.app/api/telephony/twilio/turn",
      endCall: false,
    });
    expect(loopXml).toContain("<Gather");
    expect(loopXml).toContain('language="en-IN"');
  });

  it("returns Exotel metadata with recording disabled and honest WhatsApp/token checks", () => {
    const exotel = buildExotelPassthruPayload({
      ownerName: "Mahboob",
      webhookBaseUrl: "https://example.run.app/",
    });
    expect(exotel.recordingEnabled).toBe(false);
    expect(exotel.twilioCompatibleTurnUrl).toBe(
      "https://example.run.app/api/telephony/twilio/turn"
    );

    expect(isWhatsAppCloudConfigured({})).toBe(false);
    expect(
      isWhatsAppCloudConfigured({
        WHATSAPP_ACCESS_TOKEN: "tok",
        WHATSAPP_PHONE_NUMBER_ID: "12345",
      })
    ).toBe(true);
    expect(normalizeE164Digits("+91 98765-43210")).toBe("919876543210");

    expect(isValidBridgeToken(undefined, undefined, undefined)).toBe(true);
    expect(isValidBridgeToken("secret", undefined, undefined)).toBe(false);
    expect(isValidBridgeToken("secret", "secret", undefined)).toBe(true);
    expect(isValidBridgeToken("secret", undefined, "secret")).toBe(true);
  });
});
