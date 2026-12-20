import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import type { PlatformLoginInput, PlatformSessionResponse } from '@shapeiro/contracts';
import { ApiException } from '../../common/exceptions/api.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { TokenService } from '../auth/token.service';

export type IssuedPlatformSession = PlatformSessionResponse & { refreshToken: string };

const invalid = () => new ApiException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Credenciais inválidas.');

@Injectable()
export class PlatformAuthService {
  constructor(private readonly prisma: PrismaService, private readonly passwords: PasswordService,
    private readonly tokens: TokenService) {}

  async login(input: PlatformLoginInput): Promise<IssuedPlatformSession> {
    const admin = await this.prisma.platformAdmin.findUnique({ where: { email: input.email.trim().toLowerCase() } });
    if (!admin) {
      await this.passwords.verifyDummy(input.password);
      throw invalid();
    }
    if (!(await this.passwords.verify(input.password, admin.passwordHash))) throw invalid();
    return this.issue(admin.id, admin.email, randomUUID());
  }

  async refresh(raw: string | undefined): Promise<IssuedPlatformSession> {
    const session = raw ? await this.prisma.platformSession.findUnique({
      where: { tokenHash: this.tokens.hashRefreshToken(raw) }, include: { admin: true },
    }) : null;
    if (!session || session.expiresAt <= new Date()) throw invalid();
    // Só um pedido consegue gastar o token; reuso derruba a família inteira.
    const spent = await this.prisma.platformSession.updateMany({
      where: { id: session.id, revokedAt: null }, data: { revokedAt: new Date() },
    });
    if (spent.count !== 1) {
      await this.revokeFamily(session.familyId);
      throw invalid();
    }
    return this.issue(session.adminId, session.admin.email, session.familyId);
  }

  async logout(raw: string | undefined): Promise<void> {
    if (!raw) return;
    const session = await this.prisma.platformSession.findUnique({ where: { tokenHash: this.tokens.hashRefreshToken(raw) } });
    if (session) await this.revokeFamily(session.familyId);
  }

  private revokeFamily(familyId: string) {
    return this.prisma.platformSession.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async issue(adminId: string, email: string, familyId: string): Promise<IssuedPlatformSession> {
    const refresh = this.tokens.generateRefreshToken();
    await this.prisma.platformSession.create({
      data: { adminId, familyId, tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt },
    });
    return { accessToken: await this.tokens.signPlatformToken(adminId, familyId), email, refreshToken: refresh.rawToken };
  }
}
