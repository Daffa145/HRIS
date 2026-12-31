import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { sanitizePermissions, updateRolePermissionsInDb } from "@/lib/rbac-store";
import {
  deleteRoleMasterRecord,
  findRoleMasterByCode,
  findRoleMasterById,
  updateRoleMasterRecord,
} from "@/lib/role-master";
import { recordAuditLog } from "@/lib/audit";

const updateRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Kode role minimal 2 karakter.")
    .max(32)
    .regex(/^[A-Z0-9_]+$/, "Kode hanya boleh huruf kapital, angka, dan underscore (_).")
    .optional(),
  name: z.string().trim().min(2, "Nama role minimal 2 karakter.").max(60).optional(),
  description: z.string().trim().max(240).nullable().optional(),
  badgeClass: z.string().trim().max(160).optional(),
  baseRole: z.enum(["SUPER_ADMIN", "HR_ADMIN", "BRANCH_MANAGER", "EMPLOYEE"]).optional(),
  permissions: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Pemilik yang dapat mengubah Master Role." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data role tidak valid." },
      { status: 400 }
    );
  }

  try {
    const existing = await findRoleMasterById(id);
    if (!existing) {
      return NextResponse.json({ error: "Role tidak ditemukan." }, { status: 404 });
    }

    if (parsed.data.code !== undefined && parsed.data.code !== existing.code) {
      const dup = await findRoleMasterByCode(parsed.data.code);
      if (dup && dup.id !== id) {
        return NextResponse.json(
          { error: `Kode role '${parsed.data.code}' sudah digunakan.` },
          { status: 409 }
        );
      }
    }

    const nextPerms =
      parsed.data.permissions !== undefined
        ? sanitizePermissions(parsed.data.permissions)
        : undefined;

    const isLockedOwner = existing.isSystem && existing.baseRole === "SUPER_ADMIN";

    const updated = await updateRoleMasterRecord(id, {
      ...(parsed.data.code !== undefined ? { code: parsed.data.code } : {}),
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.description !== undefined
        ? { description: parsed.data.description || null }
        : {}),
      ...(parsed.data.badgeClass !== undefined
        ? { badgeClass: parsed.data.badgeClass }
        : {}),
      ...(!existing.isSystem && parsed.data.baseRole !== undefined
        ? { baseRole: parsed.data.baseRole }
        : {}),
      ...(nextPerms !== undefined ? { permissions: nextPerms } : {}),
      ...(!isLockedOwner && parsed.data.isActive !== undefined
        ? { isActive: parsed.data.isActive }
        : {}),
    });

    if (existing.isSystem && nextPerms !== undefined) {
      await updateRolePermissionsInDb(existing.baseRole, nextPerms);
    }

    await recordAuditLog({
      userId: actor.id,
      action: "UPDATE_ROLE_MASTER",
      entityType: "RoleMaster",
      entityId: id,
      oldValues: { name: existing.name, baseRole: existing.baseRole },
      newValues: { name: updated.name, baseRole: updated.baseRole },
    });

    return NextResponse.json({ role: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/roles/[id]]", err);
    return NextResponse.json({ error: "Gagal memperbarui role." }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Pemilik yang dapat menghapus Master Role." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const existing = await findRoleMasterById(id);
    if (!existing) {
      return NextResponse.json({ error: "Role tidak ditemukan." }, { status: 404 });
    }
    if (existing.isSystem) {
      return NextResponse.json(
        { error: "Role bawaan sistem tidak dapat dihapus." },
        { status: 400 }
      );
    }
    if (existing.userCount > 0) {
      return NextResponse.json(
        {
          error: `Role masih digunakan oleh ${existing.userCount} akun. Pindahkan akun terlebih dahulu.`,
        },
        { status: 409 }
      );
    }

    await deleteRoleMasterRecord(id);

    await recordAuditLog({
      userId: actor.id,
      action: "DELETE_ROLE_MASTER",
      entityType: "RoleMaster",
      entityId: id,
      oldValues: { code: existing.code, name: existing.name },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/roles/[id]]", err);
    return NextResponse.json({ error: "Gagal menghapus role." }, { status: 500 });
  }
}
