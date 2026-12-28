import { randomUUID } from "crypto";
import { readFileSync, writeFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

function envValue(name: string) {
  const line = readFileSync(".env.local", "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).find((row) => row.startsWith(`${name}=`));
  return (line ?? "").slice(name.length + 1).trim().replace(/^"|"$/g, "");
}

const shopUrl = envValue("NEXT_PUBLIC_SUPABASE_URL");
if (!shopUrl.startsWith("http://127.0.0.1:54321")) throw new Error("local only");
const admin = createClient(shopUrl, envValue("SUPABASE_SERVICE_ROLE_KEY"), { auth: { autoRefreshToken: false, persistSession: false } });
const stamp = Date.now().toString(36);
const email = `phase4-browser-${stamp}@example.test`;
const password = `Tmp-${randomUUID()}`;

async function main() {
  const action = process.argv[2] || "create";
  if (action === "cleanup") {
    const saved = JSON.parse(readFileSync("phase4-browser-account.json", "utf8")) as { id: string };
    await admin.from("listing_templates").delete().eq("owner_id", saved.id);
    await admin.from("seller_profiles").delete().eq("seller_id", saved.id);
    await admin.auth.admin.deleteUser(saved.id);
    console.log("cleaned");
    return;
  }
  const made = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: "Phase 4 Browser" } });
  if (made.error || !made.data.user) throw new Error("create failed");
  await admin.from("seller_profiles").insert({ seller_id: made.data.user.id, display_name: "Phase 4 Browser", slug: `phase4-browser-${stamp}`, seller_business: false });
  writeFileSync("phase4-browser-account.json", JSON.stringify({ id: made.data.user.id, email, password }));
  console.log("created");
}

void main();
