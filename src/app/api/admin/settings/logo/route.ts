import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { AuthorizationError, assertPermission } from "@/lib/rbac";
import { deleteStorageObject, uploadStorageObject } from "@/lib/storage";
import { recordAuditLog } from "@/lib/audit";

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

export async function POST(request: NextRequest) {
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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Request harus berupa multipart/form-data." },
      { status: 400 }
    );
  }

  const file = formData.get("logo");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "File logo wajib diunggah." },
      { status: 400 }
    );
  }

  const ext = ALLOWED_MIME[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Format logo harus PNG, JPG, WEBP, atau SVG." },
      { status: 400 }
    );
  }

  if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
    return NextResponse.json(
      { error: "Ukuran file logo maksimal 2 MB." },
      { status: 400 }
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const existing = await prisma.systemSetting.findUnique({
      where: { id: "default" },
    });

    const objectKey = `logos/brand-logo-${Date.now()}.${ext}`;
    const uploaded = await uploadStorageObject(objectKey, buffer, file.type);

    const updated = await prisma.systemSetting.upsert({
      where: { id: "default" },
      update: { logoPath: uploaded.storedPath },
      create: {
        id: "default",
        logoPath: uploaded.storedPath,
      },
    });

    if (existing?.logoPath && existing.logoPath !== uploaded.storedPath) {
      await deleteStorageObject(existing.logoPath);
    }

    await recordAuditLog({
      userId: actor.id,
      action: "UPLOAD_SYSTEM_LOGO",
      entityType: "SystemSetting",
      entityId: "default",
      oldValues: { logoPath: existing?.logoPath ?? null },
      newValues: { logoPath: uploaded.storedPath, driver: uploaded.driver },
    });

    return NextResponse.json({
      driver: uploaded.driver,
      logoUrl: `/api/public/logo?v=${updated.updatedAt.getTime()}`,
    });
  } catch (error) {
    console.error("[POST /api/admin/settings/logo] Error:", error);
    return NextResponse.json(
      { error: "Gagal mengunggah logo." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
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

  try {
    const existing = await prisma.systemSetting.findUnique({
      where: { id: "default" },
    });

    if (existing?.logoPath) {
      await deleteStorageObject(existing.logoPath);
    }

    await prisma.systemSetting.upsert({
      where: { id: "default" },
      update: { logoPath: null },
      create: { id: "default", logoPath: null },
    });

    await recordAuditLog({
      userId: actor.id,
      action: "RESET_SYSTEM_LOGO",
      entityType: "SystemSetting",
      entityId: "default",
      oldValues: { logoPath: existing?.logoPath ?? null },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[DELETE /api/admin/settings/logo] Error:", error);
    return NextResponse.json(
      { error: "Gagal mereset logo." },
      { status: 500 }
    );
  }
}
