export function mobileCamera(userAgent: string, touchPoints: number) {
  return /Android|iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && touchPoints > 1);
}

// Cancellation can race with the permission dialog or the decoder download.
export function startCamera(
  video: HTMLVideoElement,
  onCode: (value: string) => void,
  onError: (value: string) => void,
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
        const side = Math.min(video.videoWidth, video.videoHeight);
        if (side > 0 && video.readyState >= 2) {
          const size = Math.min(800, side);
          if (canvas.width !== size) canvas.width = canvas.height = size;
          ctx.drawImage(
            video,
            (video.videoWidth - side) / 2,
            (video.videoHeight - side) / 2,
            side,
            side,
            0,
            0,
            size,
            size,
          );
          const qr = decode(ctx.getImageData(0, 0, size, size).data, size, size, {
            inversionAttempts: "dontInvert",
          });
          if (qr) {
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
