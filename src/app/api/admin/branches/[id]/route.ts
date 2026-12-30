import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { AuthorizationError, assertPermission } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const branchUpdateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().max(300).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  geofenceRadiusMeters: z.number().int().min(10).max(5000).optional(),
  timezone: z.string().trim().min(3).max(60).optional(),
  isActive: z.boolean().optional(),
  rotateQrSecret: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let user;
  try {
    user = await getSessionUser();
    assertPermission(user, "branch:manage");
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

  const parsed = branchUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.branch.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Cabang tidak ditemukan." }, { status: 404 });
    }

    const updated = await prisma.branch.update({
      where: { id },
      data: {
        ...(parsed.data.code !== undefined
          ? { code: parsed.data.code.toUpperCase() }
          : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.address !== undefined
          ? { address: parsed.data.address }
          : {}),
        ...(parsed.data.latitude !== undefined
          ? { latitude: parsed.data.latitude }
          : {}),
        ...(parsed.data.longitude !== undefined
          ? { longitude: parsed.data.longitude }
          : {}),
        ...(parsed.data.geofenceRadiusMeters !== undefined
          ? { geofenceRadiusMeters: parsed.data.geofenceRadiusMeters }
          : {}),
        ...(parsed.data.timezone !== undefined
          ? { timezone: parsed.data.timezone }
          : {}),
        ...(parsed.data.isActive !== undefined
          ? { isActive: parsed.data.isActive }
          : {}),
        ...(parsed.data.rotateQrSecret
          ? { qrSecretKey: randomBytes(32).toString("hex") }
          : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        latitude: true,
        longitude: true,
        geofenceRadiusMeters: true,
        timezone: true,
        isActive: true,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: "UPDATE_BRANCH",
      entityType: "Branch",
      entityId: id,
      oldValues: {
        code: existing.code,
        name: existing.name,
        geofenceRadiusMeters: existing.geofenceRadiusMeters,
        isActive: existing.isActive,
      },
      newValues: updated,
    });

    return NextResponse.json({ branch: updated });
  } catch (error) {
    console.error("[PATCH /api/admin/branches/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui cabang." },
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
    assertPermission(user, "branch:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.branch.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Cabang tidak ditemukan." }, { status: 404 });
    }

    await prisma.branch.delete({ where: { id } });

    await recordAuditLog({
      userId: user.id,
      action: "DELETE_BRANCH",
      entityType: "Branch",
      entityId: id,
      oldValues: { code: existing.code, name: existing.name },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/admin/branches/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus cabang. Pastikan tidak ada data terkait yang terkunci." },
      { status: 500 }
    );
  }
}
