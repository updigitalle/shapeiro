import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateAcademySchema, ResetLinkSchema, type CreateAcademyInput, type ResetLinkInput } from '@shapeiro/contracts';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BillingService } from './billing.service';
import { PlatformGuard } from './platform.guard';
import { PlatformService } from './platform.service';

@ApiTags('platform')
@ApiBearerAuth()
@Public()
@UseGuards(PlatformGuard)
@Controller('platform')
export class PlatformController {
  constructor(private readonly service: PlatformService, private readonly billing: BillingService) {}

  @Get('academies')
  list() { return this.service.list(); }

  @Post('academies')
  create(@Body(new ZodValidationPipe(CreateAcademySchema)) body: CreateAcademyInput) { return this.service.create(body); }

  @Get('academies/:id')
  detail(@Param('id') id: string) { return this.service.detail(id); }

  @Post('invoices/:id/pay')
  @HttpCode(HttpStatus.NO_CONTENT)
  pay(@Param('id') id: string) { return this.billing.pay(id); }

  @Post('academies/:id/invite')
  invite(@Param('id') id: string) { return this.service.inviteOwner(id); }

  @Post('academies/:id/block')
  @HttpCode(HttpStatus.NO_CONTENT)
  block(@Param('id') id: string) { return this.service.setBlocked(id, true); }

  @Post('academies/:id/unblock')
  @HttpCode(HttpStatus.NO_CONTENT)
  unblock(@Param('id') id: string) { return this.service.setBlocked(id, false); }

  @Post('accounts/reset-link')
  resetLink(@Body(new ZodValidationPipe(ResetLinkSchema)) body: ResetLinkInput) { return this.service.resetLink(body.email); }
}
