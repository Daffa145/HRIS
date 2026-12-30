import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  assertPermission,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "attendance:manual_override");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.attendance.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Data absensi tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(actor, existing.branchId);

    await prisma.attendance.delete({ where: { id } });

    await recordAuditLog({
      userId: actor.id,
      action: "DELETE_ATTENDANCE",
      entityType: "Attendance",
      entityId: id,
      oldValues: {
        userId: existing.userId,
        date: existing.date.toISOString().slice(0, 10),
        status: existing.status,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal menghapus data absensi." },
      { status: 500 }
    );
  }
}
