import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { AuthorizationError, assertPermission } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import {
  findRoleMasterByCode,
  findRoleMasterById,
  hasRoleMasterDelegate,
  setUserRoleMasterId,
} from "@/lib/role-master";
import { updateUserBankInfo } from "@/lib/user-bank";

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  employeeCode: z.string().trim().max(32).nullable().optional(),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^\d*$/, "No. WhatsApp hanya boleh berisi angka.")
    .nullable()
    .optional(),
  bankName: z.string().trim().max(60).nullable().optional(),
  bankAccountNumber: z
    .string()
    .trim()
    .max(40)
    .regex(/^\d*$/, "No. Rekening hanya boleh berisi angka.")
    .nullable()
    .optional(),
  position: z.string().trim().max(80).nullable().optional(),
  department: z.string().trim().max(80).nullable().optional(),
  branchId: z.string().trim().min(1).max(64).nullable().optional(),
  role: z
    .enum(["SUPER_ADMIN", "HR_ADMIN", "BRANCH_MANAGER", "EMPLOYEE"])
    .optional(),
  roleMasterId: z.string().trim().min(1).max(64).nullable().optional(),
  payType: z.enum(["MONTHLY", "DAILY", "HOURLY"]).optional(),
  baseSalary: z.number().int().min(0).max(1_000_000_000).optional(),
  annualLeaveQuota: z.number().int().min(0).max(60).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6, "Password baru minimal 6 karakter.").max(128).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "employee:manage");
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
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        role: true,
        branchId: true,
        payType: true,
        baseSalary: true,
        isActive: true,
      },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: "Karyawan tidak ditemukan." },
        { status: 404 }
      );
    }

    let nextRole = parsed.data.role;
    let nextRoleMasterId = parsed.data.roleMasterId;
    let nextRoleMasterMeta: { name: string; badgeClass: string } | null = null;

    if (nextRoleMasterId) {
      const rm = await findRoleMasterById(nextRoleMasterId);
      if (!rm || !rm.isActive) {
        return NextResponse.json(
          { error: "Master Role tidak ditemukan atau nonaktif." },
          { status: 400 }
        );
      }
      nextRole = rm.baseRole;
      nextRoleMasterMeta = { name: rm.name, badgeClass: rm.badgeClass };
    } else if (nextRole !== undefined) {
      const rm = await findRoleMasterByCode(nextRole);
      nextRoleMasterId = rm?.id ?? null;
      if (rm) {
        nextRoleMasterMeta = { name: rm.name, badgeClass: rm.badgeClass };
      }
    }

    if (
      (nextRole && nextRole !== targetUser.role) ||
      targetUser.role === "SUPER_ADMIN"
    ) {
      if (actor.role !== "SUPER_ADMIN") {
        return NextResponse.json(
          {
            error:
              "Hanya Pemilik yang berwenang mengubah role atau akun Pemilik.",
          },
          { status: 403 }
        );
      }
    }

    const newPasswordHash = parsed.data.password
      ? await hashPassword(parsed.data.password)
      : undefined;
    const useDelegate = hasRoleMasterDelegate();

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(newPasswordHash !== undefined
          ? { passwordHash: newPasswordHash }
          : {}),
        ...(parsed.data.employeeCode !== undefined
          ? { employeeCode: parsed.data.employeeCode || null }
          : {}),
        ...(parsed.data.phone !== undefined
          ? { phone: parsed.data.phone || null }
          : {}),
        ...(parsed.data.position !== undefined
          ? { position: parsed.data.position || null }
          : {}),
        ...(parsed.data.department !== undefined
          ? { department: parsed.data.department || null }
          : {}),
        ...(parsed.data.branchId !== undefined
          ? { branchId: parsed.data.branchId || null }
          : {}),
        ...(nextRole !== undefined ? { role: nextRole } : {}),
        ...(useDelegate && nextRoleMasterId !== undefined
          ? { roleMasterId: nextRoleMasterId }
          : {}),
        ...(parsed.data.payType !== undefined
          ? { payType: parsed.data.payType }
          : {}),
        ...(parsed.data.baseSalary !== undefined
          ? { baseSalary: parsed.data.baseSalary }
          : {}),
        ...(parsed.data.annualLeaveQuota !== undefined
          ? { annualLeaveQuota: parsed.data.annualLeaveQuota }
          : {}),
        ...(parsed.data.isActive !== undefined
          ? { isActive: parsed.data.isActive }
          : {}),
      },
      select: {
        id: true,
        email: true,
        name: true,
        employeeCode: true,
        phone: true,
        role: true,
        branchId: true,
        payType: true,
        baseSalary: true,
        isActive: true,
        branch: { select: { name: true } },
      },
    });

    if (!useDelegate && nextRoleMasterId !== undefined) {
      await setUserRoleMasterId(id, nextRoleMasterId);
    }

    await updateUserBankInfo(
      id,
      parsed.data.bankName,
      parsed.data.bankAccountNumber
    );

    await recordAuditLog({
      userId: actor.id,
      action: "UPDATE_USER_SENSITIVE",
      entityType: "User",
      entityId: targetUser.id,
      oldValues: {
        name: targetUser.name,
        role: targetUser.role,
        branchId: targetUser.branchId,
        payType: targetUser.payType,
        baseSalary: targetUser.baseSalary,
        isActive: targetUser.isActive,
      },
      newValues: {
        name: updated.name,
        role: updated.role,
        branchId: updated.branchId,
        payType: updated.payType,
        baseSalary: updated.baseSalary,
        isActive: updated.isActive,
        passwordReset: Boolean(newPasswordHash),
      },
    });

    return NextResponse.json({
      user: {
        ...updated,
        ...(parsed.data.bankName !== undefined ? { bankName: parsed.data.bankName || null } : {}),
        ...(parsed.data.bankAccountNumber !== undefined
          ? { bankAccountNumber: parsed.data.bankAccountNumber || null }
          : {}),
        ...(nextRoleMasterId !== undefined ? { roleMasterId: nextRoleMasterId } : {}),
        ...(nextRoleMasterMeta ? { roleMaster: nextRoleMasterMeta } : {}),
      },
    });
  } catch (error) {
    console.error("[PATCH /api/admin/users/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data karyawan." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "employee:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === actor.id) {
    return NextResponse.json(
      { error: "Anda tidak dapat menghapus akun Anda sendiri." },
      { status: 400 }
    );
  }

  try {
    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, role: true },
    });

    if (!targetUser) {
      return NextResponse.json(
        { error: "Karyawan tidak ditemukan." },
        { status: 404 }
      );
    }

    if (targetUser.role === "SUPER_ADMIN" && actor.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Hanya Super Admin yang dapat menghapus akun Super Admin." },
        { status: 403 }
      );
    }

    await prisma.user.delete({ where: { id } });

    await recordAuditLog({
      userId: actor.id,
      action: "DELETE_USER",
      entityType: "User",
      entityId: targetUser.id,
      oldValues: {
        email: targetUser.email,
        name: targetUser.name,
        role: targetUser.role,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/admin/users/[id]] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghapus karyawan." },
      { status: 500 }
    );
  }
}
