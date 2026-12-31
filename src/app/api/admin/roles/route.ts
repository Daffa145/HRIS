import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { sanitizePermissions } from "@/lib/rbac-store";
import {
  createRoleMasterRecord,
  ensureDefaultRoleMasters,
  findRoleMasterByCode,
} from "@/lib/role-master";
import { recordAuditLog } from "@/lib/audit";

const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Kode role minimal 2 karakter.")
    .max(32)
    .regex(/^[A-Z0-9_]+$/, "Kode hanya boleh huruf kapital, angka, dan underscore (_)."),
  name: z.string().trim().min(2, "Nama role minimal 2 karakter.").max(60),
  description: z.string().trim().max(240).optional().nullable(),
  badgeClass: z.string().trim().max(160).optional(),
  baseRole: z.enum(["SUPER_ADMIN", "HR_ADMIN", "BRANCH_MANAGER", "EMPLOYEE"]).default("EMPLOYEE"),
  permissions: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user || !hasPermission(user.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const roles = await ensureDefaultRoleMasters();
  return NextResponse.json({ roles });
}

export async function POST(request: NextRequest) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Pemilik yang dapat menambah Master Role." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = createRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data role tidak valid." },
      { status: 400 }
    );
  }

  try {
    await ensureDefaultRoleMasters();

    const dup = await findRoleMasterByCode(parsed.data.code);
    if (dup) {
      return NextResponse.json(
        { error: `Kode role '${parsed.data.code}' sudah digunakan.` },
        { status: 409 }
      );
    }

    const cleanedPerms = sanitizePermissions(parsed.data.permissions);
    const created = await createRoleMasterRecord({
      code: parsed.data.code,
      name: parsed.data.name,
      description: parsed.data.description || null,
      badgeClass: parsed.data.badgeClass || "bg-slate-100 text-slate-700",
      baseRole: parsed.data.baseRole,
      permissions: cleanedPerms,
      isActive: parsed.data.isActive,
    });

    await recordAuditLog({
      userId: actor.id,
      action: "CREATE_ROLE_MASTER",
      entityType: "RoleMaster",
      entityId: created.id,
      newValues: { code: created.code, name: created.name, baseRole: created.baseRole },
    });

    return NextResponse.json({ role: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/roles]", err);
    return NextResponse.json({ error: "Gagal membuat role baru." }, { status: 500 });
  }
}
