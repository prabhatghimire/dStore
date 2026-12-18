import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { CatalogService } from './catalog.service';
import {
  CreateCategoryDto,
  CreateProductDto,
  StockAdjustDto,
  UpdateCategoryDto,
  UpdateProductDto,
} from './catalog.dto';

const isAdmin = (user: AuthUser) => user.role === Role.ADMIN || user.role === Role.MANAGER;

@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  listCategories(@CurrentUser() user: AuthUser, @Query('includeInactive') includeInactive?: string) {
    return this.catalog.listCategories({ includeInactive }, isAdmin(user));
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('categories')
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.catalog.createCategory(dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch('categories/:id')
  updateCategory(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.catalog.updateCategory(id, dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Delete('categories/:id')
  deactivateCategory(@Param('id') id: string) {
    return this.catalog.deactivateCategory(id);
  }

  @Get('products')
  listProducts(
    @CurrentUser() user: AuthUser,
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('featured') featured?: string,
    @Query('includeInactive') includeInactive?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    return this.catalog.listProducts(
      { search, categoryId, featured, includeInactive, take, skip },
      isAdmin(user),
    );
  }

  @Get('products/:id')
  getProduct(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.catalog.getProduct(id, isAdmin(user));
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('products')
  createProduct(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.catalog.createProduct(dto, user.sub);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Patch('products/:id')
  updateProduct(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.catalog.updateProduct(id, dto);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Delete('products/:id')
  deactivateProduct(@Param('id') id: string) {
    return this.catalog.deactivateProduct(id);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Post('products/:id/stock')
  adjustStock(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: StockAdjustDto) {
    return this.catalog.adjustStock(id, dto, user.sub);
  }

  @Roles(Role.ADMIN, Role.MANAGER)
  @Get('products/:id/movements')
  listMovements(@Param('id') id: string, @Query('take') take?: string) {
    return this.catalog.listMovements(id, take);
  }
}
