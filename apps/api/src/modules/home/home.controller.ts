import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { BillingNotice, HomeSummary, SetupStatus } from '@shapeiro/contracts';
import { CurrentTenant, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AllowAuthenticated } from '../../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser, TenantContext } from '../../common/types/request-context';
import { BillingService } from '../platform/billing.service';
import { HomeService } from './home.service';

@ApiTags('home')
@ApiBearerAuth()
@Controller('home')
export class HomeController {
  constructor(private readonly home: HomeService, private readonly billing: BillingService) {}

  /** Primeiros passos: só o dono. */
  @Get('setup')
  @AllowAuthenticated()
  setup(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AuthenticatedUser): Promise<SetupStatus> {
    if (user.roleCode !== 'OWNER') throw new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Só o dono vê os primeiros passos.');
    return this.home.setup(tenant.organizationId);
  }

  /** Atraso da assinatura do sistema: só o dono vê. */
  @Get('billing-notice')
  @AllowAuthenticated()
  billingNotice(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AuthenticatedUser): Promise<BillingNotice> {
    return user.roleCode === 'OWNER' ? this.billing.notice(tenant.organizationId) : Promise.resolve({ overdue: null });
  }

  /** Qualquer pessoa da equipe abre; cada bloco depende da permissão de quem pede. */
  @Get()
  @AllowAuthenticated()
  @ApiOperation({ summary: 'Início da equipe: entradas, recepção, acompanhamento dos alunos e números do mês' })
  summary(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AuthenticatedUser): Promise<HomeSummary> {
    return this.home.summary(tenant.organizationId, user);
  }
}
