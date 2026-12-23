# Financial illustrations for professional review

23 December 2026. These are not forecasts and they are not adopted. Production settings were not changed. Risk controls stay off. The £5 minimum stays off. The live commission stays 3.5 per cent for every seller, capped at £150. Proposed private and verified-business rates of 5 per cent and 4 per cent are prepared locally and stay inactive. Deploying the prepared system would not activate those rates. The £1,000 cash figure is still only a proposal and has not been set aside.

The live commission is the shop’s own formula: the goods in pence times 35 and divided by 1,000, rounded to the nearest penny, and never more than £150. The prepared schedule stores rates in basis points, so 3.5 per cent is 350, 4 per cent is 400 and 5 per cent is 500. Each seller’s cards are then goods times that rate, divided by 10,000, rounded to the nearest penny. If the seller shares add up to more than £150, the basket cap still binds. Postage is outside the commission. Card processing stays separate. One seller’s cards in a parcel cannot exceed £2,500. A sale already paid keeps the rate and the commission saved on that order.

## Confirmed figures and unconfirmed estimates

Confirmed, from records already held:

- Live commission is 3.5 per cent, capped at £150. Production takings are £0.
- The live Stripe balance read on 16 December 2026 was £0.00 available and £0.00 pending.
- Sandbox card fees already measured: 32 pence on £3.89, 86 pence on £20.80, and 44 pence on £7.75.
- Sandbox refunds returned the charge and did not return the processing fee.
- The sandbox dispute fee was £20.
- Vercel Pro is already $20 for the current cycle. The database is on the free plan.

Unconfirmed estimates, not invoices:

- Stripe’s published UK standard card price of 1.5 per cent plus 20 pence, retrieved 17 December 2026.
- Stripe Connect published prices of £2 for each account paid in the month, plus 0.25 per cent plus 10 pence on each payout, retrieved 17 December 2026. Those charges were not on this account’s invoice.
- Supabase’s published Pro plan from $25 a month. It has not been bought.
- Any sterling conversion of the dollar hosting prices.
- Future sales volume, refund rates and chargeback rates.
- The proposed 5 per cent and 4 per cent rates.

## Commission at 3.5, 4 and 5 per cent

| Goods | 3.5% | 4% | 5% |
| --- | ---: | ---: | ---: |
| £10 | £0.35 | £0.40 | £0.50 |
| £25 | £0.88 | £1.00 | £1.25 |
| £40 | £1.40 | £1.60 | £2.00 |
| £100 | £3.50 | £4.00 | £5.00 |
| £150 | £5.25 | £6.00 | £7.50 |
| £1,000 | £35.00 | £40.00 | £50.00 |
| £2,500 | £87.50 | £100.00 | £125.00 |

At 3.5, 4 and 5 per cent, a £2,500 seller parcel is £87.50, £100 and £125. All three are under the £150 cap, so the £2,500 ceiling binds first.

The current 3.5 per cent on a £10 card is 35 pence. On a £100 card it is £3.50. On a full £2,500 seller parcel it is £87.50.

## Mixed private and business baskets

These mixed figures use the proposed rates. They are not live.

| Private goods | Verified business goods | Private 5% | Business 4% | Basket commission |
| --- | ---: | ---: | ---: | ---: |
| £20 | £20 | £1.00 | £0.80 | £1.80 |
| £100 | £100 | £5.00 | £4.00 | £9.00 |
| £500 | £500 | £25.00 | £20.00 | £45.00 |
| £2,500 | £2,500 | £125.00 | £100.00 | £150.00 after the cap |

While 3.5 per cent remains active, the £100 plus £100 basket is £3.50 plus £3.50, which is £7.00. An unverified seller, or a business seller whose discounted rate is still pending, stays on the private rate. A pending check does not change the seller’s legal business classification. Two maximum parcels at 5 per cent and 4 per cent would be £125 plus £100, which is £225, so the £150 basket cap still binds and the shares are reduced so they add up to £150.

A full refund returns the commission saved on that parcel. A partial refund returns a share of that saved commission. A chargeback uses that same saved commission. Later rate changes do not rewrite an existing order.

## Gross commission, operating costs and estimated profit

The illustrations below use £1,000 of card sales in one month, one seller, and no postage in the commission. They are not a forecast.

| Rate | Gross commission | Published card-fee estimate | Remainder after that card-fee estimate |
| --- | ---: | ---: | ---: |
| 3.5% active | £35.00 | £15.20 | £19.80 |
| 4% | £40.00 | £15.20 | £24.80 |
| 5% | £50.00 | £15.20 | £34.80 |
| Mixed £500 at 5% and £500 at 4% | £45.00 | £15.20 | £29.80 |

The card-fee estimate uses the published 1.5 per cent plus 20 pence on £1,000, which is £15.00 plus £0.20. That published price is unconfirmed for this account. The remainder is not profit. It still has to meet hosting, any Connect payout cost, refunds, chargebacks and tax.

On the same £1,000 of goods plus one £2.90 postage charge, the published card-fee estimate is 1.5 per cent of £1,002.90 plus 20 pence, which is £15.24 before the scheme’s own rounding. Postage is outside the commission, so the gross commission figures above do not change.

Connect, if those published prices later appear: one payout in the month would add £2 plus 0.25 per cent of the payout plus 10 pence. That cost is unconfirmed. Hosting already in use is $20. No sterling conversion is applied.

## Processing, refunds and chargebacks

Published Stripe UK standard cards, retrieved 17 December 2026: 1.5% + 20p. On an illustration of £10 of goods plus the existing £2.90 postage example (£12.90), 1.5 per cent is 19.35 pence, plus 20 pence, which is 39.35 pence before the scheme’s own rounding. This is not an invoice.

Sandbox measurements, already recorded, and not production losses:

- £3.89 charge, fee 32 pence.
- £20.80 charge, fee 86 pence.
- £7.75 charge, fee 44 pence, deducted once at payout.
- Refunds returned the charge and did not return the processing fee.
- Dispute fee in test mode: £20.

A refund therefore leaves the company with the processing fee unless the seller later repays it. The terms do not currently collect that repayment. On the £1,000 illustration, a full refund would return the gross commission and leave the unconfirmed £15.20 card-fee estimate, or the later real fee, with the company. A chargeback adds the measured £20 dispute fee and the reversed goods. One £20 dispute fee is larger than the £19.80 remainder on the 3.5 per cent £1,000 illustration. The £468.52 sandbox exposure is not a production loss. Production takings are £0.

## Hosting

Vercel Pro is already $20 for the current cycle. The database is on the free plan. Supabase’s published Pro plan starts at $25 a month. It has not been bought. No sterling conversion is applied. The accountant’s earlier £16 hosting illustration is not replaced by these dollar prices.

## Cash and software limits

| Figure | What it is | Status |
| --- | --- | --- |
| £200 | Stored software budget, 20,000 pence | Off. Not cash. |
| £500 | Existing payout-approval threshold | On as a review rule, not a reserve. |
| £1,000 | Proposed company cash | Not set aside. |
| £2,000 | Illustration | Not set aside. Covers the £20 dispute fee many times and still does not cap a £2,500 parcel. |
| £5,000 | Illustration | Not set aside. Larger than one maximum parcel plus one dispute fee, and still a discussion figure. |

A single seller parcel can be £2,500 of goods plus postage. The £200 software budget does not cover that parcel, a refund of it, or the £20 dispute fee. The £1,000 proposal covers the dispute fee and a modest card refund, and it does not cover a £2,500 reversal if the seller cannot repay it. None of these sentences turns a control on.

## What the accountant is asked to review

Use the questions already in `docs/adviser/accountant-briefing.md`, including singles, graded cards, sports cards and sealed products. In particular: whether 3.5 per cent remains the rate to keep, whether the inactive 5 per cent private and 4 per cent verified-business rates should be adopted, whether any of £200, £500, £1,000, £2,000 or £5,000 should actually be held, and how an unrecovered processing fee or chargeback is recognised. This file does not choose.
