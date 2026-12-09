/** Resend keeps an idempotency key for 24 hours. After that, the same key can send again. */
export const RESEND_IDEMPOTENCY_MS = 24 * 60 * 60 * 1000;

/** Another worker may still be waiting on Resend. Do not take that claim during this window. */
export const SENDING_LEASE_MS = 2 * 60 * 1000;

export type DeliveryStatus = "sending" | "replaying" | "sent" | "failed" | "uncertain";

/**
 * A 2xx response with an email id was accepted.
 * A definite 4xx rejection, other than a timeout or an idempotency conflict, did not send.
 * A missing response, 408, 409, or 5xx may already have been accepted.
 */
export function deliveryResult(httpStatus: number | null, providerId: string | null): Exclude<DeliveryStatus, "sending" | "replaying"> {
  if (providerId && httpStatus != null && httpStatus >= 200 && httpStatus < 300) return "sent";
  if (httpStatus != null && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 && httpStatus !== 409) return "failed";
  return "uncertain";
}

/** Manual replay only. Nothing calls Resend again on its own. */
export function retryAllowed(status: string, providerId: string | null, createdAt: string, now = Date.now()): boolean {
  if (providerId || !createdAt) return false;
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return false;
  const age = now - created;
  if (age < 0) return false;
  if (status === "failed") return true;
  if (status === "uncertain") return age < RESEND_IDEMPOTENCY_MS;
  if (status === "sending" || status === "replaying") return age >= SENDING_LEASE_MS && age < RESEND_IDEMPOTENCY_MS;
  return false;
}
