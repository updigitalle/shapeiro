import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { InviteInfo, InviteLink } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';

const INVITE_TTL_MS = 72 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const invalidInvite = () => new ApiException(HttpStatus.GONE, 'INVITE_INVALID',
  'Este link não vale mais. Peça um novo a quem convidou você.');

@Injectable()
export class InvitesService {
  constructor(private readonly prisma: PrismaService, private readonly passwords: PasswordService,
    private readonly audit: AuditService) {}

  /** Gera um link novo; os anteriores da mesma pessoa nesta academia deixam de valer. */
  async create(accountId: string, organizationId: string, resetsPassword = false): Promise<InviteLink> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
    await this.prisma.$transaction([
      this.prisma.accountInvite.deleteMany({ where: { accountId, organizationId, usedAt: null } }),
      this.prisma.accountInvite.create({ data: { tokenHash: hashToken(token), accountId, organizationId, expiresAt, resetsPassword } }),
    ]);
    return { path: `/convite/${token}`, expiresAt: expiresAt.toISOString() };
  }

  private async find(token: string) {
    const invite = await this.prisma.accountInvite.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { account: true, organization: { select: { name: true, deletedAt: true } } },
    });
    if (!invite || invite.usedAt || invite.expiresAt <= new Date() || invite.organization.deletedAt) throw invalidInvite();
    const user = await this.prisma.user.findFirst({
      where: { accountId: invite.accountId, organizationId: invite.organizationId, deletedAt: null,
        ...(invite.resetsPassword ? {} : { status: 'INVITED' as const }) },
      select: { id: true, status: true, fullName: true, phone: true },
    });
    if (!user) throw invalidInvite();
    return { invite, userId: user.id, invited: user.status === 'INVITED', fullName: user.fullName, phone: user.phone };
  }

  async info(token: string): Promise<InviteInfo> {
    const { invite, fullName, phone } = await this.find(token);
    return { organizationName: invite.organization.name, email: invite.account.email, fullName, phone,
      needsNewPassword: invite.resetsPassword || invite.account.passwordHash === null };
  }

  async accept(token: string, password: string): Promise<void> {
    const { invite, userId, invited } = await this.find(token);
    const current = invite.resetsPassword ? null : invite.account.passwordHash;
    if (current && !(await this.passwords.verify(password, current))) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Senha incorreta.');
    }
    if (!current && !invite.resetsPassword) {
      // Quem foi convidado antes por outra academia cria a senha por aquele convite; um dono não define a senha de outro.
      const earlier = await this.prisma.accountInvite.count({ where: { accountId: invite.accountId, usedAt: null, resetsPassword: false,
        expiresAt: { gt: new Date() }, organizationId: { not: invite.organizationId }, createdAt: { lt: invite.createdAt } } });
      if (earlier) {
        throw new ApiException(HttpStatus.CONFLICT, 'CONFLICT',
          'Esta pessoa já tem um convite de outra academia. Ela precisa aceitar aquele primeiro e depois este, com a mesma senha.');
      }
    }
    const passwordHash = current ? null : await this.passwords.hash(password);
    await this.prisma.$transaction(async (tx) => {
      const used = await tx.accountInvite.updateMany({
        where: { id: invite.id, usedAt: null }, data: { usedAt: new Date() },
      });
      if (used.count !== 1) throw invalidInvite();
      if (passwordHash && invite.resetsPassword) {
        const now = new Date();
        await tx.account.update({ where: { id: invite.accountId }, data: { passwordHash, passwordChangedAt: now } });
        // A senha é da conta: caem as sessões em todas as academias.
        await tx.refreshToken.updateMany({ where: { user: { accountId: invite.accountId }, revokedAt: null }, data: { revokedAt: now } });
      } else if (passwordHash) {
        const set = await tx.account.updateMany({ where: { id: invite.accountId, passwordHash: null }, data: { passwordHash } });
        // Outro convite definiu a senha neste meio-tempo: recomeça pedindo a senha atual.
        if (set.count !== 1) throw invalidInvite();
      }
      if (invited) {
        await tx.user.update({ where: { organizationId_id: { organizationId: invite.organizationId, id: userId } }, data: { status: 'ACTIVE' } });
      }
    });
    await this.audit.record({ organizationId: invite.organizationId, actorUserId: userId,
      action: 'user.invite_accepted', resourceType: 'user', resourceId: userId });
  }
}
