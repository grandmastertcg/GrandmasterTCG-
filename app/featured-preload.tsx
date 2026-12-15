import { loadFeaturedCards } from "@/lib/featured-cards";
import { featuredPhotoSources } from "@/lib/featured-photo";

/** Tell the browser about the first photograph while the rest of the homepage is still loading. */
export async function FeaturedPreload() {
  const cards = await loadFeaturedCards().catch(() => []);
  const first = cards[0];
  if (!first) return null;
  const sources = featuredPhotoSources(first.image_url);
  const display = sources.srcSet?.slice(0, sources.srcSet.indexOf(" ")) || sources.src;
  return (
    <link
      rel="preload"
      as="image"
      href={display}
      type={sources.srcSet ? "image/avif" : undefined}
      imageSrcSet={sources.srcSet}
      imageSizes={sources.sizes}
      fetchPriority="high"
    />
  );
}
