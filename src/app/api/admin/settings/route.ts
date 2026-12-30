import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { AuthorizationError, assertPermission } from "@/lib/rbac";
import { getSystemSettings } from "@/lib/settings";
import { testStorageConnection } from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";

const updateSettingsSchema = z.object({
  systemName: z
    .string()
    .trim()
    .min(2, "Nama sistem minimal 2 karakter.")
    .max(80, "Nama sistem maksimal 80 karakter."),
  appUrl: z
    .string()
    .trim()
    .url("URL aplikasi harus valid (contoh: https://hris.perusahaan.com)."),
});

export async function GET() {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "branch:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const [settings, storage] = await Promise.all([
    getSystemSettings(),
    testStorageConnection(),
  ]);

  return NextResponse.json({ settings, storage });
}

export async function PATCH(request: NextRequest) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "branch:manage");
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

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const cleanUrl = parsed.data.appUrl.replace(/\/+$/, "");

  try {
    const previous = await prisma.systemSetting.findUnique({
      where: { id: "default" },
    });

    const updated = await prisma.systemSetting.upsert({
      where: { id: "default" },
      update: {
        systemName: parsed.data.systemName,
        appUrl: cleanUrl,
      },
      create: {
        id: "default",
        systemName: parsed.data.systemName,
        appUrl: cleanUrl,
      },
    });

    await recordAuditLog({
      userId: actor.id,
      action: "UPDATE_SYSTEM_SETTINGS",
      entityType: "SystemSetting",
      entityId: "default",
      oldValues: previous
        ? { systemName: previous.systemName, appUrl: previous.appUrl }
        : undefined,
      newValues: { systemName: updated.systemName, appUrl: updated.appUrl },
    });

    return NextResponse.json({
      settings: {
        systemName: updated.systemName,
        appUrl: updated.appUrl,
        logoPath: updated.logoPath,
        logoUrl: updated.logoPath
          ? `/api/public/logo?v=${updated.updatedAt.getTime()}`
          : null,
      },
    });
  } catch (error) {
    console.error("[PATCH /api/admin/settings] Error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan sistem." },
      { status: 500 }
    );
  }
}
