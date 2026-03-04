import { IsString, IsNotEmpty, IsOptional, IsArray, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { i18nValidationMessage } from 'nestjs-i18n';

export class CreateRoleDto {
  @ApiProperty({ example: 'editor' })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.name.required') })
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [String], description: 'Permission UUIDs' })
  @IsOptional()
  @IsArray({ message: i18nValidationMessage('validation.permissionIds.isArray') })
  @IsUUID('4', { each: true, message: i18nValidationMessage('validation.permissionIds.isUuid') })
  permissionIds?: string[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional({ example: 'editor' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray({ message: i18nValidationMessage('validation.permissionIds.isArray') })
  @IsUUID('4', { each: true, message: i18nValidationMessage('validation.permissionIds.isUuid') })
  permissionIds?: string[];
}
