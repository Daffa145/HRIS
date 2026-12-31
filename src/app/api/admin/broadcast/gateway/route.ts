import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { AuthorizationError, assertPermission } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import {
  getDbWaGatewayRaw,
  getWaGatewayConfig,
  saveWaGatewayConfig,
} from "@/lib/wa-settings";

const gatewaySchema = z.object({
  clear: z.boolean().optional(),
  url: z
    .string()
    .trim()
    .url("URL Gateway harus valid (contoh: https://api.fonnte.com/send).")
    .optional(),
  token: z.string().trim().max(500).optional(),
});

function toPublicGatewayView(cfg: Awaited<ReturnType<typeof getWaGatewayConfig>>) {
  return {
    configured: cfg.source !== "none",
    source: cfg.source,
    url: cfg.url,
    hasToken: cfg.hasToken,
    tokenPreview: cfg.tokenPreview,
  };
}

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

  const cfg = await getWaGatewayConfig();
  return NextResponse.json({ gateway: toPublicGatewayView(cfg) });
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

  const parsed = gatewaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  if (parsed.data.clear) {
    await saveWaGatewayConfig(null, null);
    await recordAuditLog({
      userId: actor.id,
      action: "CLEAR_WA_GATEWAY",
      entityType: "SystemSetting",
      entityId: "default",
    });
    const cfg = await getWaGatewayConfig();
    return NextResponse.json({ ok: true, gateway: toPublicGatewayView(cfg) });
  }

  const cleanUrl = parsed.data.url?.trim();
  if (!cleanUrl) {
    return NextResponse.json(
      { error: "URL WA Gateway wajib diisi." },
      { status: 400 }
    );
  }

  const existingDb = await getDbWaGatewayRaw();
  const nextToken = parsed.data.token?.trim() || existingDb.token || "";
  if (!nextToken) {
    return NextResponse.json(
      { error: "Token WA Gateway wajib diisi." },
      { status: 400 }
    );
  }

  await saveWaGatewayConfig(cleanUrl, nextToken);

  await recordAuditLog({
    userId: actor.id,
    action: "UPDATE_WA_GATEWAY",
    entityType: "SystemSetting",
    entityId: "default",
    newValues: {
      waGatewayUrl: cleanUrl,
      tokenUpdated: Boolean(parsed.data.token?.trim()),
    },
  });

  const cfg = await getWaGatewayConfig();
  return NextResponse.json({ ok: true, gateway: toPublicGatewayView(cfg) });
}
