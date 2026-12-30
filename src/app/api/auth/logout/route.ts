import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    try {
      await recordAuditLog({
        userId: user.id,
        action: "LOGOUT",
        entityType: "User",
        entityId: user.id,
      });
    } catch {
      // Abaikan kegagalan log saat logout agar sesi tetap bersih
    }
  }

  await clearSessionCookie();
  return NextResponse.json({ success: true });
}
