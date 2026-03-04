import {
  Controller, Post, Get, Delete, Body, UseGuards,
  Ip, HttpCode, HttpStatus, Param,
} from '@nestjs/common';
import {
  ApiTags, ApiOperation, ApiBearerAuth,
  ApiResponse as ApiRes, ApiHeader,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto, LogoutDto, RefreshTokenDto, IntrospectDto } from './dto/auth.dto';
import { CreateUserDto } from '../users/dto/user.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { ApiResponse } from '../../common/response/api-response';
import { __ } from '../../common/helpers/translate.helper';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register a new user account' })
  @ApiRes({ status: 201, description: 'User registered successfully' })
  async register(@Body() dto: CreateUserDto) {
    const data = await this.authService.register(dto);
    return ApiResponse.created(__('auth.registerSuccess'), data);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login — returns opaque token (Phantom Token Pattern)' })
  @ApiRes({ status: 200, description: 'Login successful, returns opaqueToken + refreshToken' })
  async login(@Body() dto: LoginDto, @Ip() ip: string) {
    const data = await this.authService.login(dto, ip);
    return ApiResponse.ok(__('auth.loginSuccess'), data);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh tokens using refresh token (token rotation)' })
  async refresh(@Body() dto: RefreshTokenDto) {
    const data = await this.authService.refreshTokens(dto);
    return ApiResponse.ok(__('auth.refreshSuccess'), data);
  }

  @UseGuards(InternalApiKeyGuard)
  @Post('introspect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '[INTERNAL] Exchange opaque token for JWT — Gateway use only',
    description: 'Protected by X-Internal-Key header. Never call from client-side.',
  })
  @ApiHeader({ name: 'x-internal-key', description: 'Internal API key' })
  async introspect(@Body() dto: IntrospectDto) {
    const result = await this.authService.introspect(dto.opaqueToken);
    return ApiResponse.ok(__('auth.introspectSuccess'), result);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Logout',
    description: 'Body empty → current session | logoutAll:true → all devices | refreshToken → specific device',
  })
  async logout(@CurrentUser() user: any, @Body() dto: LogoutDto) {
    if (!dto.refreshToken && !dto.logoutAll) {
      await this.authService.logoutBySessionId(user.sessionId, user.id, user.jti);
      return ApiResponse.ok(__('auth.logoutSuccess'), null);
    }
    await this.authService.logout(user.id, dto, user.jti);
    const msg = dto.logoutAll ? __('auth.logoutAllSuccess') : __('auth.logoutSuccess');
    return ApiResponse.ok(msg, null);
  }

  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all active sessions for current user' })
  async getSessions(@CurrentUser() user: any) {
    const items = await this.authService.getActiveSessions(user.id);
    return ApiResponse.ok(__('auth.sessionsRetrieved'), {
      items,
      currentSessionId: user.sessionId,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:sessionId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific session by ID' })
  async revokeSession(@CurrentUser() user: any, @Param('sessionId') sessionId: string) {
    await this.authService.logoutBySessionId(sessionId, user.id, user.jti);
    return ApiResponse.ok(__('auth.sessionRevoked'), null);
  }
}
