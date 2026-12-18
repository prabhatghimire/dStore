import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Platform } from '@prisma/client';
import { NormalizePhone } from '../common/util';

export class AdminLoginDto {
  @IsEmail({}, { message: 'Enter a valid email address' })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'Password is required' })
  password!: string;
}

export class OtpRequestDto {
  @NormalizePhone()
  @Matches(/^\d{10}$/, { message: 'Enter a valid 10-digit mobile number' })
  phone!: string;
}

export class OtpVerifyDto {
  @NormalizePhone()
  @Matches(/^\d{10}$/, { message: 'Enter a valid 10-digit mobile number' })
  phone!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' })
  code!: string;
}

export class RegisterDto {
  @NormalizePhone()
  @Matches(/^\d{10}$/, { message: 'Enter a valid 10-digit mobile number' })
  phone!: string;

  @IsString()
  @MinLength(2, { message: 'Enter your full name' })
  @MaxLength(80)
  name!: string;

  @IsString()
  @MinLength(2, { message: 'Enter your shop name' })
  @MaxLength(120)
  shopName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;
}

export class DeviceTokenDto {
  @IsString()
  @MinLength(4)
  @MaxLength(255)
  token!: string;

  @IsEnum(Platform)
  platform!: Platform;
}
