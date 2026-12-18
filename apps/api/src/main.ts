import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { isProd } from './common/util';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.length > 0 ? origins : true,
    credentials: true,
  });

  // Lightweight request log: method, path, status, duration.
  app.use((req: any, res: any, next: () => void) => {
    const started = Date.now();
    res.on('finish', () => {
      if (req.path === '/api/v1/health') return;
      // eslint-disable-next-line no-console
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
    });
    next();
  });

  if (!isProd()) {
    const config = new DocumentBuilder()
      .setTitle('dStore API')
      .setDescription('B2B supply platform — Store MVP. Staff endpoints under /admin, retailer app endpoints under /me and /orders.')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.PORT || 4000);
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`dStore API listening on http://localhost:${port}/api/v1`);
  if (!isProd()) console.log(`API reference: http://localhost:${port}/api/docs`);
}

void bootstrap();
