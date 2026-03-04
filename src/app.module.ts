import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { I18nModule, AcceptLanguageResolver, QueryResolver } from 'nestjs-i18n';
import * as path from 'path';

import { appConfig, databaseConfig, jwtConfig, redisConfig, throttleConfig } from './config';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { DatabaseSeeder } from './database/database.seeder';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { TranslateService } from './common/services/translate.service';

import { User } from './modules/users/entities/user.entity';
import { UserSession } from './modules/auth/entities/user-session.entity';
import { Role } from './modules/roles/entities/role.entity';
import { Permission } from './modules/permissions/entities/permission.entity';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

@Module({
  imports: [
    // ── Config (global) ───────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [appConfig, databaseConfig, jwtConfig, redisConfig, throttleConfig],
    }),

    // ── i18n ──────────────────────────────────────────────────────────────
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: {
        type: 'json',
        path: path.join(__dirname, 'i18n'),
        watch: process.env.NODE_ENV !== 'production',
      },
      resolvers: [
        { use: QueryResolver, options: ['lang'] },
        AcceptLanguageResolver,
      ],
    }),

    // ── Database ──────────────────────────────────────────────────────────
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        username: config.get<string>('database.username'),
        password: config.get<string>('database.password'),
        database: config.get<string>('database.database'),
        entities: [User, UserSession, Role, Permission],
        synchronize: config.get<string>('app.nodeEnv') !== 'production',
        migrationsRun: config.get<string>('app.nodeEnv') === 'production',
        migrations: ['dist/database/migrations/*.js'],
        logging: config.get<string>('app.nodeEnv') === 'development',
      }),
    }),

    // Seeder needs direct repo access
    TypeOrmModule.forFeature([Permission, Role, User]),

    // Rate Limit
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ([
        {
          name: 'short',
          ttl: config.get<number>('throttle.shortTtl')!,
          limit: config.get<number>('throttle.shortLimit')!,
        },
        {
          name: 'medium',
          ttl: config.get<number>('throttle.mediumTtl')!,
          limit: config.get<number>('throttle.mediumLimit')!,
        },
        {
          name: 'long',
          ttl: config.get<number>('throttle.longTtl')!,
          limit: config.get<number>('throttle.longLimit')!,
        },
      ]),
    }),

    RedisModule,
    AuthModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
  ],
  providers: [
    DatabaseSeeder,
    TranslateService,
    // Global rate-limit guard
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
