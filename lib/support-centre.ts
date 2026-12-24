/** Seller-support decisions. These functions do not read the database or Stripe. */

export const SELLING_RESTRICTED_MESSAGE = "Selling is restricted on this account. New listings and new sales stay off. Refunds and amounts already owed stay in place.";
export const SELLING_SUSPENDED_MESSAGE = "This account is suspended. New listings and new sales stay off. Existing orders can still be posted and refunded. A payout that the existing rules already allow is still sent.";
export const BUYER_SELLING_BLOCK_MESSAGE = "That seller cannot sell at the moment, so this card cannot be bought yet.";

export const SUPPORT_PHRASES = {
  note: "SAVE NOTE",
  recovery: "SEND RECOVERY",
  verify: "RESEND VERIFICATION",
  restrict: "RESTRICT SELLING",
  suspend: "SUSPEND ACCOUNT",
  restore: "RESTORE SELLING"
} as const;

export type SupportAction = keyof typeof SUPPORT_PHRASES;
export type SellingState = "open" | "restricted" | "suspended";

export type SellingControl = {
  selling: SellingState;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]{1,80}@[^\s@]{1,80}\.[^\s@]{1,40}$/;
const STRIPE_ACCOUNT = /^acct_[A-Za-z0-9]{8,32}$/;

/** A missing support table leaves the existing listing and payout rules unchanged. Any other database error must stop the sale or payout. */
export function sellingControlMissing(message: string) {
  return /seller_account_controls/i.test(message) && /does not exist|schema cache|could not find|relation/i.test(message);
}

export function supportHttpStatus(user: { id: string } | null, isAdmin: boolean) {
  if (!user) return 401;
  if (!isAdmin) return 403;
  return 200;
}

export function classifyLookup(raw: string): { kind: "email" | "id" | "stripe" | "username"; value: string } | { error: string } {
  const value = raw.trim();
  if (value.length < 2 || value.length > 120) return { error: "Enter a username, email, seller ID, or Stripe account ID." };
  if (/password|token|bearer|sk_live|sk_test|whsec_|acct_live|acct_test/i.test(value) && !STRIPE_ACCOUNT.test(value)) {
    return { error: "That search is not available." };
  }
  if (EMAIL.test(value)) return { kind: "email", value: value.toLowerCase() };
  if (UUID.test(value)) return { kind: "id", value: value.toLowerCase() };
  if (STRIPE_ACCOUNT.test(value)) return { kind: "stripe", value };
  if (/^[A-Za-z0-9][A-Za-z0-9 ._' -]{0,39}$/.test(value)) return { kind: "username", value };
  return { error: "Enter a username, email, seller ID, or Stripe account ID." };
}

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain || email.split("@").length !== 2) return "hidden";
  return `${name.slice(0, 1)}***@${domain}`;
}

export function maskStripeAccount(id: string) {
  if (!STRIPE_ACCOUNT.test(id)) return "Not linked";
  return `acct_…${id.slice(-4)}`;
}

export function cleanNote(raw: string): { text: string } | { error: string } {
  const text = raw.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  if (text.length < 1 || text.length > 2000) return { error: "Write a note of up to 2000 characters." };
  if (/\b(?:\d[ -]?){13,19}\b/.test(text)) return { error: "Leave card numbers out of notes." };
  if (/password\s*[:=]|bearer\s+|sk_(?:live|test)_|whsec_|access_token|refresh_token/i.test(text)) {
    return { error: "Leave passwords and secrets out of notes." };
  }
  return { text };
}

export function supportAuditDetail(outcome: string, reason: string) {
  const cleanReason = publicText(reason).replace(/\s+/g, " ").trim().slice(0, 120);
  const text = cleanReason ? `${outcome} Reason: ${cleanReason}` : outcome;
  return text.slice(0, 240);
}

export function publicText(value: string) {
  return value
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[removed]")
    .replace(/sk_(?:live|test)_[A-Za-z0-9]+/gi, "[removed]")
    .replace(/whsec_[A-Za-z0-9]+/gi, "[removed]")
    .slice(0, 240);
}

export function prepareSensitiveAction(input: {
  action: string;
  phrase: string;
  actorId: string;
  targetId: string;
  emailVerified: boolean;
  note: string;
}): { ok: true; note: string } | { ok: false; error: string } {
  if (!UUID.test(input.targetId) || !UUID.test(input.actorId)) return { ok: false, error: "That account could not be found." };
  const expected = SUPPORT_PHRASES[input.action as SupportAction];
  if (!expected || input.phrase !== expected) return { ok: false, error: "Type the confirmation before this account change." };
  if (input.actorId === input.targetId && input.action !== "note") {
    return { ok: false, error: "An administrator cannot change their own account from this page." };
  }
  if (input.action === "verify" && input.emailVerified) return { ok: false, error: "This email is already verified. Nothing was sent." };
  if (input.action === "note" || input.action === "restrict" || input.action === "suspend") {
    const note = cleanNote(input.note);
    if ("error" in note) return { ok: false, error: note.error };
    return { ok: true, note: note.text };
  }
  if (input.action === "recovery" || input.action === "verify" || input.action === "restore") return { ok: true, note: "" };
  return { ok: false, error: "That account change is not available." };
}

export function sellingBlockMessage(control: SellingControl | null) {
  if (!control || control.selling === "open") return null;
  if (control.selling === "suspended") return SELLING_SUSPENDED_MESSAGE;
  return SELLING_RESTRICTED_MESSAGE;
}

/** Restriction and suspension do not decide a payout. Stripe confirmation and the existing payout rules do. */
export function releasePayout(control: SellingControl | null, stripeReady: boolean) {
  void control;
  if (!stripeReady) return { release: false, reason: "Stripe has not confirmed this payout account yet." };
  return { release: true, reason: "" };
}

/** Suspension and restriction leave refund work in place. */
export function refundObligationsRemain(control: SellingControl | null) {
  return control == null || control.selling === "open" || control.selling === "restricted" || control.selling === "suspended";
}

export function moneyView(input: { debtPence: number; reservedPence: number; refundedPence: number; releasedPence: number }) {
  const debtPence = nonNegative(input.debtPence);
  const reservedPence = nonNegative(input.reservedPence);
  const refundedPence = nonNegative(input.refundedPence);
  const releasedPence = nonNegative(input.releasedPence);
  return {
    debtPence,
    reservedPence,
    refundedPence,
    releasedPence,
    exposurePence: debtPence + reservedPence,
    exposureNote: "Exposure is unpaid seller debt plus payouts that have not been sent. A payout already sent is listed separately. A refund that created debt stays in the debt figure."
  };
}

function nonNegative(value: number) {
  return Number.isInteger(value) && value > 0 ? value : 0;
}

export function listingReasons(input: {
  stripeReady: boolean;
  debtPence: number;
  vacation: boolean;
  control: SellingControl | null;
  stripeDue: string[];
}) {
  const reasons: string[] = [];
  if (!input.stripeReady) reasons.push("Stripe has not confirmed this seller, so a buyer cannot pay.");
  if (input.debtPence > 0) reasons.push("A refund or chargeback is still unpaid, so new listings stay off.");
  if (input.vacation) reasons.push("The shop is on vacation, so current listings are hidden.");
  const block = sellingBlockMessage(input.control);
  if (block) reasons.push(block);
  for (const due of input.stripeDue) reasons.push(`Stripe still needs: ${due}.`);
  return reasons;
}

export function payoutReasons(input: {
  linked: boolean;
  payoutsEnabled: boolean;
  transfersActive: boolean;
  transfersKnown: boolean;
  debtPence: number;
  control: SellingControl | null;
  stripeDue: string[];
}) {
  const reasons: string[] = [];
  if (!input.linked) reasons.push("No Stripe account is linked.");
  if (input.linked && !input.payoutsEnabled) reasons.push("Stripe has not enabled payouts.");
  if (input.linked && input.transfersKnown && !input.transfersActive) reasons.push("Stripe has not enabled transfers to this account.");
  if (input.linked && !input.transfersKnown) reasons.push("Stripe did not return a transfer status. This page leaves verification as Stripe set it.");
  if (input.debtPence > 0) reasons.push("Unpaid seller debt is taken from a later payout before any remainder is sent.");
  if (input.control && input.control.selling !== "open") {
    reasons.push("This selling status does not hold a payout. Stripe confirmation, unpaid debt, the payout wait and the £500 review still apply.");
  }
  for (const due of input.stripeDue) reasons.push(`Stripe still needs: ${due}.`);
  return reasons;
}

const REQUIREMENT_LABELS: Record<string, string> = {
  external_account: "A bank account for payouts",
  "business_profile.url": "A business website",
  "business_profile.mcc": "A business category",
  "individual.verification.document": "An identity document",
  "individual.verification.additional_document": "A further identity document",
  "tos_acceptance.date": "Acceptance of Stripe’s terms",
  "tos_acceptance.ip": "Acceptance of Stripe’s terms"
};

export function requirementLabel(key: string) {
  if (REQUIREMENT_LABELS[key]) return REQUIREMENT_LABELS[key];
  if (/address|id_number|ssn|phone|email|dob|\.name|document|bank|account_number/i.test(key)) return "Personal or business details Stripe asked for";
  return "A Stripe check that is still open";
}

export function disabledReasonLabel(reason: string | null | undefined) {
  if (!reason) return "";
  if (reason === "requirements.past_due") return "Stripe is waiting for details that are past due.";
  if (reason === "requirements.pending_verification") return "Stripe is still reviewing the details it asked for.";
  if (reason === "listed" || reason === "rejected.listed") return "Stripe has placed this account on a review list.";
  if (reason === "platform_paused") return "The platform pause is recorded at Stripe.";
  if (reason.startsWith("rejected.")) return "Stripe has rejected this account.";
  if (reason === "under_review") return "Stripe is reviewing this account.";
  return "Stripe is not paying this account yet.";
}

export type StripeSupportView = {
  linked: true;
  account: string;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  transfers: "active" | "pending" | "restricted" | "inactive" | "unreported";
  due: string[];
  disabledReason: string;
  unread: "";
};

export function transferStatusFromAccount(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const v2 = payload as {
    configuration?: { recipient?: { capabilities?: { stripe_balance?: { stripe_transfers?: { status?: unknown } } } } };
    capabilities?: { transfers?: unknown };
  };
  const fromV2 = v2.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
  const fromV1 = v2.capabilities?.transfers;
  const status = typeof fromV2 === "string" ? fromV2 : typeof fromV1 === "string" ? fromV1 : "";
  if (status === "active" || status === "pending" || status === "restricted" || status === "inactive") return status;
  return null;
}

export function stripeSupportView(accountId: string, payload: unknown): StripeSupportView {
  const account = payload && typeof payload === "object" ? payload as {
    payouts_enabled?: boolean | null;
    details_submitted?: boolean | null;
    requirements?: { currently_due?: unknown; disabled_reason?: unknown } | null;
  } : {};
  const dueKeys = Array.isArray(account.requirements?.currently_due)
    ? account.requirements.currently_due.filter((key): key is string => typeof key === "string")
    : [];
  const due = [...new Set(dueKeys.map(requirementLabel))];
  const transfers = transferStatusFromAccount(payload) ?? "unreported";
  const disabled = typeof account.requirements?.disabled_reason === "string" ? account.requirements.disabled_reason : "";
  return {
    linked: true,
    account: maskStripeAccount(accountId),
    payoutsEnabled: account.payouts_enabled === true,
    detailsSubmitted: account.details_submitted === true,
    transfers,
    due,
    disabledReason: disabledReasonLabel(disabled),
    unread: ""
  };
}

export function containsSensitive(value: unknown) {
  const text = JSON.stringify(value) ?? "";
  if (/encrypted_password|action_link|hashed_token|access_token|refresh_token|sk_(?:live|test)_|rk_(?:live|test)_|whsec_|Bearer /i.test(text)) return true;
  if (/\b\d{13,19}\b/.test(text)) return true;
  if (/acct_[A-Za-z0-9]{8,}/.test(text)) return true;
  return false;
}

export type SupportFacts = {
  account: {
    userId: string;
    email: string;
    createdAt: string | null;
    emailConfirmedAt: string | null;
    lastSignInAt: string | null;
    displayName: string;
  };
  seller: {
    type: "Private seller" | "Business" | "No shop profile" | "Seller type not confirmed";
    classificationConflict?: boolean;
    vacation: boolean;
    addressOnFile: boolean;
    profileSince: string | null;
    control: SellingControl | null;
    reason: string;
    messagingUntil: string | null;
  };
  stripe: StripeSupportView | { linked: false; account: string; payoutsEnabled: false; detailsSubmitted: false; transfers: "unreported"; due: string[]; disabledReason: string; unread: string };
  listings: { active: number; paused: number; stock: number; listedValuePence: number; capped: boolean };
  sales: { createdAt: string; proceedsPence: number; released: boolean; tracked: boolean; refunded: boolean; payoutError: string }[];
  purchases: { createdAt: string; totalPence: number }[];
  money: { debtPence: number; reservedPence: number; refundedPence: number; releasedPence: number };
  disputes: { kind: string; amountPence: number; createdAt: string }[];
  emails: { kind: string; status: string; updatedAt: string }[];
  notes: { createdAt: string; body: string }[];
  audit: { createdAt: string; action: string; detail: string; admin: string }[];
  installed: boolean;
  historyCapped: boolean;
};

export function assembleSupportRecord(facts: SupportFacts) {
  const control = facts.seller.control;
  const stripeReady = facts.stripe.linked && facts.stripe.payoutsEnabled;
  const record = {
    account: {
      userId: facts.account.userId,
      email: facts.account.email,
      registeredAt: facts.account.createdAt,
      emailVerified: Boolean(facts.account.emailConfirmedAt),
      emailVerifiedAt: facts.account.emailConfirmedAt,
      lastSignInAt: facts.account.lastSignInAt,
      displayName: facts.account.displayName.slice(0, 40),
      loginNote: "The shop stores the latest sign-in time. It does not keep a separate history of each login."
    },
    seller: {
      type: facts.seller.type,
      classificationConflict: facts.seller.classificationConflict === true,
      vacation: facts.seller.vacation,
      addressOnFile: facts.seller.addressOnFile,
      profileSince: facts.seller.profileSince,
      selling: control?.selling ?? "open",
      reason: publicText(facts.seller.reason),
      messagingUntil: facts.seller.messagingUntil
    },
    listingReasons: listingReasons({
      stripeReady,
      debtPence: facts.money.debtPence,
      vacation: facts.seller.vacation,
      control,
      stripeDue: facts.stripe.due
    }),
    payoutReasons: payoutReasons({
      linked: facts.stripe.linked,
      payoutsEnabled: facts.stripe.payoutsEnabled,
      transfersActive: facts.stripe.transfers === "active",
      transfersKnown: facts.stripe.transfers !== "unreported",
      debtPence: facts.money.debtPence,
      control,
      stripeDue: facts.stripe.due
    }),
    stripe: {
      linked: facts.stripe.linked,
      account: facts.stripe.account,
      payoutsEnabled: facts.stripe.linked ? facts.stripe.payoutsEnabled : null,
      detailsSubmitted: facts.stripe.linked ? facts.stripe.detailsSubmitted : null,
      transfers: facts.stripe.transfers,
      due: facts.stripe.due,
      disabledReason: facts.stripe.disabledReason,
      unread: facts.stripe.unread
    },
    listings: facts.listings,
    sales: facts.sales.map((sale) => ({ ...sale, payoutError: publicText(sale.payoutError) })),
    purchases: facts.purchases,
    money: moneyView(facts.money),
    disputes: facts.disputes,
    emails: facts.emails,
    notes: facts.notes.map((note) => ({ ...note, body: publicText(note.body) })),
    audit: facts.audit.map((entry) => ({ ...entry, detail: publicText(entry.detail) })),
    installed: facts.installed,
    historyCapped: facts.historyCapped
  };
  return record;
}

export function publicMatch(account: { userId: string; email: string; displayName: string }) {
  return {
    userId: account.userId,
    email: maskEmail(account.email),
    displayName: account.displayName.slice(0, 40)
  };
}
