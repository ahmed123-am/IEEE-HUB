import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { activityLogs, hourLedger } from "@/db/schema";
import { apiError, getBranchBySlug, requireBranchAccess } from "@/lib/permissions";

const reversalSchema = z.object({ reason: z.string().trim().min(3).max(2000) });

export async function POST(request: Request, context: { params: Promise<{ slug: string; entryId: string }> }) {
  try {
    const { slug, entryId } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await requireBranchAccess(branch.id, true);
    if (!["branch_admin", "supervisor", "council"].includes(access.role)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const parsed = reversalSchema.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "INVALID_INPUT", details: parsed.error.flatten() }, { status: 400 });
    const [entry] = await db.select().from(hourLedger).where(and(eq(hourLedger.id, entryId), eq(hourLedger.branchId, branch.id))).limit(1);
    if (!entry || entry.kind === "reversal") return Response.json({ error: "ENTRY_NOT_REVERSIBLE" }, { status: 409 });
    const [existing] = await db.select({ id: hourLedger.id }).from(hourLedger)
      .where(and(eq(hourLedger.branchId, branch.id), eq(hourLedger.kind, "reversal"), eq(hourLedger.sourceType, "hour_ledger_reversal"), eq(hourLedger.sourceId, entry.id))).limit(1);
    if (existing) return Response.json({ error: "ENTRY_ALREADY_REVERSED" }, { status: 409 });

    const result = await db.transaction(async (tx) => {
      const [reversal] = await tx.insert(hourLedger).values({
        branchId: branch.id,
        seasonId: entry.seasonId,
        userId: entry.userId,
        kind: "reversal",
        delta: (-Number(entry.delta)).toFixed(2),
        sourceType: "hour_ledger_reversal",
        sourceId: entry.id,
        reason: parsed.data.reason,
        createdBy: access.session!.user.id,
        approvedBy: access.session!.user.id,
      }).returning();
      await tx.insert(activityLogs).values({ branchId: branch.id, actorUserId: access.session!.user.id, action: "hours_entry_reversed", entityType: "hour_ledger", entityId: reversal.id, beforeData: { entryId, delta: entry.delta }, afterData: { reversalId: reversal.id, delta: reversal.delta, reason: parsed.data.reason } });
      return reversal;
    });
    return Response.json({ reversal: result }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
