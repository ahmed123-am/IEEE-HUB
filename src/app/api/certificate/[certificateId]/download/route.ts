import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { certificates, fileAssets } from "@/db/schema";
import { storedFileResponse } from "@/lib/storage";

export async function GET(_request: Request, context: { params: Promise<{ certificateId: string }> }) {
  const { certificateId } = await context.params;
  const [record] = await db.select({ assetId: certificates.generatedAssetId, guestRegistrationId: certificates.guestRegistrationId, status: certificates.status })
    .from(certificates).where(eq(certificates.id, certificateId)).limit(1);
  if (!record || !record.guestRegistrationId || record.status !== "issued" || !record.assetId) return Response.json({ error: "FILE_NOT_FOUND" }, { status: 404 });
  const [asset] = await db.select().from(fileAssets).where(and(eq(fileAssets.id, record.assetId), eq(fileAssets.category, "certificate"))).limit(1);
  if (!asset) return Response.json({ error: "FILE_NOT_FOUND" }, { status: 404 });
  try {
    return await storedFileResponse(asset.storageKey, asset.originalName, asset.contentType);
  } catch {
    return Response.json({ error: "FILE_UNAVAILABLE" }, { status: 404 });
  }
}
