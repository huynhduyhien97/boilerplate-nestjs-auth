import { IsEmail, IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { i18nValidationMessage } from 'nestjs-i18n';

export class LoginDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail({}, { message: i18nValidationMessage('validation.email.invalid') })
  email: string;

  @ApiProperty({ example: 'StrongPass123' })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.password.required') })
  password: string;

  @ApiPropertyOptional({ example: 'Chrome on Windows 11' })
  @IsOptional()
  @IsString({ message: i18nValidationMessage('validation.deviceInfo.isString') })
  deviceInfo?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.refreshToken.required') })
  refreshToken: string;
}

export class LogoutDto {
  @ApiPropertyOptional({ description: 'Refresh token of specific device to logout' })
  @IsOptional()
  @IsString()
  refreshToken?: string;

  @ApiPropertyOptional({ description: 'true = logout from all devices' })
  @IsOptional()
  @IsBoolean()
  logoutAll?: boolean;
}

export class IntrospectDto {
  @ApiProperty({ description: 'Opaque token to exchange for JWT (Gateway use only)' })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.opaqueToken.required') })
  opaqueToken: string;
}
