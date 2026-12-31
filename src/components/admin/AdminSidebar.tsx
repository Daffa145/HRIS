"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, LogOut, QrCode, X, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getRoleLabel } from "@/lib/rbac";
import {
  getInitials,
  type BranchRow,
  type CurrentAdminUser,
  type SystemSettingsState,
} from "./types";

export interface NavGroup {
  title: string;
  items: Array<{
    href: string;
    label: string;
    icon: LucideIcon;
    visible: boolean;
  }>;
}

interface AdminSidebarProps {
  navGroups: NavGroup[];
  branches: BranchRow[];
  currentUser: CurrentAdminUser;
  settings: SystemSettingsState;
  onLogout: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function SidebarContent({
  navGroups,
  branches,
  currentUser,
  settings,
  onLogout,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = usePathname();

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1.5">
          <Link href="/" className="block min-w-0 hover:opacity-90 transition">
            <BrandLogo
              systemName={settings.systemName}
              logoUrl={settings.logoUrl}
              subtitle="Operations Suite"
              dark
            />
          </Link>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
              aria-label="Tutup menu"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="space-y-5">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((i) => i.visible);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title} className="space-y-1">
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  {group.title}
                </div>
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => onCloseMobile?.()}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                        isActive
                          ? "bg-white/[0.11] text-white border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] font-semibold"
                          : "text-slate-400 border border-transparent hover:bg-white/[0.05] hover:text-slate-100"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? "text-amber-300" : "text-slate-500"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="space-y-1.5 border-t border-white/[0.07] pt-4">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Layar QR Cabang
          </div>
          {branches.slice(0, 4).map((b) => (
            <Link
              key={b.id}
              href={`/kiosk/${b.code}`}
              className="group flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-400 hover:bg-white/[0.05] hover:text-white transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                <QrCode className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-300 shrink-0" />
                <span className="truncate">Kiosk {b.code}</span>
              </span>
              <ArrowUpRight className="h-3 w-3 text-slate-600 group-hover:text-slate-300 shrink-0" />
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-xs font-bold text-amber-300 ring-1 ring-amber-400/25">
            {getInitials(currentUser.name)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">
              {currentUser.name}
            </div>
            <div className="text-[10px] font-medium text-slate-400">
              {getRoleLabel(currentUser.role)}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-300 hover:bg-rose-500/15 hover:text-rose-300 hover:border-rose-500/30 transition cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar Sesi
        </button>
      </div>
    </>
  );
}

export function AdminSidebar(props: AdminSidebarProps) {
  return (
    <>
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col lg:justify-between lg:overflow-y-auto border-r border-slate-800/80 bg-[#0B1120] p-5 shrink-0">
        <SidebarContent {...props} onCloseMobile={undefined} />
      </aside>

      {props.mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={props.onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between overflow-y-auto border-r border-slate-800 bg-[#0B1120] p-5 shadow-2xl">
            <SidebarContent {...props} />
          </aside>
        </div>
      )}
    </>
  );
}
