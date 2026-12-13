import { describe, expect, it } from "vitest";
import { getAndroidBridgeFiles } from "../src/lib/androidBridgeKit";

describe("Android Native Calling Integration Kit", () => {
  it("generates all required Kotlin/XML/README files bound to backend URL", () => {
    const files = getAndroidBridgeFiles("https://mahboob-ai.example.run.app/");
    const names = files.map((f) => f.filename);
    expect(names).toContain("AndroidManifest.xml");
    expect(names).toContain("AiCallScreeningService.kt");
    expect(names).toContain("AiPermissionHelper.kt");
    expect(names).toContain("MahboobAiBridgeClient.kt");
    expect(names).toContain("README_ANDROID_SETUP.md");

    const manifest = files.find((f) => f.filename === "AndroidManifest.xml")!.content;
    expect(manifest).toContain("android.permission.RECORD_AUDIO");
    expect(manifest).toContain("android.permission.READ_CONTACTS");
    expect(manifest).toContain("android.permission.READ_CALL_LOG");
    expect(manifest).toContain("android.permission.ANSWER_PHONE_CALLS");
    expect(manifest).toContain("android.telecom.CallScreeningService");
    expect(manifest).toContain("android.telecom.InCallService");

    const bridge = files.find((f) => f.filename === "MahboobAiBridgeClient.kt")!.content;
    expect(bridge).toContain("https://mahboob-ai.example.run.app");
    expect(bridge).not.toContain("mahboob-ai.example.run.app//");
    expect(bridge).toContain("conn.responseCode == 429");
    expect(bridge).toContain("retryAfterSec");
  });
});
