/**
 * Unit tests for AuthController
 * ─────────────────────────────────────────────────────────────────────────────
 * AuthService is mocked. We only test the controller's request/response
 * transformation logic and decorator-driven branching.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ApiResponse } from '../../common/response/api-response';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';

// ─── Mock helpers ─────────────────────────────────────────────────────────────

const mockLoginResponse = {
  user: {
    id: 'user-uuid',
    email: 'test@example.com',
    fullName: 'Test User',
    roles: [],
  },
  token: {
    opaqueToken: 'opaque',
    accessToken: 'jwt',
    refreshToken: 'refresh',
    expiresAt: '2026-01-01 00:00:00',
  },
};

const mockCurrentUser = {
  id: 'user-uuid',
  email: 'test@example.com',
  sessionId: 'session-uuid',
  jti: 'jti-uuid',
};

// ─── Mock AuthService ─────────────────────────────────────────────────────────

let mockAuthService: jest.Mocked<Partial<AuthService>>;

beforeEach(() => {
  mockAuthService = {
    register: jest.fn(),
    login: jest.fn(),
    refreshTokens: jest.fn(),
    introspect: jest.fn(),
    logout: jest.fn(),
    logoutBySessionId: jest.fn(),
    getActiveSessions: jest.fn(),
  };
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('internal-key') },
        },
        // Provide guards so NestJS DI can instantiate them before we override
        InternalApiKeyGuard,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: jest.fn().mockImplementation((ctx) => {
          const req = ctx.switchToHttp().getRequest();
          req.user = mockCurrentUser;
          return true;
        }),
      })
      .overrideGuard(InternalApiKeyGuard)
      .useValue({ canActivate: jest.fn().mockReturnValue(true) })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  // ─── register ──────────────────────────────────────────────────────────────

  describe('register', () => {
    it('calls authService.register and wraps result in ApiResponse.created', async () => {
      const dto = { email: 'new@example.com', password: 'Pass123!' } as any;
      const created = { id: 'new-uuid', email: 'new@example.com' };
      mockAuthService.register!.mockResolvedValue(created as any);

      const result = await controller.register(dto);

      expect(mockAuthService.register).toHaveBeenCalledWith(dto);
      expect(result).toMatchObject(ApiResponse.created(expect.any(String), created));
    });
  });

  // ─── login ─────────────────────────────────────────────────────────────────

  describe('login', () => {
    it('calls authService.login with DTO and IP, returns ApiResponse.ok', async () => {
      const dto = { email: 'test@example.com', password: 'Pass123!' } as any;
      mockAuthService.login!.mockResolvedValue(mockLoginResponse as any);

      const result = await controller.login(dto, '127.0.0.1');

      expect(mockAuthService.login).toHaveBeenCalledWith(dto, '127.0.0.1');
      expect(result.data).toEqual(mockLoginResponse);
    });
  });

  // ─── refresh ───────────────────────────────────────────────────────────────

  describe('refresh', () => {
    it('calls authService.refreshTokens and returns ApiResponse.ok', async () => {
      const dto = { refreshToken: 'refresh-uuid' };
      const tokens = { opaqueToken: 'new-opaque', accessToken: 'new-jwt', refreshToken: 'new-refresh', expiresIn: 900 };
      mockAuthService.refreshTokens!.mockResolvedValue(tokens);

      const result = await controller.refresh(dto);

      expect(mockAuthService.refreshTokens).toHaveBeenCalledWith(dto);
      expect(result.data).toEqual(tokens);
    });
  });

  // ─── introspect ────────────────────────────────────────────────────────────

  describe('introspect', () => {
    it('returns active:true result', async () => {
      const dto = { opaqueToken: 'valid-opaque' };
      mockAuthService.introspect!.mockResolvedValue({ active: true, jwt: 'signed-jwt' });

      const result = await controller.introspect(dto);

      expect(mockAuthService.introspect).toHaveBeenCalledWith('valid-opaque');
      expect(result.data).toEqual({ active: true, jwt: 'signed-jwt' });
    });

    it('returns active:false result', async () => {
      const dto = { opaqueToken: 'bad-opaque' };
      mockAuthService.introspect!.mockResolvedValue({ active: false });

      const result = await controller.introspect(dto);

      expect(result.data).toEqual({ active: false });
    });
  });

  // ─── logout ────────────────────────────────────────────────────────────────

  describe('logout', () => {
    it('calls logoutBySessionId when no refreshToken and no logoutAll', async () => {
      const dto = {};
      mockAuthService.logoutBySessionId!.mockResolvedValue(undefined);

      await controller.logout(mockCurrentUser, dto as any);

      expect(mockAuthService.logoutBySessionId).toHaveBeenCalledWith(
        'session-uuid',
        'user-uuid',
        'jti-uuid',
      );
    });

    it('calls logout with logoutAll:true', async () => {
      const dto = { logoutAll: true };
      mockAuthService.logout!.mockResolvedValue(undefined);

      const result = await controller.logout(mockCurrentUser, dto as any);

      expect(mockAuthService.logout).toHaveBeenCalledWith('user-uuid', dto, 'jti-uuid');
      expect(result.data).toBeNull();
    });

    it('calls logout with refreshToken for specific device', async () => {
      const dto = { refreshToken: 'specific-refresh' };
      mockAuthService.logout!.mockResolvedValue(undefined);

      await controller.logout(mockCurrentUser, dto as any);

      expect(mockAuthService.logout).toHaveBeenCalledWith('user-uuid', dto, 'jti-uuid');
    });
  });

  // ─── getSessions ───────────────────────────────────────────────────────────

  describe('getSessions', () => {
    it('returns active sessions with currentSessionId', async () => {
      const sessions = [{ id: 'session-uuid', deviceInfo: 'Chrome', ipAddress: '127.0.0.1' }];
      mockAuthService.getActiveSessions!.mockResolvedValue(sessions as any);

      const result = await controller.getSessions(mockCurrentUser);

      expect(mockAuthService.getActiveSessions).toHaveBeenCalledWith('user-uuid');
      expect(result.data).toEqual({ items: sessions, currentSessionId: 'session-uuid' });
    });
  });

  // ─── revokeSession ─────────────────────────────────────────────────────────

  describe('revokeSession', () => {
    it('calls logoutBySessionId for the target session', async () => {
      mockAuthService.logoutBySessionId!.mockResolvedValue(undefined);

      await controller.revokeSession(mockCurrentUser, 'target-session-id');

      expect(mockAuthService.logoutBySessionId).toHaveBeenCalledWith(
        'target-session-id',
        'user-uuid',
        'jti-uuid',
      );
    });
  });
});
