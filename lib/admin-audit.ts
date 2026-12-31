import { supabaseAdmin } from "@/lib/supabase";

export type AdminAuditEvent = {
  id: string;
  admin_id: string;
  action: string;
  target_kind: string;
  target_id: string;
  detail: string;
  created_at: string;
};

function missing(message: string) {
  return /admin_audit_events|schema cache/i.test(message);
}

export async function recordAdminAudit(input: {
  adminId: string;
  action: string;
  targetKind?: string;
  targetId?: string;
  detail?: string;
}) {
  const inserted = await supabaseAdmin().from("admin_audit_events").insert({
    admin_id: input.adminId,
    action: input.action.slice(0, 80),
    target_kind: (input.targetKind ?? "").slice(0, 40),
    target_id: (input.targetId ?? "").slice(0, 80),
    detail: (input.detail ?? "").slice(0, 500)
  });
  if (inserted.error && missing(inserted.error.message)) return { stored: false };
  if (inserted.error) throw new Error("The administrator audit log could not be written.");
  return { stored: true };
}

export async function loadAdminAudit(limit = 50) {
  const loaded = await supabaseAdmin()
    .from("admin_audit_events")
    .select("id,admin_id,action,target_kind,target_id,detail,created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(200, Math.max(1, limit)));
  if (loaded.error && missing(loaded.error.message)) return [] as AdminAuditEvent[];
  if (loaded.error) throw new Error("The administrator audit log could not be loaded.");
  return (loaded.data ?? []) as AdminAuditEvent[];
}
