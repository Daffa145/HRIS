import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  assertPermission,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const shiftUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  startTime: z.string().regex(timeRegex).optional(),
  endTime: z.string().regex(timeRegex).optional(),
  graceMinutes: z.number().int().min(0).max(180).optional(),
  isOvernight: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let user;
  try {
    user = await getSessionUser();
    assertPermission(user, "shift:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = shiftUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data shift tidak valid." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.shift.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Shift tidak ditemukan." }, { status: 404 });
    }

    assertBranchAccess(user, existing.branchId);

    const updated = await prisma.shift.update({
      where: { id },
      data: parsed.data,
      include: { branch: { select: { code: true, name: true } } },
    });

    await recordAuditLog({
      userId: user.id,
      action: "UPDATE_SHIFT",
      entityType: "Shift",
      entityId: id,
      oldValues: {
        name: existing.name,
        startTime: existing.startTime,
        endTime: existing.endTime,
        graceMinutes: existing.graceMinutes,
      },
      newValues: {
        name: updated.name,
        startTime: updated.startTime,
        endTime: updated.endTime,
        graceMinutes: updated.graceMinutes,
      },
    });

    return NextResponse.json({ shift: updated });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal memperbarui shift." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let user;
  try {
    user = await getSessionUser();
    assertPermission(user, "shift:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.shift.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Shift tidak ditemukan." }, { status: 404 });
    }

    assertBranchAccess(user, existing.branchId);

    await prisma.shift.delete({ where: { id } });

    await recordAuditLog({
      userId: user.id,
      action: "DELETE_SHIFT",
      entityType: "Shift",
      entityId: id,
      oldValues: { name: existing.name, branchId: existing.branchId },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal menghapus shift." },
      { status: 500 }
    );
  }
}
