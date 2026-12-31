import { randomUUID } from "crypto";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ALL_ROLES, DEFAULT_ROLE_PERMISSIONS, ROLE_MASTER } from "@/lib/rbac";
import { sanitizePermissions } from "@/lib/rbac-store";
import type { RoleMasterRow } from "@/components/admin/types";

function getDbSchema(): string {
  const url = process.env.DATABASE_URL ?? "";
  const match = /[?&]schema=([A-Za-z0-9_]+)/.exec(url);
  return match?.[1] ?? "public";
}

export function hasRoleMasterDelegate(): boolean {
  const delegate = (prisma as unknown as {
    roleMaster?: { findMany?: unknown };
  }).roleMaster;
  return Boolean(delegate && typeof delegate.findMany === "function");
}

function mapRow(r: {
  id: string;
  code: string;
  name: string;
  description: string | null;
  badgeClass: string;
  baseRole: string;
  permissions: string[];
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
}): RoleMasterRow {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    badgeClass: r.badgeClass,
    baseRole: r.baseRole as Role,
    permissions: sanitizePermissions(r.permissions),
    isSystem: r.isSystem,
    isActive: r.isActive,
    userCount: Number(r.userCount ?? 0),
  };
}

export async function listRoleMasters(): Promise<RoleMasterRow[]> {
  if (hasRoleMasterDelegate()) {
    const rows = await prisma.roleMaster.findMany({
      orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
      include: { _count: { select: { users: true } } },
    });
    return rows.map((r) =>
      mapRow({
        ...r,
        userCount: r._count.users,
      })
    );
  }

  const schema = getDbSchema();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      badgeClass: string;
      baseRole: string;
      permissions: string[];
      isSystem: boolean;
      isActive: boolean;
      userCount: number | bigint;
    }>
  >(
    `SELECT rm."id", rm."code", rm."name", rm."description", rm."badgeClass",
            rm."baseRole"::text AS "baseRole", rm."permissions", rm."isSystem", rm."isActive",
            COUNT(u."id")::int AS "userCount"
     FROM "${schema}"."RoleMaster" rm
     LEFT JOIN "${schema}"."User" u ON u."roleMasterId" = rm."id"
     GROUP BY rm."id"
     ORDER BY rm."isSystem" DESC, rm."createdAt" ASC`
  );

  return rows.map((r) => mapRow({ ...r, userCount: Number(r.userCount ?? 0) }));
}

export async function ensureDefaultRoleMasters(): Promise<RoleMasterRow[]> {
  const existingRows = await listRoleMasters();
  const existingSystemBaseRoles = new Set(
    existingRows.filter((r) => r.isSystem).map((r) => r.baseRole)
  );
  const existingCodes = new Set(existingRows.map((r) => r.code));
  let added = false;

  for (const role of ALL_ROLES) {
    if (existingSystemBaseRoles.has(role) || existingCodes.has(role)) continue;
    added = true;
    const meta = ROLE_MASTER[role];
    const defaultPerms = [...DEFAULT_ROLE_PERMISSIONS[role]];

    if (hasRoleMasterDelegate()) {
      await prisma.roleMaster.upsert({
        where: { code: role },
        update: {},
        create: {
          code: role,
          name: meta.label,
          description: meta.description,
          badgeClass: meta.badge,
          baseRole: role as Role,
          permissions: defaultPerms,
          isSystem: true,
          isActive: true,
        },
      });
    } else {
      const schema = getDbSchema();
      await prisma.$executeRawUnsafe(
        `INSERT INTO "${schema}"."RoleMaster"
           ("id", "code", "name", "description", "badgeClass", "baseRole", "permissions", "isSystem", "isActive", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6::"${schema}"."Role", $7::text[], true, true, NOW(), NOW())
         ON CONFLICT ("code") DO NOTHING`,
        randomUUID(),
        role,
        meta.label,
        meta.description,
        meta.badge,
        role,
        defaultPerms
      );
    }
  }

  const schema = getDbSchema();
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "${schema}"."User" u
       SET "roleMasterId" = rm."id"
       FROM "${schema}"."RoleMaster" rm
       WHERE u."roleMasterId" IS NULL AND rm."isSystem" = true AND u."role" = rm."baseRole"`
    );
  } catch {
    // Ignore if backfill is not needed
  }

  return added ? listRoleMasters() : listRoleMasters();
}

export async function findRoleMasterById(id: string): Promise<RoleMasterRow | null> {
  if (hasRoleMasterDelegate()) {
    const r = await prisma.roleMaster.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    return r ? mapRow({ ...r, userCount: r._count.users }) : null;
  }

  const schema = getDbSchema();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      badgeClass: string;
      baseRole: string;
      permissions: string[];
      isSystem: boolean;
      isActive: boolean;
      userCount: number | bigint;
    }>
  >(
    `SELECT rm."id", rm."code", rm."name", rm."description", rm."badgeClass",
            rm."baseRole"::text AS "baseRole", rm."permissions", rm."isSystem", rm."isActive",
            COUNT(u."id")::int AS "userCount"
     FROM "${schema}"."RoleMaster" rm
     LEFT JOIN "${schema}"."User" u ON u."roleMasterId" = rm."id"
     WHERE rm."id" = $1
     GROUP BY rm."id"
     LIMIT 1`,
    id
  );
  return rows[0] ? mapRow({ ...rows[0], userCount: Number(rows[0].userCount ?? 0) }) : null;
}

export async function findRoleMasterByCode(code: string): Promise<RoleMasterRow | null> {
  if (hasRoleMasterDelegate()) {
    const r = await prisma.roleMaster.findUnique({
      where: { code },
      include: { _count: { select: { users: true } } },
    });
    return r ? mapRow({ ...r, userCount: r._count.users }) : null;
  }

  const schema = getDbSchema();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      code: string;
      name: string;
      description: string | null;
      badgeClass: string;
      baseRole: string;
      permissions: string[];
      isSystem: boolean;
      isActive: boolean;
      userCount: number | bigint;
    }>
  >(
    `SELECT rm."id", rm."code", rm."name", rm."description", rm."badgeClass",
            rm."baseRole"::text AS "baseRole", rm."permissions", rm."isSystem", rm."isActive",
            COUNT(u."id")::int AS "userCount"
     FROM "${schema}"."RoleMaster" rm
     LEFT JOIN "${schema}"."User" u ON u."roleMasterId" = rm."id"
     WHERE rm."code" = $1
     GROUP BY rm."id"
     LIMIT 1`,
    code
  );
  return rows[0] ? mapRow({ ...rows[0], userCount: Number(rows[0].userCount ?? 0) }) : null;
}

export async function createRoleMasterRecord(input: {
  code: string;
  name: string;
  description: string | null;
  badgeClass: string;
  baseRole: Role;
  permissions: string[];
  isActive: boolean;
}): Promise<RoleMasterRow> {
  if (hasRoleMasterDelegate()) {
    const created = await prisma.roleMaster.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        badgeClass: input.badgeClass,
        baseRole: input.baseRole,
        permissions: input.permissions,
        isSystem: false,
        isActive: input.isActive,
      },
      include: { _count: { select: { users: true } } },
    });
    return mapRow({ ...created, userCount: created._count.users });
  }

  const id = randomUUID();
  const schema = getDbSchema();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "${schema}"."RoleMaster"
       ("id", "code", "name", "description", "badgeClass", "baseRole", "permissions", "isSystem", "isActive", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6::"${schema}"."Role", $7::text[], false, $8, NOW(), NOW())`,
    id,
    input.code,
    input.name,
    input.description,
    input.badgeClass,
    input.baseRole,
    input.permissions,
    input.isActive
  );
  const created = await findRoleMasterById(id);
  if (!created) throw new Error("Gagal membaca RoleMaster yang baru dibuat.");
  return created;
}

export async function updateRoleMasterRecord(
  id: string,
  input: {
    code?: string;
    name?: string;
    description?: string | null;
    badgeClass?: string;
    baseRole?: Role;
    permissions?: string[];
    isActive?: boolean;
  }
): Promise<RoleMasterRow> {
  if (hasRoleMasterDelegate()) {
    const updated = await prisma.roleMaster.update({
      where: { id },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.badgeClass !== undefined ? { badgeClass: input.badgeClass } : {}),
        ...(input.baseRole !== undefined ? { baseRole: input.baseRole } : {}),
        ...(input.permissions !== undefined ? { permissions: input.permissions } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: { _count: { select: { users: true } } },
    });
    return mapRow({ ...updated, userCount: updated._count.users });
  }

  const existing = await findRoleMasterById(id);
  if (!existing) throw new Error("Role tidak ditemukan.");
  const schema = getDbSchema();
  await prisma.$executeRawUnsafe(
    `UPDATE "${schema}"."RoleMaster"
     SET "code" = $2,
         "name" = $3,
         "description" = $4,
         "badgeClass" = $5,
         "baseRole" = $6::"${schema}"."Role",
         "permissions" = $7::text[],
         "isActive" = $8,
         "updatedAt" = NOW()
     WHERE "id" = $1`,
    id,
    input.code ?? existing.code,
    input.name ?? existing.name,
    input.description !== undefined ? input.description : existing.description,
    input.badgeClass ?? existing.badgeClass,
    input.baseRole ?? existing.baseRole,
    input.permissions ?? existing.permissions,
    input.isActive ?? existing.isActive
  );
  const updated = await findRoleMasterById(id);
  if (!updated) throw new Error("Role tidak ditemukan setelah update.");
  return updated;
}

export async function deleteRoleMasterRecord(id: string): Promise<void> {
  if (hasRoleMasterDelegate()) {
    await prisma.roleMaster.delete({ where: { id } });
    return;
  }
  const schema = getDbSchema();
  await prisma.$executeRawUnsafe(
    `DELETE FROM "${schema}"."RoleMaster" WHERE "id" = $1`,
    id
  );
}

export async function setUserRoleMasterId(
  userId: string,
  roleMasterId: string | null
): Promise<void> {
  const schema = getDbSchema();
  await prisma.$executeRawUnsafe(
    `UPDATE "${schema}"."User" SET "roleMasterId" = $2 WHERE "id" = $1`,
    userId,
    roleMasterId
  );
}

export async function getUserRoleMasterMap(): Promise<
  Map<string, { roleMasterId: string | null; roleMasterName: string | null; roleMasterBadge: string | null }>
> {
  const schema = getDbSchema();
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      userId: string;
      roleMasterId: string | null;
      roleMasterName: string | null;
      roleMasterBadge: string | null;
    }>
  >(
    `SELECT u."id" AS "userId", u."roleMasterId", rm."name" AS "roleMasterName", rm."badgeClass" AS "roleMasterBadge"
     FROM "${schema}"."User" u
     LEFT JOIN "${schema}"."RoleMaster" rm ON rm."id" = u."roleMasterId"`
  );
  const map = new Map<
    string,
    { roleMasterId: string | null; roleMasterName: string | null; roleMasterBadge: string | null }
  >();
  for (const r of rows) {
    map.set(r.userId, {
      roleMasterId: r.roleMasterId,
      roleMasterName: r.roleMasterName,
      roleMasterBadge: r.roleMasterBadge,
    });
  }
  return map;
}

export async function isUserRoleActive(userId: string, baseRole: Role): Promise<boolean> {
  if (baseRole === "SUPER_ADMIN") return true;

  try {
    const schema = getDbSchema();
    const rows = await prisma.$queryRawUnsafe<Array<{ isActive: boolean }>>(
      `SELECT COALESCE(
         (SELECT rm."isActive"
          FROM "${schema}"."User" u
          JOIN "${schema}"."RoleMaster" rm ON rm."id" = u."roleMasterId"
          WHERE u."id" = $1
          LIMIT 1),
         (SELECT rm."isActive"
          FROM "${schema}"."RoleMaster" rm
          WHERE rm."isSystem" = true AND rm."baseRole" = $2::"${schema}"."Role"
          LIMIT 1),
         true
       ) AS "isActive"`,
      userId,
      baseRole
    );
    return rows[0]?.isActive ?? true;
  } catch {
    return true;
  }
}
