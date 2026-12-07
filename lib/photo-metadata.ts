function concat(parts: Uint8Array[]) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function stripJpeg(bytes: Uint8Array) {
  const parts: Uint8Array[] = [bytes.slice(0, 2)];
  let index = 2;
  while (index + 1 < bytes.length) {
    if (bytes[index] !== 0xff) return null;
    let marker = bytes[index + 1];
    let start = index;
    index += 2;
    while (marker === 0xff && index < bytes.length) {
      marker = bytes[index];
      index += 1;
    }
    if (marker === 0xd9) {
      parts.push(bytes.slice(start));
      return concat(parts);
    }
    if (marker === 0xda) {
      parts.push(bytes.slice(start));
      return concat(parts);
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.slice(start, index));
      continue;
    }
    if (index + 1 >= bytes.length) return null;
    const size = (bytes[index] << 8) | bytes[index + 1];
    if (size < 2 || index + size > bytes.length) return null;
    const header = bytes.slice(index + 2, index + 8);
    const exif = header[0] === 0x45 && header[1] === 0x78 && header[2] === 0x69 && header[3] === 0x66;
    const xmp = header[0] === 0x68 && header[1] === 0x74 && header[2] === 0x74 && header[3] === 0x70;
    const personal = marker === 0xfe || (marker === 0xe1 && (exif || xmp));
    if (!personal) parts.push(bytes.slice(start, index + size));
    index += size;
  }
  return concat(parts);
}

function stripPng(bytes: Uint8Array) {
  const parts: Uint8Array[] = [bytes.slice(0, 8)];
  let index = 8;
  while (index + 12 <= bytes.length) {
    const size = ((bytes[index] << 24) | (bytes[index + 1] << 16) | (bytes[index + 2] << 8) | bytes[index + 3]) >>> 0;
    const type = String.fromCharCode(bytes[index + 4], bytes[index + 5], bytes[index + 6], bytes[index + 7]);
    const end = index + 12 + size;
    if (end > bytes.length) return null;
    const personal = type === "tEXt" || type === "zTXt" || type === "iTXt" || type === "eXIf" || type === "tIME";
    if (!personal) parts.push(bytes.slice(index, end));
    index = end;
    if (type === "IEND") return concat(parts);
  }
  return null;
}

function stripWebp(bytes: Uint8Array) {
  const parts: Uint8Array[] = [];
  let index = 12;
  while (index + 8 <= bytes.length) {
    const type = String.fromCharCode(bytes[index], bytes[index + 1], bytes[index + 2], bytes[index + 3]);
    let size = (bytes[index + 4] | (bytes[index + 5] << 8) | (bytes[index + 6] << 16) | (bytes[index + 7] << 24)) >>> 0;
    const pad = size % 2;
    const end = index + 8 + size + pad;
    if (end > bytes.length) return null;
    if (type !== "EXIF" && type !== "XMP ") parts.push(bytes.slice(index, end));
    index = end;
  }
  if (!parts.length) return null;
  const body = concat(parts);
  const out = new Uint8Array(12 + body.length);
  out.set(bytes.slice(0, 4), 0);
  const riff = 4 + body.length;
  out[4] = riff & 0xff;
  out[5] = (riff >> 8) & 0xff;
  out[6] = (riff >> 16) & 0xff;
  out[7] = (riff >> 24) & 0xff;
  out.set(bytes.slice(8, 12), 8);
  out.set(body, 12);
  return out;
}

/** Removes camera location, comments, and embedded text. The picture itself stays. */
export function stripPersonalMetadata(bytes: Uint8Array, kind: "jpg" | "png" | "webp") {
  if (kind === "jpg") return stripJpeg(bytes);
  if (kind === "png") return stripPng(bytes);
  return stripWebp(bytes);
}
