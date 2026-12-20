import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PlatformLoginSchema, type PlatformLoginInput, type PlatformSessionResponse } from '@shapeiro/contracts';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { CsrfOriginGuard } from '../../common/guards/csrf-origin.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { RequestWithContext } from '../../common/types/request-context';
import { buildPlatformCookieOptions, PLATFORM_REFRESH_COOKIE_NAME } from '../auth/auth.constants';
import { TokenService } from '../auth/token.service';
import { PlatformAuthService, type IssuedPlatformSession } from './platform-auth.service';

@ApiTags('platform')
@Public()
@UseGuards(CsrfOriginGuard)
@Controller('platform/auth')
export class PlatformAuthController {
  constructor(private readonly service: PlatformAuthService, private readonly tokens: TokenService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 }, loginIp: { limit: 20, ttl: 60_000 } })
  async login(@Body(new ZodValidationPipe(PlatformLoginSchema)) body: PlatformLoginInput,
    @Res({ passthrough: true }) res: Response): Promise<PlatformSessionResponse> {
    return this.start(res, await this.service.login(body));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: RequestWithContext, @Res({ passthrough: true }) res: Response): Promise<PlatformSessionResponse> {
    return this.start(res, await this.service.refresh(req.cookies?.[PLATFORM_REFRESH_COOKIE_NAME]));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: RequestWithContext, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.service.logout(req.cookies?.[PLATFORM_REFRESH_COOKIE_NAME]);
    res.clearCookie(PLATFORM_REFRESH_COOKIE_NAME, buildPlatformCookieOptions());
  }

  private start(res: Response, { refreshToken, ...session }: IssuedPlatformSession): PlatformSessionResponse {
    res.cookie(PLATFORM_REFRESH_COOKIE_NAME, refreshToken, buildPlatformCookieOptions(this.tokens.getRefreshTtlMs()));
    return session;
  }
}
