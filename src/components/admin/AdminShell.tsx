"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Banknote,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock,
  LayoutDashboard,
  Megaphone,
  Menu,
  Settings,
  Shield,
  Users,
} from "lucide-react";
import { AdminSidebar, type NavGroup } from "./AdminSidebar";
import { NotificationBell } from "@/components/NotificationBell";
import type { BranchRow, CurrentAdminUser, SystemSettingsState } from "./types";

interface AdminShellProps {
  currentUser: CurrentAdminUser;
  branches: BranchRow[];
  systemSettings: SystemSettingsState;
  permissions: {
    canManageEmployees: boolean;
    canViewAuditLogs: boolean;
    canManageSettings: boolean;
    canViewPayroll: boolean;
  };
  children: React.ReactNode;
}

const ROUTE_META: Array<{ prefix: string; title: string; subtitle: string }> = [
  {
    prefix: "/admin/attendance",
    title: "Absensi Cabang",
    subtitle: "Pantau kehadiran harian, lihat foto selfie masuk/pulang, dan unduh rekap bulanan.",
  },
  {
    prefix: "/admin/shifts",
    title: "Jadwal & Jam Kerja",
    subtitle: "Atur jam kerja tiap shift dan tentukan jadwal kerja harian karyawan.",
  },
  {
    prefix: "/admin/requests",
    title: "Cuti, Lembur & Koreksi",
    subtitle: "Setujui atau tolak pengajuan cuti, izin, sakit, lembur, dan perbaikan jam absen.",
  },
  {
    prefix: "/admin/employees",
    title: "Data Karyawan & Gaji",
    subtitle: "Kelola profil karyawan, penempatan lokasi cabang, serta nominal gaji pokok.",
  },
  {
    prefix: "/admin/broadcast",
    title: "Broadcast WhatsApp",
    subtitle: "Kirim pengumuman HR ke WhatsApp dan notifikasi karyawan secara terpusat.",
  },
  {
    prefix: "/admin/branches",
    title: "Lokasi & Cabang",
    subtitle: "Atur alamat cabang, titik koordinat GPS, dan batas jarak aman untuk absen.",
  },
  {
    prefix: "/admin/payroll",
    title: "Gaji & Slip Karyawan",
    subtitle: "Hitung gaji otomatis per periode, atur tunjangan/kasbon, dan cetak slip gaji.",
  },
  {
    prefix: "/admin/rbac",
    title: "Akun & Hak Akses",
    subtitle: "Kelola akun login pengguna, reset kata sandi, dan lihat peran masing-masing akun.",
  },
  {
    prefix: "/admin/audit",
    title: "Riwayat Aktivitas",
    subtitle: "Pantau catatan perubahan penting di sistem agar data tetap aman dan transparan.",
  },
  {
    prefix: "/admin/settings",
    title: "Pengaturan Sistem",
    subtitle: "Ubah nama perusahaan, logo aplikasi, koneksi penyimpanan, dan keamanan akun.",
  },
  {
    prefix: "/admin",
    title: "Ringkasan Operasional",
    subtitle: "Lihat statistik kehadiran, keterlambatan, izin, dan status cabang secara cepat.",
  },
];

export function AdminShell({
  currentUser,
  branches,
  systemSettings,
  permissions,
  children,
}: AdminShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navGroups: NavGroup[] = [
    {
      title: "Ringkasan",
      items: [
        { href: "/admin", label: "Beranda", icon: LayoutDashboard, visible: true },
      ],
    },
    {
      title: "Operasional Harian",
      items: [
        { href: "/admin/attendance", label: "Absensi Cabang", icon: ClipboardCheck, visible: true },
        { href: "/admin/shifts", label: "Jadwal & Shift", icon: Clock, visible: true },
        { href: "/admin/requests", label: "Cuti & Lembur", icon: CalendarClock, visible: true },
        {
          href: "/admin/broadcast",
          label: "Broadcast WA",
          icon: Megaphone,
          visible: permissions.canManageEmployees,
        },
      ],
    },
    {
      title: "Karyawan & Gaji",
      items: [
        { href: "/admin/employees", label: "Data Karyawan", icon: Users, visible: true },
        { href: "/admin/branches", label: "Lokasi & Cabang", icon: Building2, visible: true },
        {
          href: "/admin/payroll",
          label: "Gaji & Slip",
          icon: Banknote,
          visible: permissions.canViewPayroll,
        },
      ],
    },
    {
      title: "Akun & Pengaturan",
      items: [
        {
          href: "/admin/rbac",
          label: "Akun & Hak Akses",
          icon: Shield,
          visible: permissions.canManageEmployees,
        },
        {
          href: "/admin/audit",
          label: "Riwayat Aktivitas",
          icon: Activity,
          visible: permissions.canViewAuditLogs,
        },
        {
          href: "/admin/settings",
          label: "Pengaturan Sistem",
          icon: Settings,
          visible: permissions.canManageSettings,
        },
      ],
    },
  ];

  const meta =
    ROUTE_META.find((item) =>
      item.prefix === "/admin" ? pathname === "/admin" : pathname.startsWith(item.prefix),
    ) ?? ROUTE_META[ROUTE_META.length - 1];

  useEffect(() => {
    document.title = `${meta.title} — ${systemSettings.systemName}`;
  }, [meta.title, systemSettings.systemName]);

  useEffect(() => {
    const version = systemSettings.logoUrl ?? systemSettings.systemName;
    const href = `/api/public/favicon?v=${encodeURIComponent(version)}`;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = href;
  }, [systemSettings.logoUrl, systemSettings.systemName]);

  return (
    <div className="flex min-h-screen bg-[#F4F5F7] text-slate-900">
      <AdminSidebar
        navGroups={navGroups}
        branches={branches}
        currentUser={currentUser}
        settings={systemSettings}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-950">{meta.title}</h1>
                <p className="text-[11px] text-slate-500">{meta.subtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-[11px] font-medium text-slate-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {branches.length} Cabang Aktif
              </span>
              <NotificationBell />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl p-4 sm:p-5">{children}</main>
      </div>
    </div>
  );
}
