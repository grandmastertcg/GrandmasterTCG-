export const SCAN_MAX_BYTES = 8 * 1024 * 1024;
export const SCAN_MAX_EDGE = 1600;

export type Raster = { width: number; height: number; rgba: Uint8Array };

export function scanImageError(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 1) return "Choose a photograph.";
  if (bytes > SCAN_MAX_BYTES) return "That photograph is larger than 8 MB. Choose a smaller one.";
  return "";
}

export function cardCrop(width: number, height: number) {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const ratio = 63 / 88;
  const maxWidth = safeWidth * 0.84;
  const maxHeight = safeHeight * 0.84;
  let frameWidth = maxWidth;
  let frameHeight = frameWidth / ratio;
  if (frameHeight > maxHeight) {
    frameHeight = maxHeight;
    frameWidth = frameHeight * ratio;
  }
  return {
    left: ((safeWidth - frameWidth) / 2 / safeWidth) * 100,
    top: ((safeHeight - frameHeight) / 2 / safeHeight) * 100,
    width: (frameWidth / safeWidth) * 100,
    height: (frameHeight / safeHeight) * 100
  };
}

export function fittedSize(width: number, height: number, edge = SCAN_MAX_EDGE) {
  const longest = Math.max(width, height, 1);
  const scale = Math.min(1, edge / longest);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function rotateRaster(image: Raster, turns: number): Raster {
  const quarter = ((turns % 4) + 4) % 4;
  if (quarter === 0) return image;
  const { width, height, rgba } = image;
  const nextWidth = quarter % 2 === 0 ? width : height;
  const nextHeight = quarter % 2 === 0 ? height : width;
  const next = new Uint8Array(nextWidth * nextHeight * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const point = quarter === 1 ? { x: height - 1 - y, y: x } : quarter === 2 ? { x: width - 1 - x, y: height - 1 - y } : { x: y, y: width - 1 - x };
      const to = (point.y * nextWidth + point.x) * 4;
      next.set(rgba.subarray(from, from + 4), to);
    }
  }
  return { width: nextWidth, height: nextHeight, rgba: next };
}

export function cropRaster(image: Raster, box: { left: number; top: number; width: number; height: number }): Raster {
  const left = clamp(Math.round(box.left), 0, image.width - 1);
  const top = clamp(Math.round(box.top), 0, image.height - 1);
  const width = clamp(Math.round(box.width), 1, image.width - left);
  const height = clamp(Math.round(box.height), 1, image.height - top);
  const next = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const from = ((top + y) * image.width + left) * 4;
    next.set(image.rgba.subarray(from, from + width * 4), y * width * 4);
  }
  return { width, height, rgba: next };
}

function clamp(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, value));
}
