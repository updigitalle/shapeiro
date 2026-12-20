import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import type { RequestWithContext } from '../../common/types/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { TokenService } from '../auth/token.service';

/** Só o vendedor, com sessão ainda aberta. As rotas são @Public para os guards das academias não valerem. */
@Injectable()
export class PlatformGuard implements CanActivate {
  constructor(private readonly tokens: TokenService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const header = context.switchToHttp().getRequest<RequestWithContext>().headers.authorization ?? '';
    const denied = new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Entre no painel do vendedor.');
    if (!header.startsWith('Bearer ')) throw denied;
    const payload = await this.tokens.verifyPlatformToken(header.slice(7)).catch(() => { throw denied; });
    const open = await this.prisma.platformSession.count({
      where: { adminId: payload.sub, familyId: payload.sid, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!open) throw denied;
    return true;
  }
}
