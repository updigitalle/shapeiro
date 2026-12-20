import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PasswordService } from '../auth/password.service';
import { InvitesModule } from '../invites/invites.module';
import { OnboardingModule } from '../onboarding/onboarding.module';
import { BillingModule } from './billing.module';
import { PlatformAuthController } from './platform-auth.controller';
import { PlatformAuthService } from './platform-auth.service';
import { PlatformController } from './platform.controller';
import { PlatformGuard } from './platform.guard';
import { PlatformService } from './platform.service';

@Module({
  imports: [BillingModule, AuthModule, InvitesModule, OnboardingModule],
  controllers: [PlatformAuthController, PlatformController],
  providers: [PlatformService, PlatformAuthService, PlatformGuard, PasswordService],
})
export class PlatformModule {}
