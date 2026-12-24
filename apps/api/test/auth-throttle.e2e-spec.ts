import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

const PREFIX = '/api/v1';
const PHONE = '9777000001';

// Kept in its own file so the low limit here cannot leak into the other e2e suites.
describe('Auth rate limiting (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const previousLimit = process.env.AUTH_RATE_LIMIT;

  async function cleanup() {
    await prisma.otpCode.deleteMany({ where: { phone: PHONE } });
    await prisma.retailer.deleteMany({ where: { user: { phone: PHONE } } });
    await prisma.user.deleteMany({ where: { phone: PHONE } });
  }

  beforeAll(async () => {
    process.env.AUTH_RATE_LIMIT = '3';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    await cleanup();
    await prisma.user.create({
      data: {
        name: 'Throttle Shop',
        phone: PHONE,
        role: 'RETAILER',
        retailer: { create: { shopName: 'Throttle Shop', ownerName: 'Throttle Shop', status: 'APPROVED' } },
      },
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
    if (previousLimit === undefined) delete process.env.AUTH_RATE_LIMIT;
    else process.env.AUTH_RATE_LIMIT = previousLimit;
  });

  const api = () => request(app.getHttpServer());

  it('blocks OTP requests past the limit with a friendly message', async () => {
    for (let i = 0; i < 3; i += 1) {
      await api().post(`${PREFIX}/auth/otp/request`).send({ phone: PHONE }).expect(200);
    }

    const blocked = await api().post(`${PREFIX}/auth/otp/request`).send({ phone: PHONE }).expect(429);
    expect(blocked.body.message).toBe('Too many requests. Please wait a minute and try again.');
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('counts each auth route separately and still signs in', async () => {
    await api().post(`${PREFIX}/auth/otp/verify`).send({ phone: PHONE, code: '000000' }).expect(400);
    const login = await api()
      .post(`${PREFIX}/auth/otp/verify`)
      .send({ phone: PHONE, code: '123456' })
      .expect(200);
    expect(login.body.token).toBeTruthy();
  });

  it('does not throttle catalogue reads', async () => {
    const login = await api()
      .post(`${PREFIX}/auth/otp/verify`)
      .send({ phone: PHONE, code: '123456' })
      .expect(200);
    for (let i = 0; i < 5; i += 1) {
      await api().get(`${PREFIX}/products`).set({ Authorization: `Bearer ${login.body.token}` }).expect(200);
    }
  });
});
