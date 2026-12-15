export const recoveryCopy = {
  expired: "This reset link has expired. Request a new one from the sign-in page.",
  invalid: "This reset link is not valid. Request a new one from the sign-in page.",
  missing: "Open a fresh password reset email link, then choose a new password.",
  ready: "Use at least 8 characters. This does not change an existing order."
};

export type RecoveryLink =
  | { kind: "confirm"; tokenHash: string }
  | { kind: "implicit" }
  | { kind: "expired" }
  | { kind: "invalid" }
  | { kind: "missing" };

const tokenHashPattern = /^[a-f0-9]{32,128}$/i;

function read(params: URLSearchParams, hash: URLSearchParams, key: string) {
  return params.get(key) || hash.get(key) || "";
}

export function recoveryLink(href: string): RecoveryLink {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { kind: "invalid" };
  }
  const params = url.searchParams;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const errorCode = read(params, hash, "error_code").toLowerCase();
  const description = read(params, hash, "error_description");
  if (errorCode === "otp_expired" || /expired/i.test(description)) return { kind: "expired" };
  if (read(params, hash, "error") || errorCode || description) return { kind: "invalid" };
  const tokenHash = read(params, hash, "token_hash");
  if (tokenHash) {
    const type = read(params, hash, "type").toLowerCase();
    if (type !== "recovery" || !tokenHashPattern.test(tokenHash)) return { kind: "invalid" };
    return { kind: "confirm", tokenHash };
  }
  if (read(params, hash, "access_token") && read(params, hash, "refresh_token") && read(params, hash, "type").toLowerCase() === "recovery") {
    return { kind: "implicit" };
  }
  return { kind: "missing" };
}

export function recoveryFailure(error: { message?: string; code?: string } | null | undefined): "expired" | "invalid" {
  const code = error?.code?.toLowerCase() || "";
  const message = error?.message || "";
  if (code === "otp_expired" || /expired/i.test(message)) return "expired";
  return "invalid";
}
