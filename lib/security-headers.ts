/**
 * Headers for every page.
 * Stripe's published Checkout, Stripe.js, and Connect rules stay allowed.
 * payment=() is not set. Stripe asks Chrome on Android to allow the Payment
 * Request API for this site and for Checkout, so Apple Pay and Google Pay
 * stay available. Payment authentication frames stay allowed separately.
 * Inline styles stay allowed because a style hash would make browsers ignore them.
 */
export function securityHeaders() {
  const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self' https://checkout.stripe.com https://connect.stripe.com https://billing.stripe.com",
    "script-src 'self' 'unsafe-inline' https://js.stripe.com https://*.js.stripe.com https://checkout.stripe.com https://connect-js.stripe.com https://m.stripe.network",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.stripe.com https://checkout.stripe.com https://m.stripe.network https://api.tcgdex.net https://maps.googleapis.com",
    "frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://checkout.stripe.com https://connect.stripe.com https://connect-js.stripe.com https://m.stripe.network"
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com" "https://checkout.stripe.com")' }
  ];
}
