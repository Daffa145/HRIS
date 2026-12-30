import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { KioskDisplay } from "@/components/kiosk/KioskDisplay";

interface KioskPageProps {
  params: Promise<{ branchCode: string }>;
}

async function KioskContent({ params }: KioskPageProps) {
  const { branchCode } = await params;
  const normalizedCode = branchCode.trim().toUpperCase();
  const settings = await getSystemSettings();

  let initialBranch = null;
  let initialError: string | null = null;

  try {
    const branch = await prisma.branch.findFirst({
      where: {
        code: normalizedCode,
        isActive: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        geofenceRadiusMeters: true,
        timezone: true,
      },
    });

    if (!branch) {
      initialError = `Cabang '${normalizedCode}' tidak ditemukan atau sedang nonaktif.`;
    } else {
      initialBranch = branch;
    }
  } catch {
    console.warn("[KioskPage] Database PostgreSQL belum dapat dijangkau.");
    initialError =
      "Belum dapat terhubung ke database PostgreSQL di localhost:5432. Pastikan server PostgreSQL aktif dan migrasi Prisma sudah dijalankan.";
  }

  return (
    <KioskDisplay
      branchCode={normalizedCode}
      initialBranch={initialBranch}
      initialError={initialError}
      systemName={settings.systemName}
      logoUrl={settings.logoUrl}
    />
  );
}

export default function KioskPage({ params }: KioskPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1120] text-slate-300 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
            <p className="text-sm text-slate-400">Menyiapkan layar Kiosk...</p>
          </div>
        </div>
      }
    >
      <KioskContent params={params} />
    </Suspense>
  );
}
