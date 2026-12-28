import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentStaff } from '../../common/decorators/current-staff.decorator.js';
import { StaffRoles } from '../staff/guards/staff-roles.guard.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import {
  CreatePackageDto,
  ListPackagesQueryDto,
  SavePackageDto,
} from './dto/package.dto.js';
import { PackagesService } from './packages.service.js';

const PropertyId = () => Param('propertyId', ParseUUIDPipe);
const PackageId = () => Param('packageId', ParseUUIDPipe);

// Packages of one property. Owner and Manager only, never Front Desk.
@Controller('properties/:propertyId/packages')
@StaffRoles('owner', 'manager')
export class PackagesController {
  constructor(private readonly packages: PackagesService) {}

  // ?status=active|draft&q=...
  @Get()
  list(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Query() query: ListPackagesQueryDto,
  ) {
    return this.packages.list(actor, propertyId, query);
  }

  @Get(':packageId')
  async get(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @PackageId() packageId: string,
  ) {
    return { package: await this.packages.get(actor, propertyId, packageId) };
  }

  @Post()
  async create(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @Body() body: CreatePackageDto,
  ) {
    return { package: await this.packages.create(actor, propertyId, body) };
  }

  @Put(':packageId')
  async save(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @PackageId() packageId: string,
    @Body() body: SavePackageDto,
  ) {
    return {
      package: await this.packages.save(actor, propertyId, packageId, body),
    };
  }

  @Delete(':packageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentStaff() actor: SignedInStaff,
    @PropertyId() propertyId: string,
    @PackageId() packageId: string,
  ) {
    await this.packages.delete(actor, propertyId, packageId);
  }
}
