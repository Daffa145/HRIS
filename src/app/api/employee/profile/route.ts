import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getUserBankInfo, updateUserBankInfo } from "@/lib/user-bank";

const profileSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^\d*$/, "No. WhatsApp hanya boleh berisi angka.")
    .optional()
    .nullable(),
  bankName: z.string().trim().max(60).optional().nullable(),
  bankAccountNumber: z
    .string()
    .trim()
    .max(40)
    .regex(/^\d*$/, "No. Rekening hanya boleh berisi angka.")
    .optional()
    .nullable(),
  currentPassword: z.string().min(6).max(128).optional(),
  newPassword: z
    .string()
    .min(6, "Password baru minimal 6 karakter.")
    .max(128)
    .optional(),
});

export async function PATCH(request: NextRequest) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, phone: true, passwordHash: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
    }

    let nextPasswordHash: string | undefined;
    if (parsed.data.newPassword) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          { error: "Masukkan password saat ini untuk mengganti password." },
          { status: 400 }
        );
      }
      const valid = await verifyPassword(
        parsed.data.currentPassword,
        user.passwordHash
      );
      if (!valid) {
        return NextResponse.json(
          { error: "Password saat ini tidak cocok." },
          { status: 400 }
        );
      }
      nextPasswordHash = await hashPassword(parsed.data.newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: actor.id },
      data: {
        ...(parsed.data.phone !== undefined
          ? { phone: parsed.data.phone || null }
          : {}),
        ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
      },
      select: { id: true, phone: true },
    });

    await updateUserBankInfo(
      actor.id,
      parsed.data.bankName,
      parsed.data.bankAccountNumber
    );
    const bankInfo = await getUserBankInfo(actor.id);

    await recordAuditLog({
      userId: actor.id,
      action: nextPasswordHash ? "CHANGE_OWN_PASSWORD" : "UPDATE_OWN_PROFILE",
      entityType: "User",
      entityId: actor.id,
    });

    return NextResponse.json({
      profile: {
        ...updated,
        bankName: bankInfo.bankName,
        bankAccountNumber: bankInfo.bankAccountNumber,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui profil." },
      { status: 500 }
    );
  }
}
