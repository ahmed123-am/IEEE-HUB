import ExcelJS from "exceljs";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { branchMemberships, hourLedger } from "@/db/schema";
import { apiError, getBranchBySlug, getBranchViewerAccess } from "@/lib/permissions";

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params;
    const branch = await getBranchBySlug(slug);
    if (!branch) return Response.json({ error: "BRANCH_UNAVAILABLE" }, { status: 404 });
    const access = await getBranchViewerAccess(branch.id);
    if (!access.session?.user || (!access.membership && !access.platformView)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const historyViewer = access.membership?.status === "withdrawn" && Boolean(access.membership.accessAfterExit);
    if (historyViewer || !["branch_admin", "supervisor", "council", "platform_viewer"].includes(access.role ?? "")) return Response.json({ error: "FORBIDDEN" }, { status: 403 });

    const rows = await db.select({
      officialName: branchMemberships.officialName,
      studentNumber: branchMemberships.studentNumber,
      kind: hourLedger.kind,
      delta: hourLedger.delta,
      sourceType: hourLedger.sourceType,
      reason: hourLedger.reason,
      createdAt: hourLedger.createdAt,
    }).from(hourLedger)
      .innerJoin(branchMemberships, and(eq(branchMemberships.branchId, hourLedger.branchId), eq(branchMemberships.userId, hourLedger.userId)))
      .where(eq(hourLedger.branchId, branch.id))
      .orderBy(desc(hourLedger.createdAt));

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "IEEE Branch Hub";
    const sheet = workbook.addWorksheet("سجل الساعات", { views: [{ rightToLeft: true }] });
    sheet.columns = [
      { header: "اسم الطالب", key: "name", width: 30 },
      { header: "الرقم الجامعي", key: "studentNumber", width: 20 },
      { header: "نوع السجل", key: "kind", width: 22 },
      { header: "الساعات", key: "hours", width: 14 },
      { header: "المصدر", key: "source", width: 24 },
      { header: "السبب", key: "reason", width: 44 },
      { header: "التاريخ", key: "date", width: 22 },
    ];
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF153A50" } };
    for (const row of rows) sheet.addRow({
      name: row.officialName,
      studentNumber: row.studentNumber ?? "",
      kind: row.kind,
      hours: Number(row.delta),
      source: row.sourceType ?? "",
      reason: row.reason ?? "",
      date: row.createdAt.toISOString(),
    });
    sheet.autoFilter = { from: "A1", to: "G1" };
    const bytes = await workbook.xlsx.writeBuffer();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${branch.slug}-hours.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
