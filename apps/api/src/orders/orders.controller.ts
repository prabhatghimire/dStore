import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { requireRetailerId } from '../common/serialize';
import { OrdersService } from './orders.service';
import { CreateOrderDto, RecordCodPaymentDto, UpdateOrderStatusDto } from './orders.dto';

@ApiTags('orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  // ---------- retailer

  @Roles(Role.RETAILER)
  @Post('orders')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.orders.create(requireRetailerId(user.retailerId), user.sub, dto);
  }

  @Roles(Role.RETAILER)
  @Get('me/orders')
  listMine(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    return this.orders.listForRetailer(requireRetailerId(user.retailerId), { status, search, take, skip });
  }

  @Roles(Role.RETAILER)
  @Get('me/orders/:id')
  getMine(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.orders.getForRetailer(requireRetailerId(user.retailerId), id);
  }

  // ---------- admin

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get('admin/orders')
  listAdmin(
    @Query('status') status?: string,
    @Query('retailerId') retailerId?: string,
    @Query('search') search?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    return this.orders.listAdmin({ status, retailerId, search, take, skip });
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get('admin/orders/:id')
  getAdmin(@Param('id') id: string) {
    return this.orders.getAdmin(id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch('admin/orders/:id/status')
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.orders.changeStatus(id, dto, user);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('admin/orders/:id/record-delivery-payment')
  recordCodPayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RecordCodPaymentDto,
  ) {
    return this.orders.recordCodPayment(id, dto, user);
  }
}
