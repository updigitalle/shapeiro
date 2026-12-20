import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { BillingService } from './billing.service';

describe('cobrança ao subir o servidor', () => {
  afterEach(() => vi.useRealTimers());

  it('roda logo depois de subir, sem esperar a primeira hora', async () => {
    vi.useFakeTimers();
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new BillingService({ platformSubscription: { findMany } } as unknown as PrismaService, {} as AuditService);
    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(findMany).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
  });
});
