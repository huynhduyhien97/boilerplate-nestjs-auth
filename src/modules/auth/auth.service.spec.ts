/**
 * Unit tests for AuthService
 * ─────────────────────────────────────────────────────────────────────────────
 * All external dependencies (DB, Redis, JWT, bcrypt …) are mocked so that
 * these tests run fast without any infrastructure.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UnauthorizedException, ForbiddenException } from '@nestjs/common';

import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { RedisService } from '../../redis/redis.service';
import { JwtService } from '@nestjs/jwt';
import { UserSession } from './entities/user-session.entity';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Bare minimum User-like object returned by UsersService */
function makeUser(overrides: Partial<any> = {}) {
  return {
    id: 'user-uuid',
    email: 'test@example.com',
    fullName: 'Test User',
    isActive: true,
    roleNames: ['user'],
    allPermissions: ['posts:read'],
    roles: [
      {
        name: 'user',
        description: 'Regular user',
        permissions: [{ name: 'posts:read', resource: 'posts', action: 'read', description: '' }],
      },
    ],
    comparePassword: jest.fn().mockResolvedValue(true),
    ...overrides,
  };
}

/** Bare minimum UserSession-like object */
function makeSession(overrides: Partial<any> = {}) {
  return {
    id: 'session-uuid',
    userId: 'user-uuid',
    opaqueToken: 'opaque-token',
    refreshTokenHash: '$2b$10$hashedrefresh',
    deviceInfo: 'Test Device',
    ipAddress: '127.0.0.1',
    expiresAt: new Date(Date.now() + 86400_000), // +1 day
    isActive: true,
    isExpired: false,
    createdAt: new Date(),
    ...overrides,
  };
}

// ─── Mock factory ─────────────────────────────────────────────────────────────

function createMockRepo() {
  return {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    remove: jest.fn(),
    delete: jest.fn(),
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;
  let usersService: jest.Mocked<UsersService>;
  let jwtService: jest.Mocked<JwtService>;
  let redisService: jest.Mocked<RedisService>;
  let sessionRepo: ReturnType<typeof createMockRepo>;

  beforeEach(async () => {
    sessionRepo = createMockRepo();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: {
            findByEmail: jest.fn(),
            findById: jest.fn(),
            create: jest.fn(),
          } as Partial<UsersService>,
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('signed-jwt'),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const map: Record<string, any> = {
                'jwt.maxDevicesPerUser': 2,
                'jwt.accessExpiresIn': '15m',
                'jwt.refreshExpiresIn': '7d',
              };
              return map[key];
            }),
          },
        },
        {
          provide: RedisService,
          useValue: {
            cachePhantomToken: jest.fn(),
            getPhantomJwt: jest.fn(),
            invalidatePhantomToken: jest.fn(),
            blacklistJwt: jest.fn(),
            isBlacklisted: jest.fn(),
            invalidatePermissions: jest.fn(),
          } as Partial<RedisService>,
        },
        {
          provide: getRepositoryToken(UserSession),
          useValue: sessionRepo,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get(UsersService);
    jwtService = module.get(JwtService);
    redisService = module.get(RedisService);
  });

  // ─── register ──────────────────────────────────────────────────────────────

  describe('register', () => {
    it('creates a new user and strips sensitive fields', async () => {
      const mockUser = { ...makeUser(), password: 'hashed', sessions: [] };
      usersService.create.mockResolvedValue(mockUser as any);

      const result = await service.register({ email: 'test@example.com', password: 'Pass123!' } as any);

      expect(usersService.create).toHaveBeenCalledTimes(1);
      expect(result).not.toHaveProperty('password');
      expect(result).not.toHaveProperty('sessions');
      expect(result.email).toBe('test@example.com');
    });
  });

  // ─── login ─────────────────────────────────────────────────────────────────

  describe('login', () => {
    const loginDto = { email: 'test@example.com', password: 'Pass123!' };

    beforeEach(() => {
      // Default: no existing sessions
      sessionRepo.find.mockResolvedValue([]);
      sessionRepo.create.mockReturnValue({});
      sessionRepo.save.mockResolvedValue({});
      redisService.cachePhantomToken.mockResolvedValue(undefined);
    });

    it('returns LoginResponse with user + token on valid credentials', async () => {
      const user = makeUser();
      usersService.findByEmail.mockResolvedValue(user as any);
      usersService.findById.mockResolvedValue(user as any);

      const result = await service.login(loginDto, '127.0.0.1');

      expect(user.comparePassword).toHaveBeenCalledWith('Pass123!');
      expect(result.user.id).toBe('user-uuid');
      expect(result.user.email).toBe('test@example.com');
      expect(result.token.opaqueToken).toBeDefined();
      expect(result.token.accessToken).toBe('signed-jwt');
      expect(result.token.refreshToken).toBeDefined();
      expect(result.token.expiresAt).toBeDefined();
    });

    it('throws UnauthorizedException when user not found', async () => {
      usersService.findByEmail.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when password does not match', async () => {
      const user = makeUser({ comparePassword: jest.fn().mockResolvedValue(false) });
      usersService.findByEmail.mockResolvedValue(user as any);

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('throws ForbiddenException when account is deactivated', async () => {
      const user = makeUser({ isActive: false });
      usersService.findByEmail.mockResolvedValue(user as any);

      await expect(service.login(loginDto)).rejects.toThrow(ForbiddenException);
    });

    it('evicts oldest session when device limit is reached', async () => {
      const user = makeUser();
      usersService.findByEmail.mockResolvedValue(user as any);
      usersService.findById.mockResolvedValue(user as any);

      // Simulate 2 existing active sessions (= maxDevices limit)
      const s1 = makeSession({ id: 's1', createdAt: new Date('2024-01-01') });
      const s2 = makeSession({ id: 's2', createdAt: new Date('2024-01-02') });
      sessionRepo.find.mockResolvedValueOnce([s1, s2]); // enforceDeviceLimit call
      sessionRepo.remove.mockResolvedValue({});
      sessionRepo.create.mockReturnValue({});
      sessionRepo.save.mockResolvedValue({});

      await service.login(loginDto, '127.0.0.1');

      // oldest session should have been evicted
      expect(sessionRepo.remove).toHaveBeenCalledWith(s1);
    });
  });

  // ─── introspect ────────────────────────────────────────────────────────────

  describe('introspect', () => {
    it('returns active:true from Redis cache if available', async () => {
      redisService.getPhantomJwt.mockResolvedValue('cached-jwt');

      const result = await service.introspect('opaque-token');

      expect(result).toEqual({ active: true, jwt: 'cached-jwt' });
      expect(sessionRepo.findOne).not.toHaveBeenCalled();
    });

    it('returns active:false when no session found in DB', async () => {
      redisService.getPhantomJwt.mockResolvedValue(null);
      sessionRepo.findOne.mockResolvedValue(null);

      const result = await service.introspect('bad-token');

      expect(result).toEqual({ active: false });
    });

    it('returns active:false and removes expired session', async () => {
      redisService.getPhantomJwt.mockResolvedValue(null);
      const expiredSession = makeSession({ isExpired: true });
      sessionRepo.findOne.mockResolvedValue(expiredSession);

      const result = await service.introspect('expired-token');

      expect(result).toEqual({ active: false });
      expect(sessionRepo.remove).toHaveBeenCalledWith(expiredSession);
    });

    it('re-caches and returns active:true for a valid session', async () => {
      redisService.getPhantomJwt.mockResolvedValue(null);
      const session = makeSession();
      sessionRepo.findOne.mockResolvedValue(session);
      const user = makeUser();
      usersService.findById.mockResolvedValue(user as any);

      const result = await service.introspect('opaque-token');

      expect(result.active).toBe(true);
      expect(result.jwt).toBe('signed-jwt');
      expect(redisService.cachePhantomToken).toHaveBeenCalled();
    });
  });

  // ─── refreshTokens ─────────────────────────────────────────────────────────

  describe('refreshTokens', () => {
    it('throws UnauthorizedException when no sessions match refresh token', async () => {
      sessionRepo.find.mockResolvedValue([]);

      await expect(service.refreshTokens({ refreshToken: 'bad-token' })).rejects.toThrow(UnauthorizedException);
    });

    it('returns new tokens on valid refresh token', async () => {
      const user = makeUser();
      // Use bcrypt.hash properly or just spy on bcrypt
      const bcrypt = require('bcrypt');
      const hash = await bcrypt.hash('valid-refresh-token', 10);

      const session = makeSession({ refreshTokenHash: hash });
      sessionRepo.find.mockResolvedValue([session]);
      sessionRepo.save.mockResolvedValue(session);
      usersService.findById.mockResolvedValue(user as any);
      redisService.invalidatePhantomToken.mockResolvedValue(undefined);
      redisService.cachePhantomToken.mockResolvedValue(undefined);

      const result = await service.refreshTokens({ refreshToken: 'valid-refresh-token' });

      expect(result.opaqueToken).toBeDefined();
      expect(result.accessToken).toBe('signed-jwt');
      expect(result.refreshToken).toBeDefined();
      expect(result.expiresIn).toBe(900); // 15m in seconds
    });
  });

  // ─── logout ────────────────────────────────────────────────────────────────

  describe('logoutBySessionId', () => {
    it('invalidates token and removes session', async () => {
      const session = makeSession();
      sessionRepo.findOne.mockResolvedValue(session);

      await service.logoutBySessionId('session-uuid', 'user-uuid', 'jti-uuid');

      expect(redisService.invalidatePhantomToken).toHaveBeenCalledWith('opaque-token');
      expect(redisService.blacklistJwt).toHaveBeenCalledWith('jti-uuid', 900);
      expect(sessionRepo.remove).toHaveBeenCalledWith(session);
    });

    it('does nothing when session not found', async () => {
      sessionRepo.findOne.mockResolvedValue(null);

      await service.logoutBySessionId('nonexistent', 'user-uuid');

      expect(redisService.invalidatePhantomToken).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('logoutAll: invalidates all sessions and deletes them', async () => {
      const sessions = [makeSession({ id: 's1' }), makeSession({ id: 's2', opaqueToken: 'opaque-2' })];
      sessionRepo.find.mockResolvedValue(sessions);
      sessionRepo.delete.mockResolvedValue({});

      await service.logout('user-uuid', { logoutAll: true }, 'jti-uuid');

      expect(redisService.invalidatePhantomToken).toHaveBeenCalledTimes(2);
      expect(sessionRepo.delete).toHaveBeenCalledWith({ userId: 'user-uuid' });
    });
  });

  // ─── getActiveSessions ─────────────────────────────────────────────────────

  describe('getActiveSessions', () => {
    it('returns non-expired sessions and removes expired ones', async () => {
      const valid = makeSession();
      const expired = makeSession({ id: 'exp', isExpired: true, expiresAt: new Date('2020-01-01') });
      sessionRepo.find.mockResolvedValue([valid, expired]);

      const result = await service.getActiveSessions('user-uuid');

      expect(sessionRepo.remove).toHaveBeenCalledWith([expired]);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('session-uuid');
    });
  });

  // ─── validateJwtPayload ────────────────────────────────────────────────────

  describe('validateJwtPayload', () => {
    const payload = {
      sub: 'user-uuid',
      email: 'test@example.com',
      sessionId: 'session-uuid',
      jti: 'jti-uuid',
      roles: ['user'],
      permissions: [],
    };

    it('returns null when JWT is blacklisted', async () => {
      redisService.isBlacklisted.mockResolvedValue(true);

      const result = await service.validateJwtPayload(payload);

      expect(result).toBeNull();
    });

    it('returns null when session not found', async () => {
      redisService.isBlacklisted.mockResolvedValue(false);
      sessionRepo.findOne.mockResolvedValue(null);

      const result = await service.validateJwtPayload(payload);

      expect(result).toBeNull();
    });

    it('returns user when payload is valid', async () => {
      redisService.isBlacklisted.mockResolvedValue(false);
      const session = makeSession();
      sessionRepo.findOne.mockResolvedValue(session);
      const user = makeUser();
      usersService.findById.mockResolvedValue(user as any);

      const result = await service.validateJwtPayload(payload);

      expect(result).toBeDefined();
      expect((result as any).id).toBe('user-uuid');
    });
  });
});
