import { prisma } from "@/lib/prisma";

export interface SystemSettingsData {
  systemName: string;
  appUrl: string;
  logoPath: string | null;
  logoUrl: string | null;
}

const DEFAULT_SETTINGS: SystemSettingsData = {
  systemName: "KaryaSync HRIS",
  appUrl: "http://localhost:3000",
  logoPath: null,
  logoUrl: null,
};

export async function getSystemSettings(): Promise<SystemSettingsData> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { id: "default" },
    });

    if (!row) {
      return DEFAULT_SETTINGS;
    }

    return {
      systemName: row.systemName,
      appUrl: row.appUrl,
      logoPath: row.logoPath,
      logoUrl: row.logoPath
        ? `/api/public/logo?v=${row.updatedAt.getTime()}`
        : null,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
