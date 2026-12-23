import {
  DEFAULT_COMMISSION_SCHEDULE,
  activeRates,
  commissionForSellers,
  sellerRateBps
} from "../lib/commission";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const started = { ...DEFAULT_COMMISSION_SCHEDULE, published: false, stored: true };
const later = { ...DEFAULT_COMMISSION_SCHEDULE, published: true, livePrivateBps: 500, liveBusinessBps: 400, stored: true };

function charge(schedule: typeof started) {
  const rates = activeRates(schedule);
  return commissionForSellers([
    {
      sellerKey: "private",
      goodsPence: 10000,
      rateBps: sellerRateBps({ sellerBusiness: false, discountedApproved: false, privateBps: rates.privateBps, businessBps: rates.businessBps })
    },
    {
      sellerKey: "business",
      goodsPence: 10000,
      rateBps: sellerRateBps({ sellerBusiness: true, discountedApproved: true, privateBps: rates.privateBps, businessBps: rates.businessBps })
    }
  ]);
}

const snapshot = charge(started);
assert(snapshot.commissionPence === 700, "A checkout that starts while 3.5% is active charges £7.00 on £200.");

const changed = charge(later);
assert(changed.commissionPence === 900, "After a later activation the same basket would be £9.00.");
assert(snapshot.commissionPence === 700, "The checkout snapshot keeps the original £7.00 after a later activation.");

async function main() {
  const concurrent = await Promise.all([
    Promise.resolve(charge(started)),
    Promise.resolve(charge(started)),
    Promise.resolve(charge(started))
  ]);
  assert(concurrent.every((row) => row.commissionPence === 700), "Concurrent checkouts of the same basket keep the same commission.");
  assert(concurrent[0].sellers[0].commissionPence + concurrent[0].sellers[1].commissionPence === 700, "Concurrent multi-seller shares still add up.");
  console.log("commission concurrency checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
