export function mobileCamera(userAgent: string, touchPoints: number) {
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}

export function startCamera(
  elementId: string,
  onCode: (value: string) => void,
  onError: (value: string) => void,
  accepts: (value: string) => boolean = () => true,
) {
  let closed = false;
  let scanner: import("html5-qrcode").Html5Qrcode | undefined;
  let started = false;
  let stopping: Promise<void> | undefined;

  function stop() {
    closed = true;
    if (stopping) return stopping;
    stopping = (async () => {
      if (!scanner) return;
      if (started) {
        try { await scanner.stop(); } catch { /* Camera may already have stopped. */ }
      }
      try { scanner.clear(); } catch { /* Scanner may not have rendered yet. */ }
    })();
    return stopping;
  }

  async function open() {
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (closed) return;
      scanner = new Html5Qrcode(elementId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: (width, height) => {
          const side = Math.floor(Math.min(width, height) * 0.85);
          return { width: side, height: side };
        } },
        (value) => {
          if (closed || !accepts(value)) return;
          void stop();
          onCode(value);
        },
        () => { /* Keep scanning. */ },
      );
      started = true;
      if (closed) {
        stopping = undefined;
        await stop();
      }
    } catch (error) {
      if (closed) return;
      await stop();
      onError(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access and try again."
          : "Camera unavailable. Use HTTPS, check camera permission, or select a segment manually.",
      );
    }
  }
  void open();
  return () => { void stop(); };
}
