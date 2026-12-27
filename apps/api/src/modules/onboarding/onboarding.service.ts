import { randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { ModuleKey as PrismaModuleKey, Prisma } from '@prisma/client';
import {
  DEFAULT_OPTIONAL_MODULES,
  DEFAULT_ROLE_PERMISSIONS,
  MODULE_CATALOG,
  PERMISSION_CATALOG,
  SYSTEM_ROLE_CODES,
  SYSTEM_ROLE_LABELS,
  type ModuleKey,
  type SystemRoleCode,
} from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { findOrCreateAccount } from '../auth/accounts';

/** Mantido por compatibilidade: os nomes dos perfis vivem em @shapeiro/contracts. */
export const DEFAULT_ROLE_LABELS = SYSTEM_ROLE_LABELS;

export interface NewAcademy {
  name: string;
  ownerName: string;
  ownerEmail: string;
  /** Opcionais contratados; sem a lista, os padrões do catálogo. */
  modules?: ModuleKey[];
  contract?: Omit<Prisma.PlatformSubscriptionUncheckedCreateInput, 'organizationId'>;
}

export interface CreatedAcademyIds {
  organizationId: string;
  accountId: string;
  ownerUserId: string;
}

function slugify(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'academia';
}

@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * BUSINESS-RULES §1: cria academia + unidade principal + papéis padrão (§15) + módulos padrão
   * + dono convidado (sem senha) numa única transação.
   */
  async createAcademy(input: NewAcademy): Promise<CreatedAcademyIds> {
    const now = new Date();
    const email = input.ownerEmail.trim().toLowerCase();

    const result = await this.prisma.$transaction(async (tx) => {
      // Catálogo RBAC garantido mesmo sem `prisma:seed` (instalação nova).
      // skipDuplicates: duas criações ao mesmo tempo não brigam pelo catálogo
      await tx.permission.createMany({
        data: PERMISSION_CATALOG.map(({ key, resource, action, description }) => ({ key, resource, action, description })),
        skipDuplicates: true,
      });
      const permissionRows = await tx.permission.findMany({ select: { id: true, key: true } });
      const permissionIdByKey = new Map(permissionRows.map((row) => [row.key, row.id]));

      const timezone = 'America/Sao_Paulo';
      let slug = slugify(input.name);
      if (await tx.organization.findUnique({ where: { slug }, select: { id: true } })) {
        slug = `${slug}-${randomBytes(3).toString('hex')}`;
      }
      const organization = await tx.organization.create({
        data: { name: input.name, slug, timezone, status: 'ACTIVE' },
      });
      const organizationId = organization.id;

      // Academia única (ADR-007): a unidade é a própria academia quando não vier informada
      const unit = await tx.unit.create({
        data: {
          organizationId,
          name: input.name,
          slug: 'principal',
          timezone,
          isDefault: true,
          isActive: true,
        },
      });

      const roleIds = {} as Record<SystemRoleCode, string>;
      for (const code of SYSTEM_ROLE_CODES) {
        const role = await tx.role.create({
          data: {
            organizationId,
            code,
            name: DEFAULT_ROLE_LABELS[code].name,
            description: DEFAULT_ROLE_LABELS[code].description,
            // Perfis fixos da academia única (ADR-007)
            isSystem: true,
          },
        });
        roleIds[code] = role.id;
        const keys = DEFAULT_ROLE_PERMISSIONS[code];
        const permissionIds = keys.map((key) => {
          const permissionId = permissionIdByKey.get(key);
          if (!permissionId) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR',
              `Permissão ${key} ausente no catálogo.`);
          }
          return permissionId;
        });
        if (permissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: permissionIds.map((permissionId) => ({ organizationId, roleId: role.id, permissionId })),
          });
        }
      }

      if (input.contract) await tx.platformSubscription.create({ data: { ...input.contract, organizationId } });

      const chosen = input.modules ?? DEFAULT_OPTIONAL_MODULES;
      await tx.organizationModule.createMany({
        data: MODULE_CATALOG.map((module) => {
          const enabled = module.required || chosen.includes(module.key);
          return {
            organizationId,
            moduleKey: module.key as PrismaModuleKey,
            enabled,
            enabledAt: enabled ? now : null,
          };
        }),
      });

      const account = await findOrCreateAccount(tx, email, null);
      const owner = await tx.user.create({
        data: {
          organizationId,
          roleId: roleIds.OWNER,
          accountId: account.id,
          email,
          fullName: input.ownerName,
          status: 'INVITED',
          allUnitsAccess: true,
        },
      });
      await tx.userUnitAccess.create({
        data: { organizationId, userId: owner.id, unitId: unit.id, isDefault: true },
      });

      return { organizationId, unitId: unit.id, ownerUserId: owner.id, accountId: account.id };
    });

    await this.audit.record({
      organizationId: result.organizationId,
      unitId: result.unitId,
      actorUserId: null,
      action: 'organization.onboarded',
      resourceType: 'organization',
      resourceId: result.organizationId,
      metadata: { unitId: result.unitId, roles: [...SYSTEM_ROLE_CODES] },
    });

    return { organizationId: result.organizationId, accountId: result.accountId, ownerUserId: result.ownerUserId };
  }
}
