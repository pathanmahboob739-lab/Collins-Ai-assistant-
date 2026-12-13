import { afterEach, describe, expect, it, vi } from "vitest";
import { getTtsCooldownRemaining, synthesizeAndPlay } from "../src/lib/audio";

describe("TTS backup voice & quota cooldown", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("activates cooldown on 429 and skips repeat TTS API calls until cooldown expires", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        error: "API quota limit reached",
        retryAfterSec: 12,
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    let started = false;
    let ended = false;
    const first = await synthesizeAndPlay(
      "नमस्ते राहुल जी",
      "hi",
      "Kore",
      () => {
        started = true;
      },
      () => {
        ended = true;
      }
    );

    expect(started).toBe(true);
    expect(ended).toBe(true);
    expect(first.engine).toBe("browser-fallback");
    expect(first.quotaCooldown).toBe(true);
    expect(first.retryAfterSec).toBe(12);
    expect(getTtsCooldownRemaining()).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second call during cooldown must bypass fetch directly
    const second = await synthesizeAndPlay("Hello Rahul", "en", "Kore");
    expect(second.engine).toBe("browser-fallback");
    expect(second.quotaCooldown).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Advance past cooldown window
    vi.advanceTimersByTime(13_000);
    expect(getTtsCooldownRemaining()).toBe(0);
  });
});
