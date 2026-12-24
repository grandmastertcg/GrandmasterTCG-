import { ShopFrame } from "@/components/shop-frame";

export default function NotFound() {
  return (
    <ShopFrame>
      <h1>This page could not be found</h1>
      <p>The address may be out of date, or the listing may no longer be available.</p>
      <p><a href="/">Return to the market</a> · <a href="/support">Support centre</a> · <a href="/contact">Contact</a></p>
    </ShopFrame>
  );
}
