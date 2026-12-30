import { brandedNotice } from "@/lib/email-templates";

export type MockEmail = { to: string; subject: string; text: string; html: string };

const sent: MockEmail[] = [];

export function mockEmails() {
  return sent.slice();
}

export function clearMockEmails() {
  sent.length = 0;
}

/** Local tests only. Live customer email stays disabled. */
export function deliverMockEmail(to: string, subject: string, body: string, href: string) {
  if (process.env.GM_EMAIL_DELIVERY !== "mock") return null;
  const message = brandedNotice({ subject, body, href });
  sent.push({ to, ...message });
  return message;
}
