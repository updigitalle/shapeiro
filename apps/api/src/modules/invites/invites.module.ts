import { Module } from '@nestjs/common';
import { PasswordService } from '../auth/password.service';
import { InvitesController } from './invites.controller';
import { InvitesService } from './invites.service';

@Module({ controllers: [InvitesController], providers: [InvitesService, PasswordService], exports: [InvitesService] })
export class InvitesModule {}
