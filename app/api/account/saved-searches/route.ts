import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { userFromRequest } from "@/lib/require-user";
import { SAVED_SEARCH_CAP, savedSearchFilters, savedSearchHref, savedSearchLabel } from "@/lib/saved-searches";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

function notReady(message: string) {
  return /saved_searches/.test(message);
}

export async function GET(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return privateJson({ error: "Please sign in." }, 401);
    const limited = await enforceRateLimit(request, "collection-read", user.id);
    if (limited) return limited;
    const loaded = await supabaseAdmin().from("saved_searches").select("id,label,href,filters,notify_enabled,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(SAVED_SEARCH_CAP);
    if (loaded.error) {
      if (notReady(loaded.error.message)) return privateJson({ error: "Saved searches are not ready yet.", ready: false, items: [] }, 503);
      throw loaded.error;
    }
    return privateJson({ items: loaded.data ?? [], ready: true });
  } catch {
    return privateJson({ error: "Saved searches could not be loaded.", items: [] }, 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return privateJson({ error: "Please sign in." }, 401);
    const limited = await enforceRateLimit(request, "collection-write", user.id);
    if (limited) return limited;
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? "save");
    if (action === "delete") {
      const id = String(body.id ?? "");
      const saved = await supabaseAdmin().from("saved_searches").delete().eq("id", id).eq("owner_id", user.id).select("id");
      if (saved.error) {
        if (notReady(saved.error.message)) return privateJson({ error: "Saved searches are not ready yet.", ready: false }, 503);
        throw saved.error;
      }
      if (!saved.data?.length) return privateJson({ error: "That saved search is not in your account." }, 404);
      return privateJson({ id });
    }
    if (action === "notify") {
      const id = String(body.id ?? "");
      const saved = await supabaseAdmin().from("saved_searches").update({ notify_enabled: body.notifyEnabled === true }).eq("id", id).eq("owner_id", user.id).select("id,notify_enabled");
      if (saved.error) {
        if (notReady(saved.error.message)) return privateJson({ error: "Saved searches are not ready yet.", ready: false }, 503);
        throw saved.error;
      }
      if (!saved.data?.length) return privateJson({ error: "That saved search is not in your account." }, 404);
      return privateJson({ id, notifyEnabled: saved.data[0].notify_enabled === true, emailDelivery: "off" });
    }
    const href = savedSearchHref(String(body.href ?? ""));
    if (!href) return privateJson({ error: "That search cannot be saved." }, 400);
    const filters = savedSearchFilters(body.filters);
    const label = String(body.label ?? savedSearchLabel(filters)).replace(/\s+/g, " ").trim().slice(0, 160) || savedSearchLabel(filters);
    const existing = await supabaseAdmin().from("saved_searches").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
    if (existing.error) {
      if (notReady(existing.error.message)) return privateJson({ error: "Saved searches are not ready yet.", ready: false }, 503);
      throw existing.error;
    }
    const already = await supabaseAdmin().from("saved_searches").select("id").eq("owner_id", user.id).eq("href", href).maybeSingle();
    if (!already.data && (existing.count ?? 0) >= SAVED_SEARCH_CAP) return privateJson({ error: "A buyer can save 8 searches." }, 400);
    const saved = await supabaseAdmin().from("saved_searches").upsert({
      owner_id: user.id,
      href,
      label,
      filters,
      notify_enabled: body.notifyEnabled === true
    }, { onConflict: "owner_id,href" }).select("id,label,href,notify_enabled").single();
    if (saved.error) {
      if (notReady(saved.error.message)) return privateJson({ error: "Saved searches are not ready yet.", ready: false }, 503);
      throw saved.error;
    }
    return privateJson({ item: saved.data, emailDelivery: "off" }, 201);
  } catch {
    return privateJson({ error: "The saved search could not be stored." }, 500);
  }
}
