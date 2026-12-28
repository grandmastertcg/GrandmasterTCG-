import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { userFromRequest } from "@/lib/require-user";
import { enforceRateLimit } from "@/lib/rate-limit";
import { parseListingTemplate, templateFromRow } from "@/lib/listing-templates";

function missingTable(message: string) {
  return /listing_templates/.test(message);
}

export async function GET(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const loaded = await supabaseAdmin()
      .from("listing_templates")
      .select("id,name,game,language,condition,rarity,price_pence,stock,notes,updated_at")
      .eq("owner_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (loaded.error && missingTable(loaded.error.message)) {
      return NextResponse.json({ templates: [], ready: false, error: "Listing templates are not enabled in this database yet." });
    }
    if (loaded.error) throw loaded.error;
    return NextResponse.json({ templates: (loaded.data ?? []).map(templateFromRow), ready: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Templates could not be loaded.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const limited = await enforceRateLimit(request, "listing-create", user.id);
    if (limited) return limited;
    const parsed = parseListingTemplate(await request.json());
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const saved = await supabaseAdmin()
      .from("listing_templates")
      .insert({ ...parsed.row, owner_id: user.id })
      .select("id,name,game,language,condition,rarity,price_pence,stock,notes")
      .single();
    if (saved.error && missingTable(saved.error.message)) {
      return NextResponse.json({ error: "Listing templates are not enabled in this database yet." }, { status: 503 });
    }
    if (saved.error && /duplicate|unique/i.test(saved.error.message)) {
      return NextResponse.json({ error: "A template with that name already exists." }, { status: 409 });
    }
    if (saved.error) throw saved.error;
    return NextResponse.json({ template: templateFromRow(saved.data) }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The template could not be saved.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const limited = await enforceRateLimit(request, "listing-create", user.id);
    if (limited) return limited;
    const body = await request.json() as Record<string, unknown>;
    const id = String(body.id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown template." }, { status: 400 });
    const parsed = parseListingTemplate(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const saved = await supabaseAdmin()
      .from("listing_templates")
      .update({ ...parsed.row, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("owner_id", user.id)
      .select("id,name,game,language,condition,rarity,price_pence,stock,notes")
      .maybeSingle();
    if (saved.error && missingTable(saved.error.message)) {
      return NextResponse.json({ error: "Listing templates are not enabled in this database yet." }, { status: 503 });
    }
    if (saved.error && /duplicate|unique/i.test(saved.error.message)) {
      return NextResponse.json({ error: "A template with that name already exists." }, { status: 409 });
    }
    if (saved.error) throw saved.error;
    if (!saved.data) return NextResponse.json({ error: "That template is not yours." }, { status: 404 });
    return NextResponse.json({ template: templateFromRow(saved.data) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The template could not be updated.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await userFromRequest(request);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown template." }, { status: 400 });
    const removed = await supabaseAdmin().from("listing_templates").delete().eq("id", id).eq("owner_id", user.id).select("id").maybeSingle();
    if (removed.error && missingTable(removed.error.message)) {
      return NextResponse.json({ error: "Listing templates are not enabled in this database yet." }, { status: 503 });
    }
    if (removed.error) throw removed.error;
    if (!removed.data) return NextResponse.json({ error: "That template is not yours." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The template could not be removed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
