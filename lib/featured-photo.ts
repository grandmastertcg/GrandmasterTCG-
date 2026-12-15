/** Display widths for the 240px carousel frame: two and three device pixels per CSS pixel. */
export const FEATURED_PHOTO_WIDTHS = [480, 720] as const;

/** A seller photograph larger than this is not downloaded or resized. */
export const FEATURED_PHOTO_BYTE_LIMIT = 8_000_000;

const SELLER_PHOTO_HOST = "images.carduploader.com";
const SELLER_PHOTO_PATH = /^\/cards\/\d{4}\/\d{2}\/\d{2}\/[a-f0-9]{16,64}\.(?:jpe?g|png|webp)$/i;

export type FeaturedPhotoSources = {
  src: string;
  srcSet?: string;
  sizes?: string;
};

function sellerPhoto(raw: string | null) {
  if (!raw || raw.length > 300 || raw.includes("\\")) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (url.hostname !== SELLER_PHOTO_HOST || !SELLER_PHOTO_PATH.test(url.pathname)) return null;
  if (url.search || url.hash) return null;
  return url.toString();
}

/** A resized display copy is only made for a genuine seller photograph at a known width. */
export function featuredPhotoTarget(raw: string | null, width: number) {
  if (!FEATURED_PHOTO_WIDTHS.includes(width as (typeof FEATURED_PHOTO_WIDTHS)[number])) return null;
  return sellerPhoto(raw);
}

/**
 * The carousel frame is 240 CSS pixels wide.
 * A phone receives an AVIF file at that size times its pixel density.
 * The stored seller file stays the image address for browsers that cannot read AVIF,
 * and the listing page still uses that file.
 */
export function featuredPhotoSources(imageUrl: string): FeaturedPhotoSources {
  if (!sellerPhoto(imageUrl)) return { src: imageUrl };
  const encoded = encodeURIComponent(imageUrl);
  return {
    src: imageUrl,
    srcSet: FEATURED_PHOTO_WIDTHS.map((width) => `/featured-photo?w=${width}&u=${encoded} ${width}w`).join(", "),
    sizes: "240px"
  };
}
