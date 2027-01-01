import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { FEATURED_PHOTO_BYTE_LIMIT, featuredPhotoTarget } from "@/lib/featured-photo";
import { supabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

const MAX_ACTIVE = 2;
const MAX_PIXELS = 16_000_000;
let active = 0;
const inflight = new Map<string, Promise<Uint8Array | null>>();

function refused() {
  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}

function busy() {
  return new NextResponse(null, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "2" } });
}

function storedPhoto(bytes: Uint8Array) {
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const webp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return jpeg || png || webp;
}

async function readLimited(response: Response) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > FEATURED_PHOTO_BYTE_LIMIT) return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > FEATURED_PHOTO_BYTE_LIMIT) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

async function encode(source: string, width: number) {
  const response = await fetch(source, { redirect: "error", signal: AbortSignal.timeout(8000) });
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!response.ok || !["image/jpeg", "image/png", "image/webp"].includes(type)) return null;
  const input = await readLimited(response);
  if (!input || !storedPhoto(input)) return null;
  const output = await sharp(input, { failOn: "none", limitInputPixels: MAX_PIXELS, pages: 1 })
    .rotate()
    .resize({ width, withoutEnlargement: true, fit: "inside" })
    .avif({ quality: 60, effort: 4 })
    .toBuffer();
  return new Uint8Array(output);
}

/** A display copy of one stored seller photograph. The stored file is not changed. */
export async function GET(request: NextRequest) {
  const width = Number(request.nextUrl.searchParams.get("w"));
  const source = featuredPhotoTarget(request.nextUrl.searchParams.get("u"), width);
  if (!source) return refused();
  const listed = await supabaseAdmin().from("products").select("id").eq("image_url", source).limit(1);
  if (listed.error) return refused();
  if (!listed.data?.length) {
    const back = await supabaseAdmin().from("products").select("id").eq("back_image_url", source).limit(1);
    if (back.error || !back.data?.length) return refused();
  }

  const key = `${width}:${source}`;
  let job = inflight.get(key);
  if (!job) {
    if (active >= MAX_ACTIVE) return busy();
    active += 1;
    job = encode(source, width).finally(() => {
      active -= 1;
      inflight.delete(key);
    });
    inflight.set(key, job);
  }
  try {
    const output = await job;
    if (!output) return NextResponse.redirect(source, { status: 302, headers: { "Cache-Control": "no-store" } });
    const cache = "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800";
    return new NextResponse(Buffer.from(output), {
      headers: {
        "Content-Type": "image/avif",
        "Cache-Control": cache,
        "CDN-Cache-Control": cache,
        "Vercel-CDN-Cache-Control": cache
      }
    });
  } catch {
    return NextResponse.redirect(source, { status: 302, headers: { "Cache-Control": "no-store" } });
  }
}
