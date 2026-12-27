import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PasswordService } from '../auth/password.service';
import { InvitesModule } from '../invites/invites.module';
import { ModulesModule } from '../modules/modules.module';
import { OnboardingModule } from '../onboarding/onboarding.module';
import { AcademiesReader } from './academies.reader';
import { BillingModule } from './billing.module';
import { PlatformAuthController } from './platform-auth.controller';
import { PlatformAuthService } from './platform-auth.service';
import { PlatformController } from './platform.controller';
import { PlatformGuard } from './platform.guard';
import { PlatformOverviewService } from './platform-overview.service';
import { PlatformService } from './platform.service';
import { PlansService } from './plans.service';

@Module({
  imports: [BillingModule, AuthModule, InvitesModule, ModulesModule, OnboardingModule],
  controllers: [PlatformAuthController, PlatformController],
  providers: [AcademiesReader, PlansService, PlatformService, PlatformOverviewService, PlatformAuthService, PlatformGuard, PasswordService],
})
export class PlatformModule {}
