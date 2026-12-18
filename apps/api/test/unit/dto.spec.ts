import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateOrderDto } from '../../src/orders/orders.dto';
import { RecordCodPaymentDto, UpdateOrderStatusDto } from '../../src/orders/orders.dto';
import { RecordPaymentDto } from '../../src/khata/khata.dto';

async function errorsFor<T extends object>(cls: new () => T, plain: Record<string, unknown>) {
  const dto = plainToInstance(cls, plain);
  const errors = await validate(dto, { whitelist: false });
  const messages: string[] = [];
  const walk = (list: any[]) => {
    for (const e of list) {
      if (e.constraints) messages.push(...(Object.values(e.constraints) as string[]));
      if (e.children?.length) walk(e.children);
    }
  };
  walk(errors);
  return { dto, errors, messages };
}

const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';

describe('orders DTO validation', () => {
  it('accepts a minimal valid COD order', async () => {
    const { errors } = await errorsFor(CreateOrderDto, {
      items: [{ productId: PRODUCT_ID, qty: 2 }],
      paymentMethod: 'COD',
    });
    expect(errors).toHaveLength(0);
  });

  it('coerces quantity strings to numbers', async () => {
    const { dto, errors } = await errorsFor(CreateOrderDto, {
      items: [{ productId: PRODUCT_ID, qty: '3' }],
      paymentMethod: 'CREDIT',
    });
    expect(errors).toHaveLength(0);
    expect(dto.items[0].qty).toBe(3);
  });

  it('rejects an empty cart, bad product id and non-positive quantity', async () => {
    const empty = await errorsFor(CreateOrderDto, { items: [], paymentMethod: 'COD' });
    expect(empty.messages).toContain('Your cart is empty');

    const bad = await errorsFor(CreateOrderDto, {
      items: [{ productId: 'not-a-uuid', qty: 0 }],
      paymentMethod: 'COD',
    });
    expect(bad.errors[0].children?.[0].children?.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects an unknown payment method and an invalid delivery date', async () => {
    const { messages } = await errorsFor(CreateOrderDto, {
      items: [{ productId: PRODUCT_ID, qty: 1 }],
      paymentMethod: 'BHAROSA',
      deliveryDate: 'tomorrow',
    });
    expect(messages).toEqual(expect.arrayContaining(['Choose Cash on Delivery or Credit', 'Delivery date must be a valid date']));
  });

  it('accepts notes and an ISO delivery date, and rejects overlong notes', async () => {
    const ok = await errorsFor(CreateOrderDto, {
      items: [{ productId: PRODUCT_ID, qty: 1 }],
      paymentMethod: 'COD',
      notes: 'Call before delivery',
      deliveryDate: '2026-12-20T00:00:00.000Z',
    });
    expect(ok.errors).toHaveLength(0);

    const long = await errorsFor(CreateOrderDto, {
      items: [{ productId: PRODUCT_ID, qty: 1 }],
      paymentMethod: 'COD',
      notes: 'x'.repeat(501),
    });
    expect(long.errors.length).toBeGreaterThan(0);
  });
});

describe('order status and COD payment DTO validation', () => {
  it('validates status enum and note length', async () => {
    expect((await errorsFor(UpdateOrderStatusDto, { status: 'CANCELLED', note: 'Out of stock' })).errors).toHaveLength(0);
    expect((await errorsFor(UpdateOrderStatusDto, { status: 'SHIPPED' })).messages).toContain('Invalid order status');
    expect((await errorsFor(UpdateOrderStatusDto, { status: 'CANCELLED', note: 'x'.repeat(301) })).errors.length).toBeGreaterThan(0);
  });

  it('treats COD payment fields as optional but validates given values', async () => {
    expect((await errorsFor(RecordCodPaymentDto, {})).errors).toHaveLength(0);
    expect((await errorsFor(RecordCodPaymentDto, { method: 'CASH', reference: 'R-1', note: 'Collected' })).errors).toHaveLength(0);
    expect((await errorsFor(RecordCodPaymentDto, { method: 'CARD' })).messages).toContain('Choose a payment method');
    expect((await errorsFor(RecordCodPaymentDto, { reference: 'x'.repeat(81) })).errors.length).toBeGreaterThan(0);
  });
});

describe('khata payment DTO validation', () => {
  const valid = { amount: 1000, method: 'CASH' };

  it('accepts a valid payment', async () => {
    const { errors } = await errorsFor(RecordPaymentDto, { ...valid, reference: 'RCPT-1', receivedAt: '2026-12-17T10:00:00.000Z' });
    expect(errors).toHaveLength(0);
  });

  it('rejects zero, negative, non-numeric and sub-paisa amounts', async () => {
    expect((await errorsFor(RecordPaymentDto, { ...valid, amount: 0 })).messages).toContain('Amount must be greater than zero');
    expect((await errorsFor(RecordPaymentDto, { ...valid, amount: -50 })).messages).toContain('Amount must be greater than zero');
    expect((await errorsFor(RecordPaymentDto, { ...valid, amount: 'abc' })).errors.length).toBeGreaterThan(0);
    expect((await errorsFor(RecordPaymentDto, { ...valid, amount: 10.123 })).messages).toContain('Enter a valid amount');
  });

  it('requires a known payment method', async () => {
    expect((await errorsFor(RecordPaymentDto, { amount: 100, method: 'BITCOIN' })).messages).toContain('Choose a payment method');
    expect((await errorsFor(RecordPaymentDto, { amount: 100 })).errors.length).toBeGreaterThan(0);
  });
});
