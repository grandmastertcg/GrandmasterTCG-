import { randomUUID } from "crypto";
import { importLockIsStale, importStillHoldsLock } from "@/lib/catalogue-sync";
import { supabaseAdmin } from "@/lib/supabase";

/** One lock for every provider. A second game cannot write while this token is current. */
export async function acquireCatalogueLock() {
  const db = supabaseAdmin();
  const token = randomUUID();
  const current = await db.from("catalogue_sync").select("lock_token,locked_at,paused").eq("id", 1).maybeSingle();
  if (current.error) throw new Error(current.error.message);
  if (!current.data) {
    const created = await db.from("catalogue_sync").insert({ id: 1 });
    if (created.error && !/duplicate/.test(created.error.message)) throw new Error(created.error.message);
  }
  if (current.data?.paused) return { token: "", paused: true, busy: false };
  const held = Boolean(current.data?.lock_token) && !importLockIsStale(current.data?.locked_at);
  if (held) return { token: "", paused: false, busy: true };
  let claim = db.from("catalogue_sync").update({ lock_token: token, locked_at: new Date().toISOString() }).eq("id", 1);
  claim = current.data?.lock_token
    ? claim.eq("lock_token", current.data.lock_token)
    : claim.is("lock_token", null);
  const saved = await claim.select("lock_token").maybeSingle();
  if (saved.error) throw new Error(saved.error.message);
  if (saved.data?.lock_token !== token) return { token: "", paused: false, busy: true };
  return { token, paused: false, busy: false };
}

export async function releaseCatalogueLock(token: string) {
  if (!token) return;
  await supabaseAdmin().from("catalogue_sync").update({ lock_token: null, locked_at: null }).eq("id", 1).eq("lock_token", token);
}

/** Renews the lock only when this worker still owns it. A stolen token writes nothing. */
export async function holdCatalogueLock(token: string) {
  const saved = await supabaseAdmin().from("catalogue_sync").update({ locked_at: new Date().toISOString() }).eq("id", 1).eq("lock_token", token).select("lock_token").maybeSingle();
  if (saved.error) throw new Error(saved.error.message);
  if (!importStillHoldsLock(saved.data?.lock_token, token)) {
    throw new Error("This import lost the lock, so it stopped without changing cards.");
  }
}

export async function catalogueDatabaseBytes() {
  const read = await supabaseAdmin().rpc("catalogue_database_bytes");
  if (read.error) throw new Error("Catalogue import stopped because the database size could not be read.");
  const bytes = Number(read.data);
  if (!Number.isFinite(bytes) || bytes < 0) throw new Error("Catalogue import stopped because the database size could not be read.");
  return bytes;
}
