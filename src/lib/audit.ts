import "server-only";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";

type AuditEntry = {
  branchId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  ipAddress?: string | null;
};

export async function writeAuditLog(entry: AuditEntry) {
  await db.insert(activityLogs).values({
    branchId: entry.branchId ?? null,
    actorUserId: entry.actorUserId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    beforeData: entry.beforeData ?? null,
    afterData: entry.afterData ?? null,
    ipAddress: entry.ipAddress ?? null,
  });
}
