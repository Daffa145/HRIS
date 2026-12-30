import { NextResponse } from "next/server";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ALL_ROLES, hasPermission } from "@/lib/rbac";
import {
  ensureRolePermissionsLoaded,
  resetRolePermissionsInDb,
  updateRolePermissionsInDb,
} from "@/lib/rbac-store";

const patchSchema = z.object({
  matrix: z.record(z.enum(["SUPER_ADMIN", "HR_ADMIN", "BRANCH_MANAGER", "EMPLOYEE"]), z.array(z.string())),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user || !hasPermission(user.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const matrix = await ensureRolePermissionsLoaded(true);
  return NextResponse.json({ matrix });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Pemilik / Admin Utama yang dapat mengubah hak akses." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Format data hak akses tidak valid." }, { status: 400 });
    }

    let latest = await ensureRolePermissionsLoaded(true);
    for (const role of ALL_ROLES) {
      const nextPerms = parsed.data.matrix[role as Role];
      if (nextPerms) {
        latest = await updateRolePermissionsInDb(role, nextPerms);
      }
    }

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "UPDATE_RBAC_PERMISSIONS",
        entityType: "RolePermission",
        entityId: "matrix",
        newValues: latest,
      },
    });

    return NextResponse.json({ matrix: latest });
  } catch (err) {
    console.error("[PATCH /api/admin/rbac]", err);
    return NextResponse.json(
      { error: "Gagal menyimpan perubahan hak akses." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Pemilik / Admin Utama yang dapat mereset hak akses." },
      { status: 403 },
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    if (body?.action !== "RESET") {
      return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
    }

    const matrix = await resetRolePermissionsInDb();

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "RESET_RBAC_PERMISSIONS",
        entityType: "RolePermission",
        entityId: "matrix",
        newValues: matrix,
      },
    });

    return NextResponse.json({ matrix });
  } catch (err) {
    console.error("[POST /api/admin/rbac]", err);
    return NextResponse.json(
      { error: "Gagal mereset hak akses." },
      { status: 500 },
    );
  }
}
