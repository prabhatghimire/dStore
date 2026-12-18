import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { serializeCategory, serializeProduct, toInt } from '../common/serialize';
import { slugify } from '../common/serialize';
import { CreateCategoryDto, CreateProductDto, StockAdjustDto, UpdateCategoryDto, UpdateProductDto } from './catalog.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- categories

  async listCategories(query: { includeInactive?: string }, isAdmin: boolean) {
    const includeInactive = isAdmin && query.includeInactive === 'true';
    const categories = await this.prisma.category.findMany({
      where: includeInactive ? {} : { isActive: true },
      include: { _count: { select: { products: { where: { isActive: true } } } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return { items: categories.map(serializeCategory), total: categories.length };
  }

  async createCategory(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    const slug = await this.uniqueSlug(name, null);
    const category = await this.prisma.category.create({
      data: {
        name,
        slug,
        imageUrl: dto.imageUrl?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return serializeCategory(category);
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) {
      data.name = dto.name.trim();
      data.slug = await this.uniqueSlug(dto.name.trim(), id);
    }
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl.trim() || null;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const category = await this.prisma.category.update({ where: { id }, data });
    return serializeCategory(category);
  }

  async deactivateCategory(id: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');
    const activeProducts = await this.prisma.product.count({ where: { categoryId: id, isActive: true } });
    if (activeProducts > 0) {
      throw new BadRequestException(
        `This category still has ${activeProducts} active product${activeProducts === 1 ? '' : 's'}. Move or deactivate them first.`,
      );
    }
    const category = await this.prisma.category.update({ where: { id }, data: { isActive: false } });
    return serializeCategory(category);
  }

  private async uniqueSlug(name: string, excludeId: string | null): Promise<string> {
    const base = slugify(name) || 'category';
    let candidate = base;
    let n = 2;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const clash = await this.prisma.category.findUnique({ where: { slug: candidate } });
      if (!clash || clash.id === excludeId) return candidate;
      candidate = `${base}-${n++}`;
    }
  }

  // ------------------------------------------------------------------ products

  async listProducts(
    query: {
      search?: string;
      categoryId?: string;
      featured?: string;
      includeInactive?: string;
      take?: string;
      skip?: string;
    },
    isAdmin: boolean,
  ) {
    const take = toInt(query.take, 20, 100) || 20;
    const skip = toInt(query.skip, 0, 1_000_000);
    const includeInactive = isAdmin && query.includeInactive === 'true';

    const where: any = {};
    if (!includeInactive) where.isActive = true;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.featured === 'true') where.isFeatured = true;
    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { brand: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        include: { category: true },
        orderBy: [{ isFeatured: 'desc' }, { name: 'asc' }],
        take,
        skip,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items: items.map(serializeProduct), total };
  }

  async getProduct(id: string, isAdmin: boolean) {
    const product = await this.prisma.product.findUnique({ where: { id }, include: { category: true } });
    if (!product || (!product.isActive && !isAdmin)) throw new NotFoundException('Product not found');
    return serializeProduct(product);
  }

  async createProduct(dto: CreateProductDto, actorId?: string) {
    const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
    if (!category || !category.isActive) throw new BadRequestException('Choose an active category');

    const sku = dto.sku.trim().toUpperCase();
    const clash = await this.prisma.product.findUnique({ where: { sku } });
    if (clash) throw new ConflictException(`SKU ${sku} is already used by "${clash.name}"`);

    const openingStock = dto.stockQty ?? 0;
    const product = await this.prisma.product.create({
      data: {
        sku,
        name: dto.name.trim(),
        categoryId: dto.categoryId,
        brand: dto.brand?.trim() || null,
        description: dto.description?.trim() || null,
        imageUrl: dto.imageUrl?.trim() || null,
        unit: dto.unit.trim(),
        price: dto.price,
        mrp: dto.mrp ?? null,
        moq: dto.moq ?? 1,
        stockQty: openingStock,
        lowStockThreshold: dto.lowStockThreshold ?? 10,
        isFeatured: dto.isFeatured ?? false,
        movements:
          openingStock !== 0
            ? {
                create: {
                  type: 'PURCHASE_IN',
                  qtyChange: openingStock,
                  note: 'Opening stock',
                  createdById: actorId ?? null,
                },
              }
            : undefined,
      },
      include: { category: true },
    });
    return serializeProduct(product);
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    const data: Record<string, unknown> = {};
    if (dto.sku !== undefined) {
      const sku = dto.sku.trim().toUpperCase();
      const clash = await this.prisma.product.findFirst({ where: { sku, NOT: { id } } });
      if (clash) throw new ConflictException(`SKU ${sku} is already used by "${clash.name}"`);
      data.sku = sku;
    }
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.categoryId !== undefined) {
      const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!category) throw new BadRequestException('Category not found');
      data.categoryId = dto.categoryId;
    }
    if (dto.brand !== undefined) data.brand = dto.brand.trim() || null;
    if (dto.description !== undefined) data.description = dto.description.trim() || null;
    if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl.trim() || null;
    if (dto.unit !== undefined) data.unit = dto.unit.trim();
    if (dto.price !== undefined) data.price = dto.price;
    if (dto.mrp !== undefined) data.mrp = dto.mrp;
    if (dto.moq !== undefined) data.moq = dto.moq;
    if (dto.lowStockThreshold !== undefined) data.lowStockThreshold = dto.lowStockThreshold;
    if (dto.isFeatured !== undefined) data.isFeatured = dto.isFeatured;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const product = await this.prisma.product.update({ where: { id }, data, include: { category: true } });
    return serializeProduct(product);
  }

  async deactivateProduct(id: string) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');
    const product = await this.prisma.product.update({
      where: { id },
      data: { isActive: false, isFeatured: false },
      include: { category: true },
    });
    return serializeProduct(product);
  }

  async adjustStock(id: string, dto: StockAdjustDto, actorId?: string) {
    if (dto.qtyChange === 0) throw new BadRequestException('Enter a non-zero quantity to add or remove');

    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ stockQty: number; isActive: boolean; name: string }[]>`
        SELECT "stockQty", "isActive", "name" FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
      const current = rows[0];
      if (!current) throw new NotFoundException('Product not found');

      const newQty = current.stockQty + dto.qtyChange;
      if (newQty < 0) {
        throw new BadRequestException(
          `Cannot remove ${Math.abs(dto.qtyChange)} — only ${current.stockQty} in stock for ${current.name}.`,
        );
      }

      const product = await tx.product.update({
        where: { id },
        data: { stockQty: newQty },
        include: { category: true },
      });
      const movement = await tx.stockMovement.create({
        data: {
          productId: id,
          type: 'ADJUSTMENT',
          qtyChange: dto.qtyChange,
          note: dto.note?.trim() || (dto.qtyChange > 0 ? 'Stock added' : 'Stock removed'),
          createdById: actorId ?? null,
        },
      });
      return {
        product: serializeProduct(product),
        movement: {
          id: movement.id,
          type: movement.type,
          qtyChange: movement.qtyChange,
          note: movement.note,
          createdAt: movement.createdAt,
        },
      };
    });
  }

  async listMovements(productId: string, takeRaw?: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');
    const take = toInt(takeRaw, 30, 100) || 30;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({ where: { productId }, orderBy: { createdAt: 'desc' }, take }),
      this.prisma.stockMovement.count({ where: { productId } }),
    ]);
    return {
      items: items.map((m) => ({
        id: m.id,
        type: m.type,
        qtyChange: m.qtyChange,
        note: m.note,
        refType: m.refType,
        refId: m.refId,
        createdAt: m.createdAt,
      })),
      total,
    };
  }
}
