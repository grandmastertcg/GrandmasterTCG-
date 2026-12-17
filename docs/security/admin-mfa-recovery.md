# Administrator authenticator recovery

This procedure is for the owner of GRANDMASTERTCG LTD. It is not a way for anyone else to enter an administrator account. The website has no hidden bypass, no recovery code, and no control that switches mandatory authenticator sign-in off.

Authenticator-app sign-in is available. Phone sign-in is not. Mandatory administrator sign-in is on. The owner confirmed a separate private-window sign-in on 17 December 2026, and the website control was switched on at 15:56 UTC after a fresh authenticator code. Every administrator page and administrator API requires that code. A password alone is refused. The website cannot switch enforcement off.

## Before enforcement is switched on

1. Sign in on the website with the administrator password. Keep that window open.
2. Open Account, then Authenticator.
3. Choose “Set up an authenticator app”. Scan the code with an authenticator app, or type the secret into that app. The secret is shown once on that page. The shop does not store it, and it is not written to the audit record. Do not copy it into chat or a document.
4. Enter the 6-digit code and confirm it. If that confirmation fails, stop. Do not switch enforcement on.
5. In a separate private window, sign in again with the password and the next authenticator code. Confirm that the administrator pages open there before closing the first window.
6. Only after that fresh sign-in works, enter a new 6-digit code and choose “Make authenticator sign-in mandatory”. That request is refused unless the code was just accepted. This was completed at 15:56 UTC on 17 December 2026. From then on, every administrator page and administrator API requires authenticator sign-in. A password alone is refused. Do not try to switch it on again.
7. Sensitive changes also need a new code each time. A confirmation phrase is not a substitute. The authorisation lasts at most five minutes, is tied to one action, and the same request cannot be sent twice.

Buyers and sellers may use the same Authenticator page. It is not mandatory for them.

## If the authenticator app is lost after enforcement

The website cannot switch the requirement off and cannot remove the factor for you.

1. Sign in to the Supabase dashboard for this project with the owner account that already controls it.
2. Open Authentication, find the administrator user, and remove the authenticator factor there.
3. Sign in on the website again. Enforcement is still on, so administrator pages stay closed until a new authenticator app is confirmed.
4. Open Account, then Authenticator, set up a new app, and confirm a 6-digit code.
5. Sign out and sign in again. The sign-in page asks for the new code. Administrator pages open only after that code is accepted.

Do not add a second administrator, change a password in the database, or invent a recovery code to get around this. Do not restore an old database backup over production to remove the factor. That would rewind orders and payouts.

Catalogue imports, backups, Stripe webhooks, and payment processing do not use this sign-in.
