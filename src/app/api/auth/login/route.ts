import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword, setSessionCookie } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";
import { verifyTotpCode } from "@/lib/totp";
import { isUserRoleActive } from "@/lib/role-master";

const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(6, "Password minimal 6 karakter.").max(128),
  totpCode: z.string().trim().optional(),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  const rl = checkRateLimit(`login:${ip}:${email}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login. Coba lagi dalam ${rl.retryAfterSeconds} detik.`,
      },
      { status: 429 }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        branchId: true,
        isActive: true,
        passwordHash: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Email atau password salah, atau akun tidak aktif." },
        { status: 401 }
      );
    }

    const roleActive = await isUserRoleActive(user.id, user.role);
    if (!roleActive) {
      await recordAuditLog({
        userId: user.id,
        action: "LOGIN_BLOCKED_INACTIVE_ROLE",
        entityType: "User",
        entityId: user.id,
        newValues: { role: user.role },
        ipAddress: ip,
        userAgent: request.headers.get("user-agent"),
      });

      return NextResponse.json(
        {
          error:
            "Role akun Anda sedang dinonaktifkan oleh administrator. Hubungi Admin HR.",
        },
        { status: 403 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      await recordAuditLog({
        userId: user.id,
        action: "LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        newValues: { email },
        ipAddress: ip,
        userAgent: request.headers.get("user-agent"),
      });

      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 }
      );
    }

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      if (!parsed.data.totpCode) {
        return NextResponse.json({ requires2fa: true }, { status: 200 });
      }
      if (!verifyTotpCode(user.twoFactorSecret, parsed.data.totpCode)) {
        return NextResponse.json(
          { error: "Kode 2FA Authenticator salah atau kedaluwarsa." },
          { status: 401 }
        );
      }
    }

    await setSessionCookie(user.id);

    await recordAuditLog({
      userId: user.id,
      action: "LOGIN_SUCCESS",
      entityType: "User",
      entityId: user.id,
      newValues: { role: user.role },
      ipAddress: ip,
      userAgent: request.headers.get("user-agent"),
    });

    const redirectTo =
      user.role === "EMPLOYEE" ? "/employee/scan" : "/admin";

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        branchId: user.branchId,
      },
      redirectTo,
    });
  } catch (error) {
    console.error("[POST /api/auth/login] Error:", error);
    return NextResponse.json(
      { error: "Gagal memproses login. Pastikan database aktif." },
      { status: 503 }
    );
  }
}
