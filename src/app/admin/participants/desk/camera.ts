export function mobileCamera(userAgent: string, touchPoints: number) {
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}

// Cancellation can race with the permission dialog or the decoder download.
export function startCamera(
  video: HTMLVideoElement,
  onCode: (value: string) => void,
  onError: (value: string) => void,
  accepts: (value: string) => boolean = () => true,
) {
  let stopped = false,
    stream: MediaStream | undefined,
    timer: number | undefined;
  function stop() {
    stopped = true;
    window.clearTimeout(timer);
    stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
  function fail(error: unknown) {
    if (stopped) return;
    stop();
    onError(
      error instanceof DOMException && error.name === "NotAllowedError"
        ? "Camera permission denied. Allow access or use the manual option."
        : "Camera unavailable. Use HTTPS, check your camera, or use the manual option.",
    );
  }
  async function open() {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
    });
    if (stopped) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    video.srcObject = stream;
    await video.play();
    const { default: decode } = await import("jsqr");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas unavailable");
    function scan() {
      if (stopped || !ctx) return;
      try {
        const width = video.videoWidth;
        const height = video.videoHeight;
        if (width > 0 && height > 0 && video.readyState >= 2) {
          const scale = Math.min(1, 1280 / Math.max(width, height));
          const scanWidth = Math.round(width * scale);
          const scanHeight = Math.round(height * scale);
          if (canvas.width !== scanWidth || canvas.height !== scanHeight) {
            canvas.width = scanWidth;
            canvas.height = scanHeight;
          }
          ctx.drawImage(video, 0, 0, width, height, 0, 0, scanWidth, scanHeight);
          const qr = decode(ctx.getImageData(0, 0, scanWidth, scanHeight).data, scanWidth, scanHeight, {
            inversionAttempts: "dontInvert",
          });
          if (qr && accepts(qr.data)) {
            stop();
            onCode(qr.data);
            return;
          }
        }
        timer = window.setTimeout(scan, 150);
      } catch (error) {
        fail(error);
      }
    }
    scan();
  }
  void open().catch(fail);
  return stop;
}
