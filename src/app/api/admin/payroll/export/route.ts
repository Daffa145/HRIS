import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertPermission,
  canAccessAllBranches,
} from "@/lib/rbac";
import { getUsersBankMap } from "@/lib/user-bank";

function csvCell(val: string | number | null | undefined): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "employee:view_sensitive");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status")?.trim().toUpperCase();
  const allowedStatuses = new Set(["DRAFT", "FINALIZED", "PAID"]);

  const allBranches = canAccessAllBranches(actor.role);
  const [rows, bankMap] = await Promise.all([
    prisma.payroll.findMany({
      where: {
        ...(allBranches ? {} : { branchId: actor.branchId ?? "__none__" }),
        ...(statusParam && allowedStatuses.has(statusParam)
          ? { status: statusParam as "DRAFT" | "FINALIZED" | "PAID" }
          : {}),
      },
      orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
      take: 500,
      include: {
        user: { select: { name: true, employeeCode: true, position: true } },
        branch: { select: { code: true, name: true } },
      },
    }),
    getUsersBankMap(),
  ]);

  const header = [
    "Kode Karyawan",
    "Nama Karyawan",
    "Jabatan",
    "Cabang",
    "Nama Bank",
    "No. Rekening",
    "Periode Mulai",
    "Periode Selesai",
    "Skema",
    "Hadir (Hari)",
    "Telat (Menit)",
    "Lembur (Menit)",
    "Gaji Pokok",
    "Tunjangan",
    "Lembur (Rp)",
    "Potongan Telat",
    "Potongan BPJS",
    "Potongan PPh21",
    "Potongan Kasbon",
    "Take Home Pay",
    "Status",
  ].join(",");

  const lines = rows.map((p) => {
    const bank = bankMap.get(p.userId);
    return [
      csvCell(p.user.employeeCode ?? "-"),
      csvCell(p.user.name),
      csvCell(p.user.position ?? "-"),
      csvCell(`${p.branch.code} - ${p.branch.name}`),
      csvCell(bank?.bankName ?? "-"),
      csvCell(bank?.bankAccountNumber ?? "-"),
      csvCell(p.periodStart.toISOString().slice(0, 10)),
      csvCell(p.periodEnd.toISOString().slice(0, 10)),
      csvCell(p.payType),
      csvCell(p.presentDays),
      csvCell(p.lateMinutesTotal),
      csvCell(p.overtimeMinutesTotal),
      csvCell(p.grossPay),
      csvCell(p.allowances),
      csvCell(p.overtimePay),
      csvCell(p.deductions),
      csvCell(p.bpjsDeduction),
      csvCell(p.taxDeduction),
      csvCell(p.loanDeduction),
      csvCell(p.netPay),
      csvCell(p.status),
    ].join(",");
  });

  const csvContent = `\uFEFF${[header, ...lines].join("\r\n")}`;
  const todayStr = new Date().toISOString().slice(0, 10);

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rekap-payroll-${todayStr}.csv"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
