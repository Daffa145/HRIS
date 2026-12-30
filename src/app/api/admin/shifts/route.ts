import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  assertPermission,
  canAccessAllBranches,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const shiftCreateSchema = z.object({
  branchId: z.string().cuid("ID cabang tidak valid."),
  name: z.string().trim().min(2, "Nama shift minimal 2 karakter.").max(80),
  startTime: z.string().regex(timeRegex, "Format jam masuk harus HH:mm."),
  endTime: z.string().regex(timeRegex, "Format jam pulang harus HH:mm."),
  graceMinutes: z.number().int().min(0).max(180).default(15),
  isOvernight: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const allBranches = canAccessAllBranches(user.role);
  const shifts = await prisma.shift.findMany({
    where: allBranches ? {} : { branchId: user.branchId ?? "__none__" },
    orderBy: [{ branchId: "asc" }, { startTime: "asc" }],
    include: { branch: { select: { code: true, name: true } } },
  });

  return NextResponse.json({ shifts });
}

export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = shiftCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data shift tidak valid." },
      { status: 400 }
    );
  }

  try {
    assertBranchAccess(user, parsed.data.branchId);

    const created = await prisma.shift.create({
      data: parsed.data,
      include: { branch: { select: { code: true, name: true } } },
    });

    await recordAuditLog({
      userId: user.id,
      action: "CREATE_SHIFT",
      entityType: "Shift",
      entityId: created.id,
      newValues: {
        name: created.name,
        branchId: created.branchId,
        startTime: created.startTime,
        endTime: created.endTime,
      },
    });

    return NextResponse.json({ shift: created }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[POST /api/admin/shifts] Error:", errorMessage(err));
    return NextResponse.json(
      { error: "Gagal membuat shift baru." },
      { status: 500 }
    );
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
