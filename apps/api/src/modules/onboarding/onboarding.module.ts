import { Module } from '@nestjs/common';
import { OnboardingService } from './onboarding.service';

/** Criação de academias; quem chama é o painel do vendedor. */
@Module({ providers: [OnboardingService], exports: [OnboardingService] })
export class OnboardingModule {}
