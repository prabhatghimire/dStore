import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../src/prisma/prisma.service';
import { buildServices, connectCleanDb, seedAdmin, seedCatalog } from '../helpers/fixtures';

describe('CatalogService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;
  let adminId: string;
  let categoryId: string;

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
    adminId = (await seedAdmin(prisma)).user.id;
    const seeded = await seedCatalog(prisma);
    categoryId = seeded.category.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('categories', () => {
    it('creates slugs uniquely, appending a counter when the name clashes', async () => {
      const first = await svc.catalog.createCategory({ name: 'Snacks & Namkeen', sortOrder: 2 });
      expect(first).toMatchObject({ name: 'Snacks & Namkeen', slug: 'snacks-namkeen', sortOrder: 2, productCount: 0 });

      const second = await svc.catalog.createCategory({ name: 'Snacks & Namkeen' });
      expect(second.slug).toBe('snacks-namkeen-2');

      const renamed = await svc.catalog.updateCategory(second.id, { name: 'Namkeen Mix' });
      expect(renamed.slug).toBe('namkeen-mix');
      // renaming back to the first category's name re-uses the counter suffix
      const restored = await svc.catalog.updateCategory(second.id, { name: 'Snacks & Namkeen' });
      expect(restored.slug).toBe('snacks-namkeen-2');
      const same = await svc.catalog.updateCategory(restored.id, { name: 'Snacks & Namkeen', sortOrder: 5 });
      expect(same.slug).toBe('snacks-namkeen-2');
      expect(same.sortOrder).toBe(5);
    });

    it('hides inactive categories from shoppers unless admin asks for them', async () => {
      const cat = await svc.catalog.createCategory({ name: 'Seasonal', sortOrder: 9 });
      await svc.catalog.updateCategory(cat.id, { isActive: false });

      const shopper = await svc.catalog.listCategories({}, false);
      const adminDefault = await svc.catalog.listCategories({}, true);
      const adminAll = await svc.catalog.listCategories({ includeInactive: 'true' }, true);
      expect(shopper.items.map((c: any) => c.id)).not.toContain(cat.id);
      expect(adminDefault.items.map((c: any) => c.id)).not.toContain(cat.id);
      expect(adminAll.items.map((c: any) => c.id)).toContain(cat.id);
      // non-admins cannot force includeInactive
      expect((await svc.catalog.listCategories({ includeInactive: 'true' }, false)).items.map((c: any) => c.id)).not.toContain(
        cat.id,
      );
    });

    it('refuses to deactivate a category that still has active products', async () => {
      await expect(svc.catalog.deactivateCategory(categoryId)).rejects.toThrow(
        'This category still has 3 active products. Move or deactivate them first.',
      );

      const empty = await svc.catalog.createCategory({ name: 'Empty Aisle' });
      const deactivated = await svc.catalog.deactivateCategory(empty.id);
      expect(deactivated.isActive).toBe(false);

      await expect(svc.catalog.deactivateCategory('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        svc.catalog.updateCategory('00000000-0000-4000-8000-000000000000', { name: 'Ghost' }),
      ).rejects.toThrow('Category not found');
    });
  });

  describe('products', () => {
    it('creates a product with upper-cased SKU, opening stock and a PURCHASE_IN movement', async () => {
      const created = await svc.catalog.createProduct(
        {
          sku: '  snk-chips ',
          name: '  Chips Masala ',
          categoryId,
          unit: ' pack ',
          price: 50,
          mrp: 60,
          moq: 2,
          stockQty: 15,
          lowStockThreshold: 4,
          brand: ' TestBrand ',
          isFeatured: true,
        },
        adminId,
      );
      expect(created).toMatchObject({
        sku: 'SNK-CHIPS',
        name: 'Chips Masala',
        unit: 'pack',
        brand: 'TestBrand',
        price: 50,
        mrp: 60,
        moq: 2,
        stockQty: 15,
        lowStockThreshold: 4,
        isActive: true,
        isFeatured: true,
        categoryId,
      });
      expect(created.category).toMatchObject({ id: categoryId, name: 'Integration Staples' });

      const movements = await svc.catalog.listMovements(created.id);
      expect(movements.total).toBe(1);
      expect(movements.items[0]).toMatchObject({
        type: 'PURCHASE_IN',
        qtyChange: 15,
        note: 'Opening stock',
      });
      const stored = await prisma.stockMovement.findFirstOrThrow({ where: { productId: created.id } });
      expect(stored.createdById).toBe(adminId);

      const zero = await svc.catalog.createProduct({ sku: 'SNK-ZERO', name: 'No Stock', categoryId, unit: 'pc', price: 10 });
      expect(zero.stockQty).toBe(0);
      expect((await svc.catalog.listMovements(zero.id)).total).toBe(0);

      // soft-deactivate to keep it out of later product listing counts
      await svc.catalog.deactivateProduct(created.id);
      await svc.catalog.deactivateProduct(zero.id);
    });

    it('rejects duplicate SKUs, inactive/missing categories and bad ids', async () => {
      await expect(
        svc.catalog.createProduct({ sku: 'int-a', name: 'Copy', categoryId, unit: 'bag', price: 100 }),
      ).rejects.toThrow('SKU INT-A is already used by "Int Rice"');

      const inactiveCat = await svc.catalog.createCategory({ name: 'Dormant' });
      await svc.catalog.updateCategory(inactiveCat.id, { isActive: false });
      await expect(
        svc.catalog.createProduct({ sku: 'DORM-1', name: 'Dormant Item', categoryId: inactiveCat.id, unit: 'pc', price: 100 }),
      ).rejects.toThrow('Choose an active category');

      await expect(
        svc.catalog.createProduct({
          sku: 'MISSING-CAT',
          name: 'Ghost',
          categoryId: '00000000-0000-4000-8000-000000000000',
          unit: 'pc',
          price: 100,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates product fields and guards SKU / category conflicts', async () => {
      const product = await svc.catalog.createProduct({
        sku: 'UPD-1',
        name: 'Original',
        categoryId,
        unit: 'pc',
        price: 100,
        stockQty: 5,
      });
      const updated = await svc.catalog.updateProduct(product.id, {
        sku: ' upd-2 ',
        name: 'Renamed',
        price: 125.5,
        mrp: null,
        isFeatured: true,
        brand: '  ',
      });
      expect(updated).toMatchObject({ sku: 'UPD-2', name: 'Renamed', price: 125.5, mrp: null, isFeatured: true, brand: null });

      await expect(svc.catalog.updateProduct(product.id, { sku: 'INT-B' })).rejects.toThrow(
        'SKU INT-B is already used by "Int Oil"',
      );
      await expect(
        svc.catalog.updateProduct(product.id, { categoryId: '00000000-0000-4000-8000-000000000000' }),
      ).rejects.toThrow('Category not found');
      await expect(svc.catalog.updateProduct('00000000-0000-4000-8000-000000000000', { name: 'X' })).rejects.toThrow(
        'Product not found',
      );
      // same SKU on itself is fine
      await expect(svc.catalog.updateProduct(product.id, { sku: 'UPD-2' })).resolves.toMatchObject({ sku: 'UPD-2' });

      await svc.catalog.updateProduct(product.id, { isActive: false, isFeatured: true });
      const hidden = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
      expect(hidden.isActive).toBe(false);
    });

    it('deactivates a product, clearing featured flag', async () => {
      const product = await svc.catalog.createProduct({
        sku: 'DEACT-1',
        name: 'To Retire',
        categoryId,
        unit: 'pc',
        price: 100,
        isFeatured: true,
      });
      const retired = await svc.catalog.deactivateProduct(product.id);
      expect(retired).toMatchObject({ isActive: false, isFeatured: false });
      await expect(svc.catalog.deactivateProduct('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
        'Product not found',
      );
    });

    it('lists with role-aware visibility, filters, search, ordering and pagination', async () => {
      const fresh = await svc.catalog.createCategory({ name: 'List Tests' });
      const active = await svc.catalog.createProduct({
        sku: 'LIST-ACTIVE',
        name: 'Alpha Tea',
        categoryId: fresh.id,
        unit: 'pack',
        price: 300,
        stockQty: 5,
        isFeatured: true,
      });
      const inactive = await svc.catalog.createProduct({
        sku: 'LIST-INACTIVE',
        name: 'Hidden Tea',
        categoryId: fresh.id,
        unit: 'pack',
        price: 300,
        stockQty: 5,
      });
      await svc.catalog.updateProduct(inactive.id, { isActive: false });

      const shopper = await svc.catalog.listProducts({ categoryId: fresh.id }, false);
      expect(shopper.items.map((p: any) => p.id)).toEqual([active.id]);
      expect(shopper.total).toBe(1);

      const adminAll = await svc.catalog.listProducts({ categoryId: fresh.id, includeInactive: 'true' }, true);
      expect(adminAll.items.map((p: any) => p.id).sort()).toEqual([active.id, inactive.id].sort());
      expect(adminAll.total).toBe(2);

      const shopperAll = await svc.catalog.listProducts({ categoryId: fresh.id, includeInactive: 'true' }, false);
      expect(shopperAll.items.map((p: any) => p.id)).toEqual([active.id]);

      const byName = await svc.catalog.listProducts({ search: 'alpha' }, false);
      expect(byName.items.map((p: any) => p.sku)).toContain('LIST-ACTIVE');
      const bySku = await svc.catalog.listProducts({ search: 'list-inactive', includeInactive: 'true' }, true);
      expect(bySku.items.map((p: any) => p.id)).toEqual([inactive.id]);

      await expect(svc.catalog.getProduct(inactive.id, false)).rejects.toThrow('Product not found');
      expect((await svc.catalog.getProduct(inactive.id, true)).sku).toBe('LIST-INACTIVE');
      await expect(svc.catalog.getProduct('00000000-0000-4000-8000-000000000000', true)).rejects.toThrow(
        NotFoundException,
      );

      const paged = await svc.catalog.listProducts({ take: '1', skip: '0', featured: 'true' }, false);
      expect(paged.items).toHaveLength(1);
      expect(paged.items[0].isFeatured).toBe(true);
      expect(paged.total).toBeGreaterThan(1);
    });
  });

  describe('stock adjustments', () => {
    let productId: string;

    beforeAll(async () => {
      const p = await svc.catalog.createProduct({
        sku: 'STK-1',
        name: 'Stock Item',
        categoryId,
        unit: 'pc',
        price: 100,
        stockQty: 10,
        lowStockThreshold: 2,
      });
      productId = p.id;
    });

    it('adds and removes stock with an ADJUSTMENT movement per change', async () => {
      const added = await svc.catalog.adjustStock(productId, { qtyChange: 7, note: '  Restock GRN-1 ' }, adminId);
      expect(added.product.stockQty).toBe(17);
      expect(added.movement).toMatchObject({ type: 'ADJUSTMENT', qtyChange: 7, note: 'Restock GRN-1' });

      const removed = await svc.catalog.adjustStock(productId, { qtyChange: -5 });
      expect(removed.product.stockQty).toBe(12);
      expect(removed.movement).toMatchObject({ type: 'ADJUSTMENT', qtyChange: -5, note: 'Stock removed' });

      const addedDefault = await svc.catalog.adjustStock(productId, { qtyChange: 3 });
      expect(addedDefault.movement.note).toBe('Stock added');

      const list = await svc.catalog.listMovements(productId, '2');
      expect(list.total).toBe(4); // opening 10 + three adjustments
      expect(list.items).toHaveLength(2);
    });

    it('rejects zero adjustments, negative resulting stock and unknown products', async () => {
      await expect(svc.catalog.adjustStock(productId, { qtyChange: 0 })).rejects.toThrow(
        'Enter a non-zero quantity to add or remove',
      );
      await expect(svc.catalog.adjustStock(productId, { qtyChange: -999 })).rejects.toThrow(
        'Cannot remove 999 — only 15 in stock for Stock Item.',
      );
      await expect(
        svc.catalog.adjustStock('00000000-0000-4000-8000-000000000000', { qtyChange: 1 }),
      ).rejects.toThrow('Product not found');
      await expect(svc.catalog.listMovements('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
        NotFoundException,
      );

      const final = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
      expect(final.stockQty).toBe(15);
    });

    it('serialises concurrent adjustments atomically with row locks', async () => {
      const results = await Promise.all([
        svc.catalog.adjustStock(productId, { qtyChange: 1 }),
        svc.catalog.adjustStock(productId, { qtyChange: 2 }),
        svc.catalog.adjustStock(productId, { qtyChange: -3 }),
      ]);
      expect(results).toHaveLength(3);
      const final = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
      expect(final.stockQty).toBe(15);
      expect((await svc.catalog.listMovements(productId)).total).toBe(7);
    });
  });
});
