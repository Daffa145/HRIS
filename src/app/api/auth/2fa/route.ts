import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { buildTotpUri, generateTotpSecret, verifyTotpCode } from "@/lib/totp";
import { getSystemSettings } from "@/lib/settings";
import { recordAuditLog } from "@/lib/audit";

const verifySchema = z.object({
  action: z.enum(["SETUP", "ENABLE"]),
  code: z.string().optional(),
});

export async function GET() {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { twoFactorEnabled: true },
  });

  return NextResponse.json({
    twoFactorEnabled: Boolean(user?.twoFactorEnabled),
  });
}

export async function POST(request: NextRequest) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (actor.role !== "SUPER_ADMIN" && actor.role !== "HR_ADMIN") {
    return NextResponse.json(
      { error: "2FA dikhususkan untuk role Super Admin dan HR Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Input tidak valid." }, { status: 400 });
  }

  if (parsed.data.action === "SETUP") {
    const secret = generateTotpSecret();
    await prisma.user.update({
      where: { id: actor.id },
      data: { twoFactorSecret: secret, twoFactorEnabled: false },
    });

    const settings = await getSystemSettings();
    const otpauthUri = buildTotpUri(settings.systemName, actor.email, secret);
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });

    return NextResponse.json({ secret, qrDataUrl });
  }

  // ENABLE
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { twoFactorSecret: true },
  });
  if (!user?.twoFactorSecret) {
    return NextResponse.json(
      { error: "Silakan mulai setup 2FA terlebih dahulu." },
      { status: 400 }
    );
  }

  const code = parsed.data.code ?? "";
  if (!verifyTotpCode(user.twoFactorSecret, code)) {
    return NextResponse.json(
      { error: "Kode 6-digit Authenticator tidak cocok." },
      { status: 400 }
    );
  }

  await prisma.user.update({
    where: { id: actor.id },
    data: { twoFactorEnabled: true },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ENABLE_2FA",
    entityType: "User",
    entityId: actor.id,
  });

  return NextResponse.json({ twoFactorEnabled: true });
}

export async function DELETE() {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: actor.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "DISABLE_2FA",
    entityType: "User",
    entityId: actor.id,
  });

  return NextResponse.json({ twoFactorEnabled: false });
}
