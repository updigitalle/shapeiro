import { HttpStatus, Injectable } from '@nestjs/common';
import type { PlatformPlan, UpdatePlatformPlanInput } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../prisma/prisma.service';

/** Os planos do vendedor. Mudar nome ou preço vale para os próximos contratos: os já feitos guardam uma cópia do preço. */
@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<{ items: PlatformPlan[] }> {
    const rows = await this.prisma.platformPlan.findMany({ orderBy: { position: 'asc' },
      include: { _count: { select: { subscriptions: { where: { organization: { deletedAt: null } } } } } } });
    return { items: rows.map((p) => ({ id: p.id, name: p.name, maxMembers: p.maxMembers, priceCents: p.priceCents, academies: p._count.subscriptions })) };
  }

  async find(id: string) {
    const plan = await this.prisma.platformPlan.findUnique({ where: { id } });
    if (!plan) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Plano não encontrado.');
    return plan;
  }

  async update(id: string, input: UpdatePlatformPlanInput): Promise<{ items: PlatformPlan[] }> {
    const plan = await this.find(id);
    if (plan.priceCents === null && input.priceCents !== undefined) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'O preço deste plano é digitado em cada contrato.');
    }
    await this.prisma.platformPlan.update({ where: { id }, data: input });
    return this.list();
  }
}
