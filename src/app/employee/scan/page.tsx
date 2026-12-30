import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { ScanAttendanceClient } from "@/components/employee/ScanAttendanceClient";

interface EmployeeScanPageProps {
  searchParams: Promise<{ branch?: string; token?: string }>;
}

async function ScanContent({ searchParams }: EmployeeScanPageProps) {
  const user = await getSessionUser();
  const { branch, token } = await searchParams;

  if (!user) {
    const query = new URLSearchParams();
    if (branch) query.set("branch", branch);
    if (token) query.set("token", token);
    const nextUrl = query.toString()
      ? `/employee/scan?${query.toString()}`
      : "/employee/scan";
    redirect(`/login?next=${encodeURIComponent(nextUrl)}`);
  }

  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [todayRecord, profile, branches, settings] = await Promise.all([
    prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: user.id,
          date: new Date(`${todayStr}T00:00:00.000Z`),
        },
      },
      select: {
        clockInAt: true,
        clockOutAt: true,
      },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        position: true,
        employeeCode: true,
        branch: {
          select: {
            name: true,
            code: true,
            latitude: true,
            longitude: true,
            geofenceRadiusMeters: true,
          },
        },
      },
    }),
    prisma.branch.findMany({
      where: { isActive: true },
      select: {
        code: true,
        name: true,
        latitude: true,
        longitude: true,
        geofenceRadiusMeters: true,
      },
    }),
    getSystemSettings(),
  ]);

  return (
    <ScanAttendanceClient
      user={{
        id: user.id,
        name: user.name,
        role: user.role,
        position: profile?.position ?? null,
        employeeCode: profile?.employeeCode ?? null,
        branchName: profile?.branch?.name ?? null,
        branchCode: profile?.branch?.code ?? null,
      }}
      branches={branches}
      systemSettings={{
        systemName: settings.systemName,
        logoUrl: settings.logoUrl,
      }}
      initialBranchCode={branch?.toUpperCase() ?? ""}
      initialToken={token ?? ""}
      todayStatus={{
        clockedIn: Boolean(todayRecord?.clockInAt),
        clockedOut: Boolean(todayRecord?.clockOutAt),
        clockInTime: todayRecord?.clockInAt?.toISOString() ?? null,
        clockOutTime: todayRecord?.clockOutAt?.toISOString() ?? null,
      }}
    />
  );
}

export default function EmployeeScanPage({
  searchParams,
}: EmployeeScanPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F5F7] flex items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-slate-900 border-t-transparent animate-spin" />
        </div>
      }
    >
      <ScanContent searchParams={searchParams} />
    </Suspense>
  );
}
