import type { Worker } from "tesseract.js";
import { OCR_LANGUAGE } from "@/lib/card-scan";

export const OCR_FILES = {
  workerPath: "/ocr/worker.min.js",
  corePath: "/ocr/tesseract-core-lstm.wasm.js",
  langPath: "/ocr",
  language: OCR_LANGUAGE
} as const;

let worker: Worker | null = null;
let starting: Promise<Worker> | null = null;

export async function recogniseLocally(image: HTMLCanvasElement, onProgress: (progress: number) => void) {
  const current = await loadWorker(onProgress);
  const result = await current.recognize(image);
  return { text: result.data.text ?? "", confidence: Number(result.data.confidence) };
}

export async function stopRecognition() {
  const current = worker;
  worker = null;
  starting = null;
  if (current) await current.terminate();
}

async function loadWorker(onProgress: (progress: number) => void) {
  if (worker) return worker;
  if (!starting) {
    starting = (async () => {
      const { createWorker } = await import("tesseract.js");
      const created = await createWorker(OCR_FILES.language, 1, {
        workerPath: OCR_FILES.workerPath,
        corePath: OCR_FILES.corePath,
        langPath: OCR_FILES.langPath,
        workerBlobURL: false,
        gzip: true,
        logger: (message) => {
          if (message.status === "recognizing text" && typeof message.progress === "number") onProgress(message.progress);
        }
      });
      worker = created;
      return created;
    })();
  }
  try {
    return await starting;
  } catch (error) {
    starting = null;
    worker = null;
    throw error;
  }
}
