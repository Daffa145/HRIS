import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  assertAuthenticated,
  hasAnyPermission,
} from "@/lib/rbac";
import { readStorageObject } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let actor;
  try {
    actor = await getSessionUser();
    assertAuthenticated(actor);
    if (
      !hasAnyPermission(actor.role, [
        "attendance:view_all",
        "attendance:view_branch",
      ])
    ) {
      throw new AuthorizationError("Akses ditolak.", 403);
    }
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const type = request.nextUrl.searchParams.get("type") === "out" ? "out" : "in";

  try {
    const attendance = await prisma.attendance.findUnique({
      where: { id },
      select: {
        branchId: true,
        clockInSelfiePath: true,
        clockOutSelfiePath: true,
      },
    });

    if (!attendance) {
      return NextResponse.json(
        { error: "Data absensi tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(actor, attendance.branchId);

    const storedPath =
      type === "out"
        ? attendance.clockOutSelfiePath
        : attendance.clockInSelfiePath;

    if (!storedPath) {
      return NextResponse.json(
        { error: "Foto selfie tidak tersedia." },
        { status: 404 }
      );
    }

    const file = await readStorageObject(storedPath);
    if (!file) {
      return NextResponse.json(
        { error: "File foto tidak ditemukan di storage." },
        { status: 404 }
      );
    }

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.contentType,
        "Cache-Control": "private, max-age=120",
      },
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal memuat foto selfie." },
      { status: 500 }
    );
  }
}
