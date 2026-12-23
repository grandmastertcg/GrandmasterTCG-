import type { Metadata } from "next";
import { ThemeToggle } from "@/components/site-chrome";
import { commissionSummary, publishedRates, termsCommissionParagraphs } from "@/lib/commission-copy";
import { formatRate } from "@/lib/commission";
import { readCommissionSchedule } from "@/lib/commission-store";

export const metadata: Metadata = {
  title: "Marketplace fees | GrandmasterTCG",
  description: "The GrandmasterTCG marketplace commission, postage and card processing fees.",
  alternates: { canonical: "/fees" }
};

export default async function FeesPage() {
  const schedule = await readCommissionSchedule();
  const rates = publishedRates(schedule);
  const paragraphs = termsCommissionParagraphs(schedule);
  return (
    <main className="terms">
      <div className="page-tools"><ThemeToggle /></div>
      <a href="/">GrandmasterTCG</a>
      <h1>Marketplace fees</h1>
      <p>{commissionSummary(schedule)}</p>
      <h2>Commission</h2>
      <p>Private sellers pay {formatRate(rates.privateBps)}. {rates.sameRate ? "Business sellers currently pay the same rate." : `A verified business seller pays ${formatRate(rates.businessBps)} only after an administrator approves that discounted rate.`} A pending business check does not change the seller’s legal classification and does not unlock a discount. Postage is outside the commission. The card processing fee stays separate.</p>
      {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      <p>The £150 cap stays on the basket. A sale already paid keeps the rate and the commission saved on that order. Later rate changes do not rewrite an existing order.</p>
      <p>Read the <a href="/terms">terms and conditions</a> for postage, refunds and payouts.</p>
    </main>
  );
}
