import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CreateAcademySchema, ResetLinkSchema, UpdateAcademyModulesSchema, UpdateAcademySchema, UpdatePlatformPlanSchema,
  type CreateAcademyInput, type ResetLinkInput, type UpdateAcademyInput, type UpdateAcademyModulesInput, type UpdatePlatformPlanInput,
} from '@shapeiro/contracts';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BillingService } from './billing.service';
import { PlatformGuard } from './platform.guard';
import { PlatformOverviewService } from './platform-overview.service';
import { PlansService } from './plans.service';
import { PlatformService } from './platform.service';

@ApiTags('platform')
@ApiBearerAuth()
@Public()
@UseGuards(PlatformGuard)
@Controller('platform')
export class PlatformController {
  constructor(private readonly service: PlatformService, private readonly billing: BillingService,
    private readonly overviewService: PlatformOverviewService, private readonly plansService: PlansService) {}

  @Get('overview')
  overview() { return this.overviewService.get(); }

  @Get('plans')
  plans() { return this.plansService.list(); }

  @Patch('plans/:id')
  updatePlan(@Param('id') id: string, @Body(new ZodValidationPipe(UpdatePlatformPlanSchema)) body: UpdatePlatformPlanInput) { return this.plansService.update(id, body); }

  @Get('academies')
  list() { return this.service.list(); }

  @Post('academies')
  create(@Body(new ZodValidationPipe(CreateAcademySchema)) body: CreateAcademyInput) { return this.service.create(body); }

  @Get('academies/:id')
  detail(@Param('id') id: string) { return this.service.detail(id); }

  @Patch('academies/:id')
  update(@Param('id') id: string, @Body(new ZodValidationPipe(UpdateAcademySchema)) body: UpdateAcademyInput) { return this.service.update(id, body); }

  @Put('academies/:id/modules')
  modules(@Param('id') id: string, @Body(new ZodValidationPipe(UpdateAcademyModulesSchema)) body: UpdateAcademyModulesInput) {
    return this.service.setModules(id, body.modules);
  }

  @Get('invoices')
  invoices() { return this.service.invoices(); }

  @Post('invoices/:id/pay')
  @HttpCode(HttpStatus.NO_CONTENT)
  pay(@Param('id') id: string) { return this.billing.pay(id); }

  @Post('invoices/:id/unpay')
  @HttpCode(HttpStatus.NO_CONTENT)
  unpay(@Param('id') id: string) { return this.billing.unpay(id); }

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
