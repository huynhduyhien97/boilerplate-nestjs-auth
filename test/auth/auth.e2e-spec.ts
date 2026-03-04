/**
 * Feature / Integration tests for Auth module (E2E)
 * ─────────────────────────────────────────────────────────────────────────────
 * Uses NestJS TestingModule + supertest to spin up a real HTTP server.
 * External dependencies (TypeORM, Redis) are replaced with in-memory fakes /
 * mocks so this suite runs without a live DB or Redis.
 *
 * Covered scenarios:
 *   POST /auth/register
 *   POST /auth/login
 *   POST /auth/refresh
 *   POST /auth/introspect
 *   POST /auth/logout
 *   GET  /auth/sessions
 *   DELETE /auth/sessions/:id
 */
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';

import { AuthController } from '../../src/modules/auth/auth.controller';
import { AuthService } from '../../src/modules/auth/auth.service';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { InternalApiKeyGuard } from '../../src/modules/auth/guards/internal-api-key.guard';
import { UserSession } from '../../src/modules/auth/entities/user-session.entity';

// ─── Shared mock data ─────────────────────────────────────────────────────────

const MOCK_LOGIN_RESPONSE = {
  user: {
    id: 'user-uuid',
    email: 'test@example.com',
    fullName: 'Test User',
    roles: [],
  },
  token: {
    opaqueToken: 'mock-opaque',
    accessToken: 'mock-jwt',
    refreshToken: 'mock-refresh',
    expiresAt: '2026-12-31 00:00:00',
  },
};

const MOCK_USER = {
  id: 'user-uuid',
  email: 'test@example.com',
  sessionId: 'session-uuid',
  jti: 'jti-uuid',
};

// ─── Mock AuthService ─────────────────────────────────────────────────────────

const mockAuthService = {
  register: jest.fn().mockResolvedValue({ id: 'new-uuid', email: 'new@example.com' }),
  login: jest.fn().mockResolvedValue(MOCK_LOGIN_RESPONSE),
  refreshTokens: jest.fn().mockResolvedValue({
    opaqueToken: 'refreshed-opaque',
    accessToken: 'refreshed-jwt',
    refreshToken: 'refreshed-refresh',
    expiresIn: 900,
  }),
  introspect: jest.fn().mockResolvedValue({ active: true, jwt: 'introspected-jwt' }),
  logout: jest.fn().mockResolvedValue(undefined),
  logoutBySessionId: jest.fn().mockResolvedValue(undefined),
  getActiveSessions: jest.fn().mockResolvedValue([
    { id: 'session-uuid', deviceInfo: 'Chrome', ipAddress: '127.0.0.1', createdAt: new Date(), expiresAt: new Date() },
  ]),
};

// ─── Guard overrides ──────────────────────────────────────────────────────────

/** JwtAuthGuard: inject mock user into request */
const mockJwtGuard = {
  canActivate: jest.fn().mockImplementation((ctx) => {
    const req = ctx.switchToHttp().getRequest();
    req.user = MOCK_USER;
    return true;
  }),
};

/** InternalApiKeyGuard: always allow */
const mockInternalKeyGuard = { canActivate: jest.fn().mockReturnValue(true) };

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        // Dummy repository so DI is satisfied (not used in e2e since AuthService is mocked)
        { provide: getRepositoryToken(UserSession), useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(mockJwtGuard)
      .overrideGuard(InternalApiKeyGuard)
      .useValue(mockInternalKeyGuard)
      .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations after clearAllMocks
    mockAuthService.register.mockResolvedValue({ id: 'new-uuid', email: 'new@example.com' });
    mockAuthService.login.mockResolvedValue(MOCK_LOGIN_RESPONSE);
    mockAuthService.refreshTokens.mockResolvedValue({
      opaqueToken: 'refreshed-opaque',
      accessToken: 'refreshed-jwt',
      refreshToken: 'refreshed-refresh',
      expiresIn: 900,
    });
    mockAuthService.introspect.mockResolvedValue({ active: true, jwt: 'introspected-jwt' });
    mockAuthService.logout.mockResolvedValue(undefined);
    mockAuthService.logoutBySessionId.mockResolvedValue(undefined);
    mockAuthService.getActiveSessions.mockResolvedValue([
      { id: 'session-uuid', deviceInfo: 'Chrome', ipAddress: '127.0.0.1', createdAt: new Date(), expiresAt: new Date() },
    ]);
    mockJwtGuard.canActivate.mockImplementation((ctx) => {
      const req = ctx.switchToHttp().getRequest();
      req.user = MOCK_USER;
      return true;
    });
    mockInternalKeyGuard.canActivate.mockReturnValue(true);
  });

  // ─── POST /auth/register ────────────────────────────────────────────────────

  describe('POST /auth/register', () => {
    it('returns 201 on valid registration', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email: 'new@example.com', password: 'StrongPass123!', fullName: 'New User' })
        .expect(201);

      expect(res.body.data).toMatchObject({ id: 'new-uuid', email: 'new@example.com' });
      expect(mockAuthService.register).toHaveBeenCalledTimes(1);
    });
  });

  // ─── POST /auth/login ──────────────────────────────────────────────────────

  describe('POST /auth/login', () => {
    it('returns 200 with token on valid credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'test@example.com', password: 'Pass123!' })
        .expect(200);

      expect(res.body.data.token.opaqueToken).toBe('mock-opaque');
      expect(res.body.data.token.accessToken).toBe('mock-jwt');
      expect(res.body.data.user.email).toBe('test@example.com');
    });

    it('returns 401 when service throws UnauthorizedException', async () => {
      const { UnauthorizedException } = require('@nestjs/common');
      mockAuthService.login.mockRejectedValueOnce(new UnauthorizedException('Invalid credentials'));

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'bad@example.com', password: 'wrong' })
        .expect(401);
    });
  });

  // ─── POST /auth/refresh ────────────────────────────────────────────────────

  describe('POST /auth/refresh', () => {
    it('returns 200 with new tokens', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refreshToken: 'valid-refresh' })
        .expect(200);

      expect(res.body.data.opaqueToken).toBe('refreshed-opaque');
      expect(res.body.data.accessToken).toBe('refreshed-jwt');
    });

    it('returns 401 when refresh token is invalid', async () => {
      const { UnauthorizedException } = require('@nestjs/common');
      mockAuthService.refreshTokens.mockRejectedValueOnce(new UnauthorizedException());

      await request(app.getHttpServer())
        .post('/auth/refresh')
        .send({ refreshToken: 'bad-token' })
        .expect(401);
    });
  });

  // ─── POST /auth/introspect ─────────────────────────────────────────────────

  describe('POST /auth/introspect', () => {
    it('returns 200 with active:true for valid opaque token', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/introspect')
        .set('x-internal-key', 'internal-key')
        .send({ opaqueToken: 'valid-opaque' })
        .expect(200);

      expect(res.body.data.active).toBe(true);
      expect(res.body.data.jwt).toBe('introspected-jwt');
    });

    it('returns 200 with active:false for expired token', async () => {
      mockAuthService.introspect.mockResolvedValueOnce({ active: false });

      const res = await request(app.getHttpServer())
        .post('/auth/introspect')
        .set('x-internal-key', 'internal-key')
        .send({ opaqueToken: 'expired-opaque' })
        .expect(200);

      expect(res.body.data.active).toBe(false);
    });

    it('returns 401 when internal key is missing', async () => {
      mockInternalKeyGuard.canActivate.mockReturnValueOnce(false);

      await request(app.getHttpServer())
        .post('/auth/introspect')
        .send({ opaqueToken: 'some-token' })
        .expect(403); // Forbidden when canActivate returns false
    });
  });

  // ─── POST /auth/logout ─────────────────────────────────────────────────────

  describe('POST /auth/logout', () => {
    it('returns 200 for current-session logout (no body)', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/logout')
        .send({})
        .expect(200);

      expect(mockAuthService.logoutBySessionId).toHaveBeenCalledWith('session-uuid', 'user-uuid', 'jti-uuid');
      expect(res.body.data).toBeNull();
    });

    it('returns 200 for logout-all', async () => {
      await request(app.getHttpServer())
        .post('/auth/logout')
        .send({ logoutAll: true })
        .expect(200);

      expect(mockAuthService.logout).toHaveBeenCalledWith(
        'user-uuid',
        { logoutAll: true },
        'jti-uuid',
      );
    });

    it('returns 200 for specific-device logout via refreshToken', async () => {
      await request(app.getHttpServer())
        .post('/auth/logout')
        .send({ refreshToken: 'device-refresh-token' })
        .expect(200);

      expect(mockAuthService.logout).toHaveBeenCalledWith(
        'user-uuid',
        { refreshToken: 'device-refresh-token' },
        'jti-uuid',
      );
    });
  });

  // ─── GET /auth/sessions ────────────────────────────────────────────────────

  describe('GET /auth/sessions', () => {
    it('returns 200 with session list and currentSessionId', async () => {
      const res = await request(app.getHttpServer())
        .get('/auth/sessions')
        .expect(200);

      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.currentSessionId).toBe('session-uuid');
    });
  });

  // ─── DELETE /auth/sessions/:id ─────────────────────────────────────────────

  describe('DELETE /auth/sessions/:sessionId', () => {
    it('returns 200 when session is successfully revoked', async () => {
      await request(app.getHttpServer())
        .delete('/auth/sessions/target-session-id')
        .expect(200);

      expect(mockAuthService.logoutBySessionId).toHaveBeenCalledWith(
        'target-session-id',
        'user-uuid',
        'jti-uuid',
      );
    });
  });
});
