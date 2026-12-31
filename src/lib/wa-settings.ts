import { prisma } from "@/lib/prisma";

function getDbSchema(): string {
  const url = process.env.DATABASE_URL ?? "";
  const match = /[?&]schema=([A-Za-z0-9_]+)/.exec(url);
  return match?.[1] ?? "public";
}

export interface WaGatewayConfig {
  url: string;
  token: string;
  source: "database" | "env" | "none";
  hasToken: boolean;
  tokenPreview: string | null;
}

function maskToken(token: string): string {
  const trimmed = token.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

export async function getDbWaGatewayRaw(): Promise<{
  url: string | null;
  token: string | null;
}> {
  try {
    const schema = getDbSchema();
    const rows = await prisma.$queryRawUnsafe<
      Array<{ waGatewayUrl: string | null; waGatewayToken: string | null }>
    >(
      `SELECT "waGatewayUrl", "waGatewayToken" FROM "${schema}"."SystemSetting" WHERE "id" = 'default' LIMIT 1`
    );
    return {
      url: rows[0]?.waGatewayUrl?.trim() || null,
      token: rows[0]?.waGatewayToken?.trim() || null,
    };
  } catch {
    return { url: null, token: null };
  }
}

export async function getWaGatewayConfig(): Promise<WaGatewayConfig> {
  const db = await getDbWaGatewayRaw();
  if (db.url && db.token) {
    return {
      url: db.url,
      token: db.token,
      source: "database",
      hasToken: true,
      tokenPreview: maskToken(db.token),
    };
  }

  const envUrl = process.env.WA_GATEWAY_URL?.trim() || "";
  const envToken = process.env.WA_GATEWAY_TOKEN?.trim() || "";
  if (envUrl && envToken) {
    return {
      url: envUrl,
      token: envToken,
      source: "env",
      hasToken: true,
      tokenPreview: maskToken(envToken),
    };
  }

  return {
    url: db.url ?? envUrl ?? "",
    token: "",
    source: "none",
    hasToken: Boolean(db.token || envToken),
    tokenPreview: db.token
      ? maskToken(db.token)
      : envToken
      ? maskToken(envToken)
      : null,
  };
}

export async function saveWaGatewayConfig(
  url: string | null,
  token: string | null
): Promise<void> {
  const schema = getDbSchema();
  const cleanUrl = url?.trim() || null;
  const cleanToken = token?.trim() || null;

  await prisma.systemSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      systemName: "KaryaSync HRIS",
      appUrl: "http://localhost:3000",
    },
  });

  await prisma.$executeRawUnsafe(
    `UPDATE "${schema}"."SystemSetting" SET "waGatewayUrl" = $1, "waGatewayToken" = $2, "updatedAt" = NOW() WHERE "id" = 'default'`,
    cleanUrl,
    cleanToken
  );
}
