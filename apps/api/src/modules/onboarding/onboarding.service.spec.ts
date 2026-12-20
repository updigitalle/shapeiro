import { DEFAULT_ROLE_PERMISSIONS, MODULE_CATALOG, PERMISSION_CATALOG, SYSTEM_ROLE_CODES } from '@shapeiro/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { PasswordService } from '../auth/password.service';
import { OnboardingService } from './onboarding.service';

const input = { name: 'Academia X', ownerName: 'Dona X', ownerEmail: 'DONA@X.COM' };

function setup(taken: { id: string } | null = null) {
  let seq = 0;
  const id = (prefix: string) => `${prefix}_${++seq}`;
  const tx = {
    organization: { findUnique: vi.fn().mockResolvedValue(taken),
      create: vi.fn(async ({ data }: { data: { slug: string } }) => ({ id: 'org_1', slug: data.slug })) },
    permission: { createMany: vi.fn().mockResolvedValue({ count: 1 }),
      findMany: vi.fn().mockResolvedValue(PERMISSION_CATALOG.map((p) => ({ id: `perm_${p.key}`, key: p.key }))) },
    unit: { create: vi.fn().mockResolvedValue({ id: 'unit_1' }) },
    role: { create: vi.fn(async (_args: { data: Record<string, unknown> }) => ({ id: id('role') })) },
    rolePermission: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    organizationModule: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    account: { upsert: vi.fn().mockResolvedValue({ id: 'acc_1' }) },
    user: { create: vi.fn().mockResolvedValue({ id: 'user_1' }) },
    userUnitAccess: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new OnboardingService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  return { service, tx, audit, prisma };
}

describe('OnboardingService.createAcademy — BUSINESS-RULES §1', () => {
  it('cria academia, unidade principal ativa, papéis com a matriz §15, módulos padrão e dono convidado sem senha', async () => {
    const { service, tx, audit } = setup();
    const result = await service.createAcademy(input);

    expect(tx.unit.create).toHaveBeenCalledWith({ data: expect.objectContaining({ isDefault: true, isActive: true }) });
    expect(tx.role.create).toHaveBeenCalledTimes(SYSTEM_ROLE_CODES.length);
    for (const [index, code] of SYSTEM_ROLE_CODES.entries()) {
      expect(tx.role.create.mock.calls[index]![0]).toMatchObject({ data: { code, isSystem: true } });
    }
    const granted = tx.rolePermission.createMany.mock.calls.flatMap(([arg]) => arg.data as Array<{ roleId: string }>);
    const totalExpected = SYSTEM_ROLE_CODES.reduce((sum, code) => sum + DEFAULT_ROLE_PERMISSIONS[code].length, 0);
    expect(granted).toHaveLength(totalExpected);

    const modules = tx.organizationModule.createMany.mock.calls[0]![0].data as Array<{ moduleKey: string; enabled: boolean }>;
    expect(modules).toHaveLength(MODULE_CATALOG.length);
    expect(modules.find((m) => m.moduleKey === 'core')?.enabled).toBe(true);
    expect(modules.find((m) => m.moduleKey === 'crossfit')?.enabled).toBe(false);

    expect(tx.account.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { email: 'dona@x.com', passwordHash: null } }));
    expect(tx.user.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      email: 'dona@x.com', accountId: 'acc_1', allUnitsAccess: true, status: 'INVITED' }) });
    expect(tx.userUnitAccess.create).toHaveBeenCalledWith({ data: expect.objectContaining({ unitId: 'unit_1', isDefault: true }) });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'organization.onboarded', organizationId: 'org_1' }));
    expect(result).toEqual({ organizationId: 'org_1', accountId: 'acc_1', ownerUserId: 'user_1' });
  });

  it('nome repetido ganha um identificador diferente', async () => {
    const { service, tx } = setup({ id: 'org_outra' });
    await service.createAcademy(input);
    expect(tx.organization.create.mock.calls[0]![0].data.slug).toMatch(/^academia-x-[0-9a-f]{6}$/);
  });
});
