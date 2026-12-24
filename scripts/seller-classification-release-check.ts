import { spawnSync } from "child_process";

const psql = "C:\\Users\\james\\AppData\\Local\\gm-postgres\\pgsql\\bin\\psql.exe";
const shop = "http://127.0.0.1:3025";
const sandboxListing = "12d2d33c-eeb3-4a1b-9774-7620e9fcc525";
const businessSeller = "6793e3fc-2753-4de3-8ee7-f6ad05f72703";
const privateSeller = "b44dfa81-5692-4a85-8e83-37b4a53b5f09";
const listingOnlyBusiness = "11111111-1111-4111-8111-111111111111";
const mixedSeller = "22222222-2222-4222-8222-222222222222";
const fixtureIds = [
  "33333333-3333-4333-8333-333333333331",
  "33333333-3333-4333-8333-333333333332",
  "33333333-3333-4333-8333-333333333333",
  "33333333-3333-4333-8333-333333333334"
];

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function sql(statement: string) {
  const result = spawnSync(psql, ["-h", "127.0.0.1", "-p", "54322", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", statement], {
    encoding: "utf8"
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "psql failed");
  return (result.stdout || "").trim();
}

async function page(path: string) {
  const response = await fetch(shop + path, { cache: "no-store" });
  return { status: response.status, body: await response.text() };
}

async function json(path: string, init?: RequestInit) {
  const response = await fetch(shop + path, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

function labels(body: string) {
  return {
    business: body.includes("Business seller") || body.includes("a business seller"),
    privateSale: body.includes("Private seller") || body.includes("a private seller"),
    unresolved: body.includes("Seller type not confirmed") || body.includes("seller type not confirmed"),
    leaked: body.includes("Should Not Publish") || body.includes("Hidden Address 99") || body.includes("hidden@example.invalid")
  };
}

function restore() {
  sql(`
    update public.products
      set seller_business = false,
          business_legal_name = null,
          business_address = null,
          business_contact = null
      where id = '${sandboxListing}';
    delete from public.products where id in ('${fixtureIds.join("','")}') or name like 'SYNTHETIC CLASSIFY%';
    delete from public.seller_commission_approvals where seller_id = '${businessSeller}' and note = 'synthetic classification release check';
  `);
}

async function main() {
  const ordersBefore = sql("select count(*) from public.orders");
  const itemsBefore = sql("select count(*) from public.order_items");
  const approvalsBefore = sql("select count(*) from public.seller_commission_approvals where approved is true");
  restore();

  try {
    sql(`
      update public.products
        set seller_business = true,
            business_legal_name = 'Should Not Publish',
            business_address = 'Hidden Address 99',
            business_contact = 'hidden@example.invalid'
        where id = '${sandboxListing}';
      insert into public.products (id, name, game, condition, price_pence, stock, active, paused, seller_id, seller_name, seller_business, language, postage_size, bundle_size, business_legal_name, business_address, business_contact)
      values
        ('${fixtureIds[0]}', 'SYNTHETIC CLASSIFY BUSINESS', 'Pokemon', 'Near Mint (NM)', 199, 1, true, false, '${businessSeller}', 'Phase1 Business', true, 'English', 'large-letter', 1, null, null, null),
        ('${fixtureIds[1]}', 'SYNTHETIC CLASSIFY LISTING ONLY', 'Pokemon', 'Near Mint (NM)', 199, 1, true, false, '${listingOnlyBusiness}', 'Classify Listing Only', true, 'English', 'large-letter', 1, 'Fixture Cards Ltd', '1 Fixture Street', 'fixture@example.invalid'),
        ('${fixtureIds[2]}', 'SYNTHETIC CLASSIFY MIXED BUSINESS', 'Pokemon', 'Near Mint (NM)', 199, 1, true, false, '${mixedSeller}', 'Classify Mixed Shop', true, 'English', 'large-letter', 1, 'Should Not Publish', 'Hidden Address 99', 'hidden@example.invalid'),
        ('${fixtureIds[3]}', 'SYNTHETIC CLASSIFY MIXED PRIVATE', 'Pokemon', 'Near Mint (NM)', 199, 1, true, false, '${mixedSeller}', 'Classify Mixed Shop', false, 'English', 'large-letter', 1, null, null, null);
    `);

    const conflictSeller = await page("/seller/sandbox-seller");
    const conflictListing = await page(`/listing/${sandboxListing}`);
    const conflictApi = await json(`/api/products/${sandboxListing}`);
    const conflictMarket = await json(`/api/products?listing=${sandboxListing}`);
    assert(conflictSeller.status === 200 && labels(conflictSeller.body).privateSale && !labels(conflictSeller.body).business, "A conflicting private shop stayed private.");
    assert(!labels(conflictSeller.body).leaked && !labels(conflictListing.body).leaked, "A conflicting listing did not publish private identity.");
    assert(conflictListing.status === 200 && conflictListing.body.includes("a private seller"), "A conflicting listing used the private shop classification.");
    assert(conflictApi.status === 200 && conflictApi.body?.seller == null, "The identity API stayed closed for a conflicting private shop.");
    const conflictOffer = conflictMarket.body?.group?.product;
    assert(conflictOffer?.seller_kind === "private" && conflictOffer?.seller_business === false, "Market search used the private shop classification for the conflict.");

    const businessSellerPage = await page("/seller/phase1-business-my1ho8ab");
    const businessListing = await page(`/listing/${fixtureIds[0]}`);
    const businessApi = await json(`/api/products/${fixtureIds[0]}`);
    assert(businessSellerPage.status === 200 && labels(businessSellerPage.body).business && !labels(businessSellerPage.body).privateSale, "The pending business shop stayed a business seller.");
    assert(businessListing.status === 200 && businessListing.body.includes("a business seller"), "The pending business listing used the business classification.");
    assert(businessApi.status === 200 && Boolean(businessApi.body?.seller?.legalName) && Boolean(businessApi.body?.seller?.address) && Boolean(businessApi.body?.seller?.contact), "The pending business shop published the already saved identity.");

    const listingOnly = await page(`/listing/${fixtureIds[1]}`);
    const listingOnlyApi = await json(`/api/products/${fixtureIds[1]}`);
    const listingOnlyMarket = await json(`/api/products?listing=${fixtureIds[1]}`);
    assert(listingOnly.status === 200 && listingOnly.body.includes("a business seller"), "A listing-only business shop used the listing classification.");
    assert(listingOnlyApi.status === 200 && listingOnlyApi.body?.seller?.legalName === "Fixture Cards Ltd", "A listing-only business shop published the saved listing identity.");
    assert(listingOnlyMarket.body?.group?.product?.seller_kind === "business", "Market search classified the listing-only business shop as business.");

    const mixedListing = await page(`/listing/${fixtureIds[2]}`);
    const mixedApi = await json(`/api/products/${fixtureIds[2]}`);
    const mixedMarket = await json(`/api/products?listing=${fixtureIds[2]}`);
    assert(mixedListing.status === 200 && labels(mixedListing.body).unresolved && !labels(mixedListing.body).leaked, "Mixed listings with no profile stayed unresolved and unpublished identity.");
    assert(mixedApi.status === 200 && mixedApi.body?.seller == null, "The identity API stayed closed for an unresolved shop.");
    assert(mixedMarket.body?.group?.product?.seller_kind === "unresolved", "Market search left mixed listings unresolved.");

    const privateSellerPage = await page("/seller/phase1-private-my1ho8ab");
    assert(privateSellerPage.status === 200 && labels(privateSellerPage.body).privateSale && !labels(privateSellerPage.body).business, "The private shop stayed private.");

    const commission = await json("/api/commission", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: [{ product_id: sandboxListing, quantity: 1 }] })
    });
    assert(commission.status === 200 && Number.isInteger(commission.body?.commissionPence), "The basket commission quote still returned a fee.");

    sql(`
      insert into public.seller_commission_approvals (seller_id, approved, approved_at, note)
      values ('${businessSeller}', true, now(), 'synthetic classification release check')
      on conflict (seller_id) do update set approved = true, approved_at = now(), note = 'synthetic classification release check';
    `);
    const approvedPage = await page("/seller/phase1-business-my1ho8ab");
    const approvedListing = await page(`/listing/${fixtureIds[0]}`);
    assert(approvedPage.status === 200 && labels(approvedPage.body).business, "Discount approval did not change the public business classification.");
    assert(approvedListing.status === 200 && approvedListing.body.includes("a business seller"), "Discount approval did not change the listing classification.");
    const liveRates = await json("/api/commission");
    assert(liveRates.body?.published === false && liveRates.body?.privateBps === 350 && liveRates.body?.businessBps === 350 && liveRates.body?.capPence === 15000, "Live commission stayed unpublished 3.5% with the £150 cap.");

    const checkout = await json("/api/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: [{ product_id: sandboxListing, quantity: 1 }] })
    });
    assert(checkout.status === 403, "Checkout stayed closed during the classification fixtures.");
  } finally {
    restore();
  }

  const restored = await page("/seller/sandbox-seller");
  const restoredApi = await json(`/api/products/${sandboxListing}`);
  assert(restored.status === 200 && labels(restored.body).privateSale && !labels(restored.body).leaked, "The sandbox shop was restored to a private seller.");
  assert(restoredApi.body?.seller == null, "The restored private listing did not publish identity.");
  assert(sql("select count(*) from public.orders") === ordersBefore, "Historical orders were not rewritten.");
  assert(sql("select count(*) from public.order_items") === itemsBefore, "Historical order items were not rewritten.");
  assert(sql("select count(*) from public.seller_commission_approvals where approved is true") === approvalsBefore, "Commission approvals were restored.");
  assert(sql(`select seller_business from public.products where id = '${sandboxListing}'`) === "f", "The sandbox listing flag was restored.");
  assert(sql(`select count(*) from public.products where name like 'SYNTHETIC CLASSIFY%'`) === "0", "Synthetic classification listings were removed.");
  void privateSeller;
  console.log("seller-classification-release-check passed");
}

main().catch((error) => {
  try { restore(); } catch { /* restore already attempted */ }
  console.error(error);
  process.exit(1);
});
