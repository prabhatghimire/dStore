import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { OrderPaymentMethod, OrderStatus, PaymentMethod } from '@prisma/client';

export class CreateOrderItemDto {
  @IsUUID('4', { message: 'Invalid product' })
  productId!: string;

  @Type(() => Number)
  @Min(1, { message: 'Quantity must be at least 1' })
  qty!: number;
}

export class CreateOrderDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Your cart is empty' })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];

  @IsEnum(OrderPaymentMethod, { message: 'Choose Cash on Delivery or Credit' })
  paymentMethod!: OrderPaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Delivery date must be a valid date' })
  deliveryDate?: string;
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus, { message: 'Invalid order status' })
  status!: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class RecordCodPaymentDto {
  @IsOptional()
  @IsEnum(PaymentMethod, { message: 'Choose a payment method' })
  method?: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
