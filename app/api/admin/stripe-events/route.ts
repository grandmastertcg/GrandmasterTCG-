import { NextRequest, NextResponse } from "next/server";
import { requireShopAdmin } from "@/lib/admin-guard";
import { supabaseAdmin } from "@/lib/supabase";
import { trackingUnavailable } from "@/lib/stripe-events";

export async function GET(request: NextRequest) {
  const admin = await requireShopAdmin(request);
  if (!admin.ok) return admin.response;

  const { data, error } = await supabaseAdmin()
    .from("stripe_events")
    .select("id,event_type,status,attempt_count,last_error,livemode,stripe_created,processed_at")
    .order("stripe_created", { ascending: false })
    .limit(50);
  if (error && trackingUnavailable(error.message)) return NextResponse.json({ events: [], tracking: false });
  if (error) return NextResponse.json({ error: "Webhook events could not be loaded." }, { status: 500 });
  return NextResponse.json({
    tracking: true,
    events: (data ?? []).map((row) => ({
      id: row.id,
      type: row.event_type,
      status: row.status,
      attempts: row.attempt_count,
      error: row.last_error,
      livemode: row.livemode,
      created: row.stripe_created,
      processedAt: row.processed_at
    }))
  });
}
