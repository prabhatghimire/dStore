import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { RetailersModule } from './retailers/retailers.module';
import { OrdersModule } from './orders/orders.module';
import { KhataModule } from './khata/khata.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SettingsModule } from './settings/settings.module';
import { HealthController } from './health.controller';
import { JwtAuthGuard, RolesGuard } from './common/guards';
import { requestLogger } from './common/request-logger';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'dev-secret-change-me',
        signOptions: { expiresIn: '12h' },
      }),
    }),
    // Applies only to the auth controller (see AuthController), so ordinary
    // catalogue and order traffic is never throttled.
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: () => Number(process.env.AUTH_RATE_TTL_MS ?? 60_000),
          limit: () => Number(process.env.AUTH_RATE_LIMIT ?? (process.env.NODE_ENV === 'test' ? 1000 : 10)),
        },
      ],
      errorMessage: 'Too many requests. Please wait a minute and try again.',
    }),
    PrismaModule,
    AuthModule,
    SettingsModule,
    CatalogModule,
    KhataModule,
    RetailersModule,
    OrdersModule,
    DashboardModule,
    NotificationsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Structured JSON access log with an X-Request-Id correlation header.
    consumer.apply(requestLogger).forRoutes('{*path}');
  }
}
