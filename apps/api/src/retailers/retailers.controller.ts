import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { requireRetailerId } from '../common/serialize';
import { RetailersService } from './retailers.service';
import {
  ApproveRetailerDto,
  CreateRetailerDto,
  SendNotificationDto,
  UpdateMyProfileDto,
  UpdateRetailerDto,
} from './retailers.dto';
import { KhataService } from '../khata/khata.service';
import { RecordPaymentDto } from '../khata/khata.dto';

@ApiTags('retailers')
@ApiBearerAuth()
@Controller('admin/retailers')
export class RetailersController {
  constructor(
    private readonly retailers: RetailersService,
    private readonly khata: KhataService,
  ) {}

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get()
  list(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    return this.retailers.list({ status, search, take, skip });
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post()
  create(@Body() dto: CreateRetailerDto) {
    return this.retailers.create(dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get(':id')
  detail(@Param('id') id: string) {
    return this.retailers.detail(id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateRetailerDto) {
    return this.retailers.update(id, dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ApproveRetailerDto) {
    return this.retailers.approve(id, dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post(':id/suspend')
  suspend(@Param('id') id: string) {
    return this.retailers.suspend(id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post(':id/payments')
  recordPayment(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RecordPaymentDto) {
    return this.khata.recordPayment(id, dto, user.sub);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post(':id/notifications')
  sendNotification(@Param('id') id: string, @Body() dto: SendNotificationDto) {
    return this.retailers.sendNotification(id, dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get(':id/ledger')
  ledger(@Param('id') id: string, @Query('take') take?: string, @Query('skip') skip?: string) {
    return this.khata.getStatement(id, take, skip);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get(':id/payments')
  payments(@Param('id') id: string, @Query('take') take?: string, @Query('skip') skip?: string) {
    return this.khata.listPayments(id, take, skip);
  }
}

@ApiTags('retailers')
@ApiBearerAuth()
@Controller('me/profile')
export class MeProfileController {
  constructor(private readonly retailers: RetailersService) {}

  @Roles(Role.RETAILER)
  @Get()
  getMine(@CurrentUser() user: AuthUser) {
    return this.retailers.myProfile(requireRetailerId(user.retailerId));
  }

  @Roles(Role.RETAILER)
  @Patch()
  updateMine(@CurrentUser() user: AuthUser, @Body() dto: UpdateMyProfileDto) {
    return this.retailers.updateMyProfile(requireRetailerId(user.retailerId), dto);
  }
}
