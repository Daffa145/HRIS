import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  ALL_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  getLiveRolePermissionsMap,
  setLiveRolePermissions,
  type Permission,
} from "@/lib/rbac";

const VALID_PERMISSIONS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));
const SUPER_ADMIN_LOCKED: Permission[] = [
  "branch:view_all",
  "branch:manage",
  "employee:view_all",
  "employee:manage",
  "audit:view",
];

let lastLoadedAt = 0;
const CACHE_TTL_MS = 10_000;

function getDbSchema(): string {
  const url = process.env.DATABASE_URL ?? "";
  const match = /[?&]schema=([A-Za-z0-9_]+)/.exec(url);
  return match?.[1] ?? "public";
}

export function sanitizePermissions(list: readonly string[]): Permission[] {
  return Array.from(new Set(list.filter((p): p is Permission => VALID_PERMISSIONS.has(p))));
}

async function fetchRolePermissionRows(): Promise<Array<{ role: string; permissions: string[] }>> {
  const delegate = (prisma as unknown as {
    rolePermission?: {
      findMany: () => Promise<Array<{ role: string; permissions: string[] }>>;
    };
  }).rolePermission;

  if (delegate && typeof delegate.findMany === "function") {
    return delegate.findMany();
  }

  const schema = getDbSchema();
  return prisma.$queryRawUnsafe<Array<{ role: string; permissions: string[] }>>(
    `SELECT "role"::text AS "role", "permissions" FROM "${schema}"."RolePermission"`,
  );
}

export async function ensureRolePermissionsLoaded(force = false): Promise<Record<Role, Permission[]>> {
  const now = Date.now();
  if (!force && lastLoadedAt > 0 && now - lastLoadedAt < CACHE_TTL_MS) {
    return getLiveRolePermissionsMap();
  }

  try {
    const rows = await fetchRolePermissionRows();
    const nextMatrix: Partial<Record<Role, Permission[]>> = {};

    for (const role of ALL_ROLES) {
      const found = rows.find((r) => r.role === role);
      const base = found ? sanitizePermissions(found.permissions) : [...DEFAULT_ROLE_PERMISSIONS[role]];
      if (role === "SUPER_ADMIN") {
        for (const reqPerm of SUPER_ADMIN_LOCKED) {
          if (!base.includes(reqPerm)) base.push(reqPerm);
        }
      }
      nextMatrix[role] = base;
    }

    setLiveRolePermissions(nextMatrix);
    lastLoadedAt = now;
  } catch (err) {
    console.error("[ensureRolePermissionsLoaded]", err);
  }

  return getLiveRolePermissionsMap();
}

export async function updateRolePermissionsInDb(
  role: Role,
  permissions: readonly string[],
): Promise<Record<Role, Permission[]>> {
  const cleaned = sanitizePermissions(permissions);
  if (role === "SUPER_ADMIN") {
    for (const reqPerm of SUPER_ADMIN_LOCKED) {
      if (!cleaned.includes(reqPerm)) cleaned.push(reqPerm);
    }
  }

  const delegate = (prisma as unknown as {
    rolePermission?: {
      upsert: (args: {
        where: { role: Role };
        update: { permissions: string[] };
        create: { role: Role; permissions: string[] };
      }) => Promise<unknown>;
    };
  }).rolePermission;

  if (delegate && typeof delegate.upsert === "function") {
    await delegate.upsert({
      where: { role },
      update: { permissions: cleaned },
      create: { role, permissions: cleaned },
    });
  } else {
    const schema = getDbSchema();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "${schema}"."RolePermission" ("role", "permissions", "updatedAt")
       VALUES ($1::"${schema}"."Role", $2::text[], NOW())
       ON CONFLICT ("role") DO UPDATE SET "permissions" = EXCLUDED."permissions", "updatedAt" = NOW()`,
      role,
      cleaned,
    );
  }

  lastLoadedAt = 0;
  return ensureRolePermissionsLoaded(true);
}

export async function resetRolePermissionsInDb(): Promise<Record<Role, Permission[]>> {
  const delegate = (prisma as unknown as {
    rolePermission?: { deleteMany: () => Promise<unknown> };
  }).rolePermission;

  if (delegate && typeof delegate.deleteMany === "function") {
    await delegate.deleteMany();
  } else {
    const schema = getDbSchema();
    await prisma.$executeRawUnsafe(`DELETE FROM "${schema}"."RolePermission"`);
  }

  setLiveRolePermissions(DEFAULT_ROLE_PERMISSIONS);
  lastLoadedAt = Date.now();
  return getLiveRolePermissionsMap();
}
