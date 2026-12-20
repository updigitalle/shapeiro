import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AcceptInviteSchema, type AcceptInviteInput, type InviteInfo } from '@shapeiro/contracts';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { InvitesService } from './invites.service';

@ApiTags('invites')
@Controller('invites')
export class InvitesController {
  constructor(private readonly service: InvitesService) {}

  @Public()
  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Dados do convite para a tela de primeiro acesso' })
  info(@Param('token') token: string): Promise<InviteInfo> { return this.service.info(token); }

  @Public()
  @Post(':token/accept')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Define ou confirma a senha e ativa o acesso' })
  accept(@Param('token') token: string,
    @Body(new ZodValidationPipe(AcceptInviteSchema)) body: AcceptInviteInput): Promise<void> {
    return this.service.accept(token, body.password);
  }
}
