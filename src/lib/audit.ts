import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export async function writeAudit(input: {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  try {
    await admin.from("audit_logs").insert({
      actor_id: input.actorId ?? null,
      action: input.action,
      entity: input.entity,
      entity_id: input.entityId ?? null,
      metadata: input.metadata ?? {},
      ip: input.ip ?? null,
    });
  } catch {
    // Auditing must never break the customer flow.
  }
}
