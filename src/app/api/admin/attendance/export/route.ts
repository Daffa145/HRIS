import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertAuthenticated,
  assertBranchAccess,
  canAccessAllBranches,
  hasAnyPermission,
} from "@/lib/rbac";

function csvCell(value: string | number | null | undefined): string {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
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

  const branchIdParam = request.nextUrl.searchParams.get("branchId") ?? "ALL";
  const allBranches = canAccessAllBranches(actor.role);

  if (branchIdParam !== "ALL") {
    try {
      assertBranchAccess(actor, branchIdParam);
    } catch (err) {
      if (err instanceof AuthorizationError) {
        return NextResponse.json({ error: err.message }, { status: err.statusCode });
      }
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
  }

  const where =
    branchIdParam !== "ALL"
      ? { branchId: branchIdParam }
      : allBranches
      ? {}
      : { branchId: actor.branchId ?? "__none__" };

  const rows = await prisma.attendance.findMany({
    where,
    orderBy: [{ date: "desc" }, { clockInAt: "desc" }],
    take: 500,
    include: {
      user: { select: { name: true, employeeCode: true, email: true } },
      branch: { select: { code: true, name: true } },
    },
  });

  const header = [
    "Tanggal",
    "Kode Karyawan",
    "Nama",
    "Cabang",
    "Clock In",
    "Clock Out",
    "Status",
    "Telat (Menit)",
    "Metode",
    "Catatan",
  ].join(",");

  const lines = rows.map((r) =>
    [
      csvCell(r.date.toISOString().slice(0, 10)),
      csvCell(r.user.employeeCode ?? "-"),
      csvCell(r.user.name),
      csvCell(`${r.branch.code} - ${r.branch.name}`),
      csvCell(
        r.clockInAt
          ? new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }).format(r.clockInAt)
          : "-"
      ),
      csvCell(
        r.clockOutAt
          ? new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
            }).format(r.clockOutAt)
          : "-"
      ),
      csvCell(r.status),
      csvCell(r.lateMinutes),
      csvCell(r.verificationMethod),
      csvCell(r.notes ?? ""),
    ].join(",")
  );

  const csvContent = "\uFEFF" + [header, ...lines].join("\r\n");

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rekap-absensi-${new Date()
        .toISOString()
        .slice(0, 10)}.csv"`,
    },
  });
}
