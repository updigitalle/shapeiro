import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@shapeiro/contracts';
import { CurrentTenant } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import type { TenantContext } from '../../common/types/request-context';
import { ModulesService } from './modules.service';

/** Só leitura: quem escolhe os módulos é o vendedor, no painel admin. */
@ApiTags('modules')
@ApiBearerAuth()
@Controller('modules')
export class ModulesController {
  constructor(private readonly service: ModulesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ORGANIZATION_READ)
  @ApiOperation({ summary: 'Lista módulos configurados na organização autenticada' })
  @ApiOkResponse({ description: 'OrganizationModulesResponse' })
  get(@CurrentTenant() tenant: TenantContext) {
    return this.service.list(tenant.organizationId);
  }
}
