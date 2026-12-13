import { useCallback, useEffect, useRef, useState } from "react";

export type MicPermissionStatus = "unknown" | "granted" | "denied" | "prompt" | "unsupported";

export function useMicPermission() {
  const [status, setStatus] = useState<MicPermissionStatus>("unknown");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);

  const stopMicTest = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsTesting(false);
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported");
      return;
    }

    let mounted = true;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          if (!mounted) return;
          setStatus(perm.state);
          perm.onchange = () => {
            if (mounted) {
              setStatus(perm.state);
              if (perm.state === "granted") setErrorMessage(null);
            }
          };
        })
        .catch(() => {
          if (mounted) setStatus("prompt");
        });
    } else {
      setStatus("prompt");
    }

    return () => {
      mounted = false;
      stopMicTest();
    };
  }, [stopMicTest]);

  const explainError = (err: unknown): string => {
    const name = (err as { name?: string })?.name || "";
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      return "Microphone access was blocked. On Android Chrome, tap the lock/tune icon in the address bar → Permissions → Microphone → Allow, then retry. If viewing inside a preview frame, open the shared app link directly in Chrome.";
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError") {
      return "No microphone was found on this device. Connect a mic or use text input to test calls.";
    }
    if (name === "NotReadableError" || name === "TrackStartError") {
      return "Your microphone is busy in another app. Close other calling/recording apps and try again.";
    }
    if (name === "SecurityError") {
      return "Microphone permission requires HTTPS or opening the app directly in Chrome outside a restricted frame.";
    }
    return "Could not access microphone. Please check browser site permissions and retry.";
  };

  const requestPermission = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported");
      setErrorMessage("This browser does not support microphone access. Open the app in Chrome on Android.");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setStatus("granted");
      return true;
    } catch (err) {
      const name = (err as { name?: string })?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        setStatus("denied");
      }
      setErrorMessage(explainError(err));
      return false;
    }
  }, []);

  const testMicrophone = useCallback(async () => {
    if (isTesting) {
      stopMicTest();
      return;
    }

    setErrorMessage(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported");
      setErrorMessage("This browser does not support microphone testing.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setStatus("granted");
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setIsTesting(true);

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const normalized = (data[i] - 128) / 128;
          sumSq += normalized * normalized;
        }
        const rms = Math.sqrt(sumSq / data.length);
        setAudioLevel(Math.min(100, Math.round(rms * 320)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      // Auto-stop after 8 seconds so mic isn't left open
      stopTimeoutRef.current = window.setTimeout(() => {
        stopMicTest();
      }, 8000);
    } catch (err) {
      setStatus("denied");
      setErrorMessage(explainError(err));
      stopMicTest();
    }
  }, [isTesting, stopMicTest]);

  return {
    status,
    errorMessage,
    isTesting,
    audioLevel,
    requestPermission,
    testMicrophone,
    stopMicTest,
  };
}
