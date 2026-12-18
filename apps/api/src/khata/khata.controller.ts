import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { requireRetailerId } from '../common/serialize';
import { KhataService } from './khata.service';

@ApiTags('khata')
@ApiBearerAuth()
@Controller('me/khata')
export class KhataController {
  constructor(private readonly khata: KhataService) {}

  @Roles(Role.RETAILER)
  @Get()
  statement(
    @CurrentUser() user: AuthUser,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    return this.khata.getStatement(requireRetailerId(user.retailerId), take, skip);
  }
}
