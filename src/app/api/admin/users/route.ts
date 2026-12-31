import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser, hashPassword } from "@/lib/auth";
import {
  AuthorizationError,
  assertPermission,
  canAccessAllBranches,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import {
  findRoleMasterByCode,
  findRoleMasterById,
  hasRoleMasterDelegate,
  setUserRoleMasterId,
} from "@/lib/role-master";
import { updateUserBankInfo } from "@/lib/user-bank";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(120),
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(6, "Password minimal 6 karakter.").max(128),
  employeeCode: z.string().trim().max(32).optional().nullable(),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^\d*$/, "No. WhatsApp hanya boleh berisi angka.")
    .optional()
    .nullable(),
  bankName: z.string().trim().max(60).optional().nullable(),
  bankAccountNumber: z
    .string()
    .trim()
    .max(40)
    .regex(/^\d*$/, "No. Rekening hanya boleh berisi angka.")
    .optional()
    .nullable(),
  position: z.string().trim().max(80).optional().nullable(),
  department: z.string().trim().max(80).optional().nullable(),
  role: z
    .enum(["SUPER_ADMIN", "HR_ADMIN", "BRANCH_MANAGER", "EMPLOYEE"])
    .default("EMPLOYEE"),
  roleMasterId: z.string().trim().min(1).max(64).optional().nullable(),
  branchId: z.string().trim().min(1).max(64).optional().nullable(),
  payType: z.enum(["MONTHLY", "DAILY", "HOURLY"]).default("MONTHLY"),
  baseSalary: z.number().int().min(0).max(1_000_000_000).default(0),
  annualLeaveQuota: z.number().int().min(0).max(60).default(12),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  const allBranches = canAccessAllBranches(user.role);
  const users = await prisma.user.findMany({
    where: allBranches ? {} : { branchId: user.branchId ?? "__none__" },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      employeeCode: true,
      phone: true,
      position: true,
      department: true,
      role: true,
      branchId: true,
      payType: true,
      baseSalary: true,
      annualLeaveQuota: true,
      isActive: true,
      branch: { select: { code: true, name: true } },
    },
  });
  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data karyawan tidak valid." },
      { status: 400 }
    );
  }

  if (
    (parsed.data.role === "SUPER_ADMIN" || parsed.data.role === "HR_ADMIN") &&
    actor.role !== "SUPER_ADMIN"
  ) {
    return NextResponse.json(
      {
        error:
          "Hanya Super Admin yang berwenang membuat akun Super Admin atau HR Admin.",
      },
      { status: 403 }
    );
  }

  const email = parsed.data.email.toLowerCase();

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: `Email '${email}' sudah terdaftar.` },
        { status: 409 }
      );
    }

    let resolvedRole = parsed.data.role;
    let resolvedRoleMasterId = parsed.data.roleMasterId ?? null;
    let resolvedRoleMasterMeta: { name: string; badgeClass: string } | null = null;

    if (resolvedRoleMasterId) {
      const rm = await findRoleMasterById(resolvedRoleMasterId);
      if (!rm || !rm.isActive) {
        return NextResponse.json(
          { error: "Master Role tidak ditemukan atau nonaktif." },
          { status: 400 }
        );
      }
      resolvedRole = rm.baseRole;
      resolvedRoleMasterMeta = { name: rm.name, badgeClass: rm.badgeClass };
      if (
        (resolvedRole === "SUPER_ADMIN" || resolvedRole === "HR_ADMIN") &&
        actor.role !== "SUPER_ADMIN"
      ) {
        return NextResponse.json(
          {
            error:
              "Hanya Pemilik yang berwenang membuat akun Pemilik atau Admin HRD.",
          },
          { status: 403 }
        );
      }
    } else {
      const fallbackRm = await findRoleMasterByCode(resolvedRole);
      resolvedRoleMasterId = fallbackRm?.id ?? null;
      if (fallbackRm) {
        resolvedRoleMasterMeta = { name: fallbackRm.name, badgeClass: fallbackRm.badgeClass };
      }
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const useDelegate = hasRoleMasterDelegate();

    const created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        employeeCode: parsed.data.employeeCode || null,
        phone: parsed.data.phone || null,
        position: parsed.data.position || null,
        department: parsed.data.department || null,
        role: resolvedRole,
        ...(useDelegate ? { roleMasterId: resolvedRoleMasterId } : {}),
        branchId: parsed.data.branchId || null,
        payType: parsed.data.payType,
        baseSalary: parsed.data.baseSalary,
        annualLeaveQuota: parsed.data.annualLeaveQuota,
      },
      select: {
        id: true,
        name: true,
        email: true,
        employeeCode: true,
        role: true,
        branchId: true,
        payType: true,
        baseSalary: true,
        isActive: true,
        branch: { select: { name: true } },
      },
    });

    if (!useDelegate && resolvedRoleMasterId) {
      await setUserRoleMasterId(created.id, resolvedRoleMasterId);
    }

    if (parsed.data.bankName !== undefined || parsed.data.bankAccountNumber !== undefined) {
      await updateUserBankInfo(
        created.id,
        parsed.data.bankName ?? null,
        parsed.data.bankAccountNumber ?? null
      );
    }

    const responseUser = {
      ...created,
      phone: parsed.data.phone || null,
      bankName: parsed.data.bankName || null,
      bankAccountNumber: parsed.data.bankAccountNumber || null,
      roleMasterId: resolvedRoleMasterId,
      roleMaster: resolvedRoleMasterMeta,
    };

    await recordAuditLog({
      userId: actor.id,
      action: "CREATE_USER",
      entityType: "User",
      entityId: created.id,
      newValues: {
        name: created.name,
        email: created.email,
        role: created.role,
        payType: created.payType,
        baseSalary: created.baseSalary,
      },
    });

    return NextResponse.json({ user: responseUser }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/admin/users] Error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan karyawan baru." },
      { status: 500 }
    );
  }
}
