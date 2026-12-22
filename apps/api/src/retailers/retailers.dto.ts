import { Type } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { RetailerStatus } from '@prisma/client';
import { NormalizePhone } from '../common/util';

export class CreateRetailerDto {
  @NormalizePhone()
  @Matches(/^\d{10}$/, { message: 'Enter a valid 10-digit mobile number' })
  phone!: string;

  @IsString()
  @MinLength(2, { message: 'Enter the owner name' })
  @MaxLength(80)
  name!: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter the shop name' })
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

  @IsOptional()
  @IsString()
  @MaxLength(30)
  panVat?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Credit limit cannot be negative' })
  creditLimit?: number;
}

export class UpdateRetailerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  shopName?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  ownerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  panVat?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Credit limit cannot be negative' })
  creditLimit?: number;

  @IsOptional()
  @IsEnum(RetailerStatus, { message: 'Invalid status' })
  status?: RetailerStatus;
}

export class ApproveRetailerDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Credit limit cannot be negative' })
  creditLimit?: number;
}

export class UpdateMyProfileDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Shop name cannot be empty' })
  @MaxLength(120)
  shopName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;
}

export class SendNotificationDto {
  @IsString()
  @IsNotEmpty({ message: 'Enter a notification title' })
  @MaxLength(80)
  title!: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter a notification message' })
  @MaxLength(300)
  body!: string;
}
