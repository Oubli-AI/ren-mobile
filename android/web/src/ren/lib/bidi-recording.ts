import { frameSize, FRAME_JPEG_QUALITY } from './teaching-media.ts'

export const VIDEO_FRAME_INTERVAL_MS = 1000
export const MAX_VIDEO_BUFFER = 4 * 1024 * 1024
export const MAX_VIDEO_CHUNK = 2 * 1024 * 1024

/** Bound the queued JSON payload, including its base64 overhead. */
export function recordingCanSend(buffered: number, chunkSize: number): boolean {
  return chunkSize > 0 && chunkSize <= MAX_VIDEO_CHUNK && buffered + chunkSize <= MAX_VIDEO_BUFFER
}

/** Gemini Live consumes individual images, not MediaRecorder container chunks. */
export function videoFrameMessage(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | null {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null
  return imageFrameMessage(video, video.videoWidth, video.videoHeight, canvas)
}

/** One JPEG frame from any drawable (a video, or the browser tab's screenshot), as `/bidi` takes it. */
export function imageFrameMessage(image: CanvasImageSource, width: number, height: number, canvas: HTMLCanvasElement): string {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Screen/camera capture could not create an image.')
  const size = frameSize({ width, height })
  canvas.width = size.width
  canvas.height = size.height
  context.drawImage(image, 0, 0, size.width, size.height)
  const dataUrl = canvas.toDataURL('image/jpeg', FRAME_JPEG_QUALITY)
  const prefix = 'data:image/jpeg;base64,'
  if (!dataUrl.startsWith(prefix) || dataUrl.length === prefix.length) throw new Error('Could not encode a JPEG frame.')
  return JSON.stringify({ realtime_input: { video: { format: 'jpeg', source: { bytes: dataUrl.slice(prefix.length) } } } })
}

/** The browser tab's screenshot (a data URL) as a drawable image. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The browser window capture could not be read.'))
    image.src = src
  })
}
