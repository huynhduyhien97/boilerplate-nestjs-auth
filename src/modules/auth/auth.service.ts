import {
  Injectable, UnauthorizedException, ForbiddenException, Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { UsersService } from '../users/users.service';
import { RedisService } from '../../redis/redis.service';
import { UserSession } from './entities/user-session.entity';
import { LoginDto, LogoutDto, RefreshTokenDto } from './dto/auth.dto';
import { CreateUserDto } from '../users/dto/user.dto';
import { AuthTokens, IntrospectResult, JwtPayload } from './interfaces/token.interface';
import { __ } from '../../common/helpers/translate.helper';
import {LoginResponse} from './interfaces/auth.interface';
import * as dayjs from 'dayjs';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly maxDevices: number;
  private readonly accessTtlSeconds: number;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    @InjectRepository(UserSession)
    private readonly sessionRepo: Repository<UserSession>,
  ) {
    this.maxDevices = this.configService.get<number>('jwt.maxDevicesPerUser');

    const expiresIn = this.configService.get<string>('jwt.accessExpiresIn');
    const match = expiresIn.match(/^(\d+)m$/);
    this.accessTtlSeconds = match ? parseInt(match[1]) * 60 : 900;
  }

  // ─── Register ─────────────────────────────────────────────────────────────

  async register(dto: CreateUserDto) {
    const user = await this.usersService.create(dto);
    const { password, sessions, ...result } = user as any;
    return result;
  }

  // ─── Login ────────────────────────────────────────────────────────────────

  async login(dto: LoginDto, ipAddress?: string): Promise<LoginResponse> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user || !(await user.comparePassword(dto.password))) {
      throw new UnauthorizedException(__('auth.invalidCredentials'));
    }
    if (!user.isActive) throw new ForbiddenException(__('auth.accountDeactivated'));

    await this.enforceDeviceLimit(user.id);

    const sessionId = uuidv4();
    const opaqueToken = uuidv4();
    const refreshToken = uuidv4();
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);

    await this.sessionRepo.save(
      this.sessionRepo.create({
        id: sessionId,
        userId: user.id,
        opaqueToken,
        refreshTokenHash,
        deviceInfo: dto.deviceInfo || 'Unknown Device',
        ipAddress,
        expiresAt: this.getRefreshExpiry(),
        isActive: true,
      }),
    );

    const jwt = await this.buildJwt(user.id, user.email, sessionId);
    await this.redisService.cachePhantomToken(opaqueToken, jwt, this.accessTtlSeconds);

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roles: user.roles.map((role) => {
          return {
            name: role.name,
            description: role.description,
            permissions: role.permissions.map((permission) => {
              return {
                name: permission.name,
                resource: permission.resource,
                action: permission.action,
                description: permission.description,
              };
            }),
          };
        }),
      },
      token: {
        opaqueToken,
        accessToken: jwt,
        refreshToken,
        expiresAt: dayjs().add(this.accessTtlSeconds, 'second').format('YYYY-MM-DD HH:mm:ss'),
      }
    };
  }

  // ─── Phantom Token Introspection ──────────────────────────────────────────

  async introspect(opaqueToken: string): Promise<IntrospectResult> {
    const cached = await this.redisService.getPhantomJwt(opaqueToken);
    if (cached) return { active: true, jwt: cached };

    const session = await this.sessionRepo.findOne({
      where: { opaqueToken, isActive: true },
    });

    if (!session || session.isExpired) {
      if (session) await this.sessionRepo.remove(session);
      return { active: false };
    }

    const user = await this.usersService.findById(session.userId);
    if (!user || !user.isActive) return { active: false };

    const jwt = await this.buildJwt(user.id, user.email, session.id);
    await this.redisService.cachePhantomToken(opaqueToken, jwt, this.accessTtlSeconds);
    return { active: true, jwt };
  }

  // ─── Refresh ──────────────────────────────────────────────────────────────

  async refreshTokens(dto: RefreshTokenDto): Promise<AuthTokens> {
    // Find all active sessions then compare hash (max N sessions per user)
    const sessions = await this.sessionRepo.find({ where: { isActive: true } });
    let matched: UserSession | null = null;
    for (const s of sessions) {
      if (await bcrypt.compare(dto.refreshToken, s.refreshTokenHash)) {
        matched = s;
        break;
      }
    }

    if (!matched || matched.isExpired) {
      if (matched) await this.sessionRepo.remove(matched);
      throw new UnauthorizedException(__('auth.tokenInvalid'));
    }

    const user = await this.usersService.findById(matched.userId);
    if (!user || !user.isActive) throw new ForbiddenException(__('auth.accountDeactivated'));

    const newOpaque = uuidv4();
    const newRefresh = uuidv4();

    await this.redisService.invalidatePhantomToken(matched.opaqueToken);

    matched.opaqueToken = newOpaque;
    matched.refreshTokenHash = await bcrypt.hash(newRefresh, 10);
    matched.expiresAt = this.getRefreshExpiry();
    await this.sessionRepo.save(matched);

    const jwt = await this.buildJwt(user.id, user.email, matched.id);
    await this.redisService.cachePhantomToken(newOpaque, jwt, this.accessTtlSeconds);

    return { 
      opaqueToken: newOpaque,
      accessToken: jwt,
      refreshToken: newRefresh,
      expiresIn: this.accessTtlSeconds
    };
  }

  // ─── Logout ───────────────────────────────────────────────────────────────

  async logoutBySessionId(sessionId: string, userId: string, jti?: string) {
    const session = await this.sessionRepo.findOne({ where: { id: sessionId, userId } });
    if (session) {
      await this.redisService.invalidatePhantomToken(session.opaqueToken);
      if (jti) await this.redisService.blacklistJwt(jti, this.accessTtlSeconds);
      await this.sessionRepo.remove(session);
    }
  }

  async logout(userId: string, dto: LogoutDto, jti?: string) {
    if (dto.logoutAll) {
      const sessions = await this.sessionRepo.find({ where: { userId } });
      for (const s of sessions) await this.redisService.invalidatePhantomToken(s.opaqueToken);
      if (jti) await this.redisService.blacklistJwt(jti, this.accessTtlSeconds);
      await this.sessionRepo.delete({ userId });
      return;
    }
    if (dto.refreshToken) {
      const sessions = await this.sessionRepo.find({ where: { userId } });
      for (const s of sessions) {
        if (await bcrypt.compare(dto.refreshToken, s.refreshTokenHash)) {
          await this.redisService.invalidatePhantomToken(s.opaqueToken);
          await this.sessionRepo.remove(s);
          break;
        }
      }
      if (jti) await this.redisService.blacklistJwt(jti, this.accessTtlSeconds);
    }
  }

  // ─── Sessions ─────────────────────────────────────────────────────────────

  async getActiveSessions(userId: string) {
    const sessions = await this.sessionRepo.find({
      where: { userId, isActive: true },
      order: { createdAt: 'DESC' },
    });
    const expired = sessions.filter((s) => s.isExpired);
    if (expired.length) {
      for (const s of expired) await this.redisService.invalidatePhantomToken(s.opaqueToken);
      await this.sessionRepo.remove(expired);
    }
    return sessions.filter((s) => !s.isExpired).map(({ id, deviceInfo, ipAddress, createdAt, expiresAt }) => ({
      id, deviceInfo, ipAddress, createdAt, expiresAt,
    }));
  }

  // ─── JWT Validate ─────────────────────────────────────────────────────────

  async validateJwtPayload(payload: JwtPayload) {
    if (await this.redisService.isBlacklisted(payload.jti)) return null;
    const session = await this.sessionRepo.findOne({
      where: { id: payload.sessionId, userId: payload.sub, isActive: true },
    });
    if (!session || session.isExpired) return null;
    return this.usersService.findById(payload.sub);
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  private async buildJwt(userId: string, email: string, sessionId: string): Promise<string> {
    const user = await this.usersService.findById(userId);
    const payload: JwtPayload = {
      sub: userId,
      email,
      sessionId,
      jti: uuidv4(),
      roles: user.roleNames,
      permissions: user.allPermissions,
    };
    return this.jwtService.sign(payload);
  }

  private async enforceDeviceLimit(userId: string) {
    const sessions = await this.sessionRepo.find({
      where: { userId, isActive: true },
      order: { createdAt: 'ASC' },
    });
    const now = new Date();
    const expired = sessions.filter((s) => s.expiresAt < now);
    if (expired.length) {
      for (const s of expired) await this.redisService.invalidatePhantomToken(s.opaqueToken);
      await this.sessionRepo.remove(expired);
    }
    const valid = sessions.filter((s) => s.expiresAt >= now);
    if (valid.length >= this.maxDevices) {
      const oldest = valid[0];
      await this.redisService.invalidatePhantomToken(oldest.opaqueToken);
      await this.sessionRepo.remove(oldest);
      this.logger.warn(`Device limit reached for user ${userId} — oldest session evicted`);
    }
  }

  private getRefreshExpiry(): Date {
    const raw = this.configService.get<string>('jwt.refreshExpiresIn');
    const days = parseInt(raw.replace('d', ''), 10) || 7;
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d;
  }
}
