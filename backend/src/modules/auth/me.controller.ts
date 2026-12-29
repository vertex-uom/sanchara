import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentGuest } from '../../common/decorators/current-guest.decorator.js';
import { GuestsService, type GuestProfile } from '../guests/guests.service.js';
import { UpdateProfileDto } from './dto/guest-auth.dto.js';
import { GuestOnly } from './guards/guest.guard.js';
import { SignedIn } from './guards/signed-in.guard.js';

// One endpoint for every audience; "audience" tells the client which shape it got.
@Controller('me')
export class MeController {
  constructor(private readonly guests: GuestsService) {}

  @Get()
  @SignedIn()
  me(@Req() request: Request) {
    if (request.guest) return { audience: 'guest' as const, guest: request.guest };
    if (request.admin) return { audience: 'admin' as const, admin: request.admin };
    const { company, ...staff } = request.staff!;
    return { audience: 'staff' as const, staff, company };
  }

  // Travellers edit their own details. Answers like GET /me.
  @Patch()
  @GuestOnly()
  async updateProfile(@CurrentGuest() guest: GuestProfile, @Body() body: UpdateProfileDto) {
    return { audience: 'guest' as const, guest: await this.guests.updateProfile(guest.id, body) };
  }
}
