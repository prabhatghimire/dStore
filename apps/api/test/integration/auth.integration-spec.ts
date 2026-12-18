import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../src/prisma/prisma.service';
import { RegisterDto } from '../../src/auth/auth.dto';
import { buildServices, connectCleanDb, seedAdmin, seedRetailer } from '../helpers/fixtures';

describe('AuthService against PostgreSQL (integration)', () => {
  let prisma: PrismaService;
  let svc: ReturnType<typeof buildServices>;

  beforeAll(async () => {
    prisma = await connectCleanDb();
    svc = buildServices(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const registerDto = (phone: string, patch: Partial<RegisterDto> = {}): RegisterDto => ({
    phone,
    name: '  Sita Devi  ',
    shopName: '  Sita Kirana  ',
    address: '  Ward 4  ',
    area: '  Lakeside  ',
    ...patch,
  });

  describe('registration', () => {
    it('creates a PENDING retailer account for a new phone number', async () => {
      const res = await svc.auth.register(registerDto('9841000001'));
      expect(res).toEqual({
        status: 'PENDING',
        message: 'Account request received. Our team will call you to verify and activate your shop.',
      });

      const stored = await prisma.user.findUniqueOrThrow({
        where: { phone: '9841000001' },
        include: { retailer: true },
      });
      expect(stored).toMatchObject({ name: 'Sita Devi', role: 'RETAILER', isActive: true });
      expect(stored.retailer).toMatchObject({
        shopName: 'Sita Kirana',
        ownerName: 'Sita Devi',
        address: 'Ward 4',
        area: 'Lakeside',
        status: 'PENDING',
      });
      expect(Number(stored.retailer!.creditLimit)).toBe(0);
      expect(Number(stored.retailer!.outstanding)).toBe(0);
    });

    it('treats optional fields as nullable and still trims required ones', async () => {
      await svc.auth.register({
        phone: '9841000002',
        name: '  Ram   Bahadur ',
        shopName: ' Bahadur Store ',
        address: '   ',
        area: '',
      });
      const stored = await prisma.user.findUniqueOrThrow({
        where: { phone: '9841000002' },
        include: { retailer: true },
      });
      expect(stored.name).toBe('Ram   Bahadur');
      expect(stored.retailer).toMatchObject({ shopName: 'Bahadur Store', ownerName: 'Ram   Bahadur', address: null, area: null });
    });

    it('rejects a duplicate phone number with ConflictException', async () => {
      await expect(svc.auth.register(registerDto('9841000001'))).rejects.toThrow(ConflictException);
      await expect(svc.auth.register(registerDto('9841000001'))).rejects.toThrow(
        'An account with this number already exists. Please sign in instead.',
      );
      expect(await prisma.user.count({ where: { phone: '9841000001' } })).toBe(1);
    });

    it('rejects a phone that already exists as staff', async () => {
      await prisma.user.create({
        data: { name: 'Staffer', phone: '9841000003', role: 'MANAGER' },
      });
      await expect(svc.auth.register(registerDto('9841000003'))).rejects.toThrow(ConflictException);
    });
  });

  describe('OTP request', () => {
    it('refuses unknown numbers', async () => {
      await expect(svc.auth.requestOtp('9841999999')).rejects.toThrow(NotFoundException);
      await expect(svc.auth.requestOtp('9841999999')).rejects.toThrow(
        'No account found for this number. Please request an account first.',
      );
    });

    it('refuses pending, suspended and disabled accounts', async () => {
      await seedRetailer(prisma, { phone: '9841000010', status: 'PENDING' });
      await seedRetailer(prisma, { phone: '9841000011', status: 'SUSPENDED' });
      const disabled = await seedRetailer(prisma, { phone: '9841000012', status: 'APPROVED' });
      await prisma.user.update({ where: { id: disabled.user.id }, data: { isActive: false } });

      await expect(svc.auth.requestOtp('9841000010')).rejects.toThrow(
        'Your account is waiting for approval. We will call you once it is activated.',
      );
      await expect(svc.auth.requestOtp('9841000011')).rejects.toThrow(
        'Your account has been suspended. Please contact the office.',
      );
      await expect(svc.auth.requestOtp('9841000012')).rejects.toThrow(ForbiddenException);
      expect(await prisma.otpCode.count()).toBe(0);
    });

    it('issues a 6-digit dev code for approved retailers with a 5-minute expiry', async () => {
      await seedRetailer(prisma, { phone: '9841000020', status: 'APPROVED' });
      const before = Date.now();
      const res = await svc.auth.requestOtp('9841000020');
      expect(res).toEqual({ sent: true, devCode: '123456' });

      const otp = await prisma.otpCode.findFirstOrThrow({ where: { phone: '9841000020' } });
      expect(otp.consumedAt).toBeNull();
      expect(otp.attempts).toBe(0);
      expect(otp.codeHash).not.toBe('123456');
      expect(await bcrypt.compare('123456', otp.codeHash)).toBe(true);
      expect(otp.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 5 * 60 * 1000 - 1000);
      expect(otp.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 5 * 60 * 1000 + 1000);
    });
  });

  describe('OTP verification', () => {
    it('requires a requested code first', async () => {
      await expect(svc.auth.verifyOtp('9841000030', '123456')).rejects.toThrow('Request a code first.');
    });

    it('verifies the latest code, returns a 7-day JWT and consumes the code', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9841000031', shopName: 'Verify Store' });
      // an older request must be ignored in favour of the newest one
      await prisma.otpCode.create({
        data: { phone: '9841000031', codeHash: await bcrypt.hash('000000', 10), expiresAt: new Date(Date.now() + 60_000) },
      });
      const { devCode } = await svc.auth.requestOtp('9841000031');

      const res = await svc.auth.verifyOtp('9841000031', devCode!);
      expect(res.token).toBeTruthy();
      expect(res.retailer).toMatchObject({
        id: seeded.retailer.id,
        shopName: 'Verify Store',
        phone: '9841000031',
        status: 'APPROVED',
        creditLimit: 0,
        availableCredit: 0,
      });
      expect(res.retailer).not.toHaveProperty('passwordHash');

      const payload = await svc.jwt.verifyAsync(res.token, { secret: process.env.JWT_SECRET });
      expect(payload).toMatchObject({ sub: seeded.user.id, role: 'RETAILER', retailerId: seeded.retailer.id });

      const otps = await prisma.otpCode.findMany({ where: { phone: '9841000031' }, orderBy: { createdAt: 'asc' } });
      expect(otps[0].consumedAt).toBeNull();
      expect(otps[1].consumedAt).toBeInstanceOf(Date);

      // consumed code cannot be replayed (the older unconsumed code is tried instead)
      await expect(svc.auth.verifyOtp('9841000031', devCode!)).rejects.toThrow(BadRequestException);
      await prisma.otpCode.updateMany({ where: { phone: '9841000031' }, data: { consumedAt: new Date() } });
      await expect(svc.auth.verifyOtp('9841000031', devCode!)).rejects.toThrow('Request a code first.');
    });

    it('counts wrong attempts and locks after five failures', async () => {
      await seedRetailer(prisma, { phone: '9841000040', status: 'APPROVED' });
      const { devCode } = await svc.auth.requestOtp('9841000040');

      await expect(svc.auth.verifyOtp('9841000040', '000000')).rejects.toThrow('Incorrect code. 4 attempts left.');
      await expect(svc.auth.verifyOtp('9841000040', '000000')).rejects.toThrow('Incorrect code. 3 attempts left.');
      await expect(svc.auth.verifyOtp('9841000040', '000000')).rejects.toThrow('Incorrect code. 2 attempts left.');
      await expect(svc.auth.verifyOtp('9841000040', '000000')).rejects.toThrow('Incorrect code. 1 attempt left.');
      await expect(svc.auth.verifyOtp('9841000040', '000000')).rejects.toThrow(
        'Too many wrong attempts. Please request a new code.',
      );
      await expect(svc.auth.verifyOtp('9841000040', devCode!)).rejects.toThrow(
        'Too many wrong attempts. Please request a new code.',
      );
      expect((await prisma.otpCode.findFirstOrThrow({ where: { phone: '9841000040' } })).attempts).toBe(5);

      // a fresh request starts a new counter and works
      const fresh = await svc.auth.requestOtp('9841000040');
      await expect(svc.auth.verifyOtp('9841000040', fresh.devCode!)).resolves.toMatchObject({ token: expect.any(String) });
    });

    it('rejects an expired code', async () => {
      await seedRetailer(prisma, { phone: '9841000050', status: 'APPROVED' });
      await prisma.otpCode.create({
        data: {
          phone: '9841000050',
          codeHash: await bcrypt.hash('123456', 10),
          expiresAt: new Date(Date.now() - 1000),
        },
      });
      await expect(svc.auth.verifyOtp('9841000050', '123456')).rejects.toThrow(
        'This code has expired. Please request a new one.',
      );
    });

    it('re-checks account status at verification time', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9841000060', status: 'APPROVED' });
      const { devCode } = await svc.auth.requestOtp('9841000060');
      await prisma.retailer.update({ where: { id: seeded.retailer.id }, data: { status: 'SUSPENDED' } });
      await expect(svc.auth.verifyOtp('9841000060', devCode!)).rejects.toThrow(
        'Your account has been suspended. Please contact the office.',
      );
      // not consumed on failure, so a re-activated account can still use it
      expect((await prisma.otpCode.findFirstOrThrow({ where: { phone: '9841000060' } })).consumedAt).toBeNull();
      await prisma.retailer.update({ where: { id: seeded.retailer.id }, data: { status: 'APPROVED' } });
      await expect(svc.auth.verifyOtp('9841000060', devCode!)).resolves.toMatchObject({ token: expect.any(String) });
    });

    it('blocks verification when the account is still pending', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9841000070', status: 'APPROVED' });
      const { devCode } = await svc.auth.requestOtp('9841000070');
      await prisma.retailer.update({ where: { id: seeded.retailer.id }, data: { status: 'PENDING' } });
      await expect(svc.auth.verifyOtp('9841000070', devCode!)).rejects.toThrow(
        'Your account is waiting for approval.',
      );
    });

    it('blocks verification when the user was disabled', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9841000071', status: 'APPROVED' });
      const { devCode } = await svc.auth.requestOtp('9841000071');
      await prisma.user.update({ where: { id: seeded.user.id }, data: { isActive: false } });
      await expect(svc.auth.verifyOtp('9841000071', devCode!)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('admin login', () => {
    let adminEmail: string;

    beforeAll(async () => {
      const seeded = await seedAdmin(prisma);
      adminEmail = seeded.user.email!;
      await prisma.user.update({
        where: { id: seeded.user.id },
        data: { passwordHash: await bcrypt.hash('Admin@12345', 4) },
      });
    });

    it('signs a 12-hour staff token for valid credentials (case/whitespace-insensitive email)', async () => {
      const res = await svc.auth.adminLogin(`  ${adminEmail.toUpperCase()} `, 'Admin@12345');
      expect(res.user).toEqual({
        id: expect.any(String),
        name: 'Integration Admin',
        email: adminEmail,
        phone: null,
        role: 'ADMIN',
      });
      expect(res.user).not.toHaveProperty('passwordHash');
      const payload = await svc.jwt.verifyAsync(res.token, { secret: process.env.JWT_SECRET });
      expect(payload).toMatchObject({ sub: res.user.id, role: 'ADMIN' });
      expect(payload.exp - payload.iat).toBe(12 * 60 * 60);
    });

    it('rejects bad passwords, unknown emails and non-staff roles with the same error', async () => {
      await expect(svc.auth.adminLogin(adminEmail, 'wrong')).rejects.toThrow(UnauthorizedException);
      await expect(svc.auth.adminLogin(adminEmail, 'wrong')).rejects.toThrow('Invalid email or password');
      await expect(svc.auth.adminLogin('nobody@test.local', 'Admin@12345')).rejects.toThrow(
        'Invalid email or password',
      );

      const retailer = await seedRetailer(prisma, { phone: '9841000080' });
      await prisma.user.update({
        where: { id: retailer.user.id },
        data: { email: 'retailer@test.local', passwordHash: await bcrypt.hash('Admin@12345', 4) },
      });
      await expect(svc.auth.adminLogin('retailer@test.local', 'Admin@12345')).rejects.toThrow(
        'Invalid email or password',
      );
    });

    it('rejects an inactive staff account', async () => {
      const manager = await prisma.user.create({
        data: {
          name: 'Disabled Manager',
          email: 'disabled-manager@test.local',
          passwordHash: await bcrypt.hash('Manager@12345', 4),
          role: 'MANAGER',
          isActive: false,
        },
      });
      await expect(svc.auth.adminLogin(manager.email!, 'Manager@12345')).rejects.toThrow(
        'Invalid email or password',
      );
    });
  });

  describe('profile and device tokens', () => {
    it('returns the user with retailer profile through me()', async () => {
      const seeded = await seedRetailer(prisma, { phone: '9841000090', shopName: 'Me Store', creditLimit: 5000 });
      const me = await svc.auth.me(seeded.user.id);
      expect(me.user).toEqual({
        id: seeded.user.id,
        name: seeded.user.name,
        email: null,
        phone: '9841000090',
        role: 'RETAILER',
      });
      expect(me.retailer).toMatchObject({
        id: seeded.retailer.id,
        shopName: 'Me Store',
        creditLimit: 5000,
        outstanding: 0,
        availableCredit: 5000,
      });

      const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
      const adminMe = await svc.auth.me(admin.id);
      expect(adminMe.retailer).toBeNull();
      expect(adminMe.user.role).toBe('ADMIN');
    });

    it('throws NotFound for a missing user', async () => {
      await expect(svc.auth.me('00000000-0000-4000-8000-000000000000')).rejects.toThrow('User not found');
    });

    it('upserts device tokens per token value', async () => {
      const a = await seedRetailer(prisma, { phone: '9841000091' });
      const b = await seedRetailer(prisma, { phone: '9841000092' });

      expect(await svc.auth.saveDeviceToken(a.user.id, { token: 'ExponentPushToken[abc]', platform: 'ANDROID' })).toEqual({
        ok: true,
      });
      const first = await prisma.deviceToken.findUniqueOrThrow({ where: { token: 'ExponentPushToken[abc]' } });
      expect(first).toMatchObject({ userId: a.user.id, platform: 'ANDROID' });

      await svc.auth.saveDeviceToken(b.user.id, { token: 'ExponentPushToken[abc]', platform: 'IOS' });
      await svc.auth.saveDeviceToken(b.user.id, { token: 'ExponentPushToken[xyz]', platform: 'IOS' });
      const rows = await prisma.deviceToken.findMany({ orderBy: { token: 'asc' } });
      expect(rows).toHaveLength(2);
      const moved = rows.find((r) => r.token === 'ExponentPushToken[abc]')!;
      expect(moved).toMatchObject({ userId: b.user.id, platform: 'IOS' });
      expect(moved.lastSeenAt.getTime()).toBeGreaterThanOrEqual(first.lastSeenAt.getTime());
    });
  });
});
