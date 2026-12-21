export const EXTERNAL_CARD_RECOGNITION_ENABLED = false;

export type RecognitionProvider = "device-text" | "neosatoshi";

export type RecognitionResult = {
  provider: RecognitionProvider;
  text: string;
  confidence: number;
};

/**
 * Card recognition stays on this device. A future NeoSatoshi client can replace
 * the switched-off branch only after its commercial use and privacy terms are accepted.
 * This module does not call an external service.
 */
export async function recogniseCard(image: HTMLCanvasElement, onProgress: (progress: number) => void): Promise<RecognitionResult> {
  if (EXTERNAL_CARD_RECOGNITION_ENABLED) throw new Error("External card recognition is switched off.");
  const { recogniseLocally } = await import("@/lib/scan-ocr");
  const result = await recogniseLocally(image, onProgress);
  return { provider: "device-text", text: result.text, confidence: result.confidence };
}

export async function cancelCardRecognition() {
  const { stopRecognition } = await import("@/lib/scan-ocr");
  await stopRecognition();
}
