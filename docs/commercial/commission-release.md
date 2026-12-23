# Commission system deployment and rollback

23 December 2026. These instructions are prepared only. They are not an approval to commit, push, deploy, run production SQL, or activate the proposed rates.

## What stays live

The active commission stays 3.5 per cent for private sellers and 3.5 per cent for business sellers. The £150 basket cap stays. Postage stays outside the commission. Card processing stays separate. Proposed rates of 5 per cent and 4 per cent stay inactive.

Deploying the application must not activate the proposed rates. Applying `supabase/commission-schedule.sql` also leaves `published` false and the live rates at 350 and 350. Activation is a later administrator action. It needs an authorised administrator, a fresh authenticator code, and an explicit activation request. This check does not activate those rates.

If the schedule tables are absent, checkout keeps the existing 3.5 per cent basket formula.

## Deployment, after a separate approval

1. Keep commercial trading and sealed sales closed. Do not change Stripe, postage, payout schedules, risk limits, the £5 minimum, or catalogue imports.
2. Commit and push only the commission files after a separate deployment approval.
3. Do not run production SQL in that same step unless a later approval says so.
4. After the application is live, confirm the public pages still say 3.5 per cent, capped at £150.
5. Apply `supabase/commission-schedule.sql` only after a separate production SQL approval. Confirm live rates 350 and 350, proposed rates 500 and 400, `published` false, and cap 15000.
6. Leave activation until a later administrator approval. Do not activate the proposed rates as part of deployment.

## Rollback

If only the application was deployed, roll back the application with `git revert` of the commission commit and a push, or deploy the parent commit. No database rollback is needed if production SQL was not run.

If `supabase/commission-schedule.sql` was applied, deploy the previous application first if that application is the one that will stay live, then run `supabase/commission-schedule-rollback.sql` only with a separate approval. That rollback drops the new tables and columns. It does not rewrite the commission already saved on existing orders.

If the proposed rates were later activated, restore the live rates to 350 and 350 and set `published` false before any wider rollback. Existing paid orders keep the rate and commission saved when the buyer paid.

Do not restore a backup over production.
