import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertPermission,
  canAccessAllBranches,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const branchCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Kode cabang minimal 2 karakter.")
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, "Kode cabang hanya boleh huruf, angka, - atau _."),
  name: z.string().trim().min(2, "Nama cabang minimal 2 karakter.").max(120),
  address: z.string().trim().max(300).optional().nullable(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  geofenceRadiusMeters: z.number().int().min(10).max(5000).default(100),
  timezone: z.string().trim().min(3).max(60).default("Asia/Jakarta"),
  isActive: z.boolean().default(true),
});

export async function GET() {
  let user;
  try {
    user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const allBranches = canAccessAllBranches(user.role);
  const branches = await prisma.branch.findMany({
    where: allBranches ? {} : { id: user.branchId ?? "__none__" },
    orderBy: { code: "asc" },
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
      createdAt: true,
    },
  });

  return NextResponse.json({ branches });
}

export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = branchCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data cabang tidak valid." },
      { status: 400 }
    );
  }

  const normalizedCode = parsed.data.code.toUpperCase();

  try {
    const existing = await prisma.branch.findUnique({
      where: { code: normalizedCode },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Kode cabang '${normalizedCode}' sudah digunakan.` },
        { status: 409 }
      );
    }

    const created = await prisma.branch.create({
      data: {
        code: normalizedCode,
        name: parsed.data.name,
        address: parsed.data.address ?? null,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        geofenceRadiusMeters: parsed.data.geofenceRadiusMeters,
        timezone: parsed.data.timezone,
        isActive: parsed.data.isActive,
        qrSecretKey: randomBytes(32).toString("hex"),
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
      action: "CREATE_BRANCH",
      entityType: "Branch",
      entityId: created.id,
      newValues: created,
    });

    return NextResponse.json({ branch: created }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/admin/branches] Error:", error);
    return NextResponse.json(
      { error: "Gagal membuat cabang baru." },
      { status: 500 }
    );
  }
}
