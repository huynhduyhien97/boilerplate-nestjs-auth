import { NestFactory, Reflector } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { I18nValidationPipe } from 'nestjs-i18n';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');
  const config = app.get(ConfigService);

  const prefix = config.get<string>('app.apiPrefix');
  const port = config.get<number>('app.port');
  const nodeEnv = config.get<string>('app.nodeEnv');

  app.setGlobalPrefix(prefix);
  app.enableCors();

  // ── Validation with i18n messages ─────────────────────────────────────────
  app.useGlobalPipes(
    new I18nValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );


  // ── Swagger (disabled in production) ──────────────────────────────────────
  if (nodeEnv !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('NestJS Auth API')
      .setDescription(
        'Authentication API with RS256 JWT, Phantom Token Pattern, Redis caching, and RBAC.\n\n' +
        '**Phantom Token Flow:**\n' +
        '1. `POST /auth/login` → returns `opaqueToken` (send this as Bearer token)\n' +
        '2. API Gateway calls `POST /auth/introspect` with `X-Internal-Key` → gets JWT\n' +
        '3. Microservices receive JWT and verify using the public key\n\n' +
        '**Default credentials:** adminsystem@gmail.com / Admin@System123',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('Auth', 'Authentication & session management')
      .addTag('Users', 'User profile & management')
      .addTag('Roles', 'Role management (RBAC)')
      .addTag('Permissions', 'Permission management (RBAC)')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(`${prefix}/docs`, app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        tagsSorter: 'alpha',
      },
    });

    logger.log(`📖 Swagger: http://localhost:${port}/${prefix}/docs`);
  }

  await app.listen(port);

  logger.log(`\n🚀 App [${nodeEnv}] running on http://localhost:${port}/${prefix}`);
  logger.log(`\n🌐 Languages: en (default) | vi  — use ?lang=vi or Accept-Language: vi`);
}
bootstrap();
