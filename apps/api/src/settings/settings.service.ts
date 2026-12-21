import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const SETTING_DEFAULTS: Record<string, string> = {
  delivery_charge: '100',
  free_delivery_above: '5000',
  min_order_value: '1000',
  store_notice: '',
  office_phone: '',
};

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getRaw(): Promise<Record<string, string>> {
    const rows = await this.prisma.setting.findMany();
    const map: Record<string, string> = { ...SETTING_DEFAULTS };
    for (const row of rows) map[row.key] = row.value;
    return map;
  }

  async getNumbers() {
    const raw = await this.getRaw();
    const toNum = (key: string) => {
      const n = Number(raw[key]);
      return Number.isFinite(n) ? n : Number(SETTING_DEFAULTS[key]);
    };
    return {
      deliveryCharge: toNum('delivery_charge'),
      freeDeliveryAbove: toNum('free_delivery_above'),
      minOrderValue: toNum('min_order_value'),
      storeNotice: raw.store_notice ?? '',
      officePhone: raw.office_phone ?? '',
    };
  }

  async update(dto: {
    deliveryCharge?: number;
    freeDeliveryAbove?: number;
    minOrderValue?: number;
    storeNotice?: string;
    officePhone?: string;
  }) {
    const updates: [string, string | undefined][] = [
      ['delivery_charge', dto.deliveryCharge !== undefined ? String(dto.deliveryCharge) : undefined],
      ['free_delivery_above', dto.freeDeliveryAbove !== undefined ? String(dto.freeDeliveryAbove) : undefined],
      ['min_order_value', dto.minOrderValue !== undefined ? String(dto.minOrderValue) : undefined],
      ['store_notice', dto.storeNotice !== undefined ? dto.storeNotice.trim() : undefined],
      ['office_phone', dto.officePhone !== undefined ? dto.officePhone.trim() : undefined],
    ];
    const changed = updates.filter(([, v]) => v !== undefined) as [string, string][];
    if (changed.length === 0) {
      throw new NotFoundException('Nothing to update');
    }
    await this.prisma.$transaction(
      changed.map(([key, value]) =>
        this.prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } }),
      ),
    );
    return this.getNumbers();
  }
}
