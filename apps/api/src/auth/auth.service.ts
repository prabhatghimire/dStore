import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { DeviceTokenDto, RegisterDto } from './auth.dto';
import { serializeRetailer, serializeUser } from '../common/serialize';
import { isProd } from '../common/util';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const DEV_OTP = '123456';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async adminLogin(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !user.isActive || !user.passwordHash || (user.role !== 'ADMIN' && user.role !== 'MANAGER')) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid email or password');

    const token = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { expiresIn: '12h' },
    );
    return { token, user: serializeUser(user) };
  }

  async requestOtp(phone: string) {
    const user = await this.prisma.user.findUnique({ where: { phone }, include: { retailer: true } });
    if (!user || user.role !== 'RETAILER') {
      throw new NotFoundException('No account found for this number. Please request an account first.');
    }
    if (!user.isActive || user.retailer?.status === 'SUSPENDED') {
      throw new ForbiddenException('Your account has been suspended. Please contact the office.');
    }
    if (!user.retailer || user.retailer.status === 'PENDING') {
      throw new ForbiddenException('Your account is waiting for approval. We will call you once it is activated.');
    }

    const code = isProd() ? String(Math.floor(100000 + Math.random() * 900000)) : DEV_OTP;
    const codeHash = await bcrypt.hash(code, 10);
    await this.prisma.otpCode.create({
      data: { phone, codeHash, expiresAt: new Date(Date.now() + OTP_TTL_MS) },
    });

    // Production: send `code` through the SMS gateway (see docs/07 Q-03). Never return it in production.
    return isProd() ? { sent: true } : { sent: true, devCode: code };
  }

  async verifyOtp(phone: string, code: string) {
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) throw new BadRequestException('Request a code first.');
    if (otp.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('This code has expired. Please request a new one.');
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new BadRequestException('Too many wrong attempts. Please request a new code.');
    }

    const ok = await bcrypt.compare(code, otp.codeHash);
    if (!ok) {
      const attempts = otp.attempts + 1;
      await this.prisma.otpCode.update({ where: { id: otp.id }, data: { attempts } });
      const left = OTP_MAX_ATTEMPTS - attempts;
      throw new BadRequestException(
        left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong attempts. Please request a new code.',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { phone }, include: { retailer: true } });
    if (!user || !user.retailer) throw new NotFoundException('Account not found');
    if (!user.isActive || user.retailer.status === 'SUSPENDED') {
      throw new ForbiddenException('Your account has been suspended. Please contact the office.');
    }
    if (user.retailer.status !== 'APPROVED') {
      throw new ForbiddenException('Your account is waiting for approval.');
    }

    await this.prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });

    const token = await this.jwt.signAsync(
      { sub: user.id, role: 'RETAILER', retailerId: user.retailer.id },
      { expiresIn: '7d' },
    );
    return { token, retailer: serializeRetailer({ ...user.retailer, user }) };
  }

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (existing) throw new ConflictException('An account with this number already exists. Please sign in instead.');

    await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        phone: dto.phone,
        role: 'RETAILER',
        retailer: {
          create: {
            shopName: dto.shopName.trim(),
            ownerName: dto.name.trim(),
            address: dto.address?.trim() || null,
            area: dto.area?.trim() || null,
            status: 'PENDING',
          },
        },
      },
    });
    return {
      status: 'PENDING',
      message: 'Account request received. Our team will call you to verify and activate your shop.',
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { retailer: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return {
      user: serializeUser(user),
      retailer: user.retailer ? serializeRetailer({ ...user.retailer, user }) : null,
    };
  }

  async saveDeviceToken(userId: string, dto: DeviceTokenDto) {
    await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      create: { userId, token: dto.token, platform: dto.platform },
      update: { userId, platform: dto.platform, lastSeenAt: new Date() },
    });
    return { ok: true };
  }
}
