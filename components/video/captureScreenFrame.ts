// Takes one still picture of a shared screen, pen drawings included.
import { drawMarks, type Mark } from "@/lib/annotations";

/** How long to wait for the first picture of a share that has just started. */
const FIRST_FRAME_TIMEOUT_MS = 3000;
const JPEG_QUALITY = 0.85;

function waitForFirstFrame(video: HTMLVideoElement): Promise<void> {
  if (video.videoWidth > 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The shared screen sent no picture")), FIRST_FRAME_TIMEOUT_MS);
    video.addEventListener(
      "loadeddata",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/**
 * The current picture of `track` with `marks` drawn over it, as a JPEG.
 * Throws when the screen yields no picture or the browser cannot encode one.
 */
export async function captureScreenFrame(track: MediaStreamTrack, marks: readonly Mark[]): Promise<Blob> {
  // Never added to the page: it exists only to hand one frame to the canvas.
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  try {
    await video.play();
    await waitForFirstFrame(video);

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot draw the screenshot");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    drawMarks(ctx, marks, { dx: 0, dy: 0, w: canvas.width, h: canvas.height });

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("This browser could not encode the screenshot"))),
        "image/jpeg",
        JPEG_QUALITY,
      );
    });
  } finally {
    video.pause();
    video.srcObject = null;
  }
}
