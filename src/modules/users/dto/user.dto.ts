import {
  IsEmail, IsString, IsNotEmpty, IsOptional,
  MinLength, MaxLength, IsArray, IsUUID,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { i18nValidationMessage } from 'nestjs-i18n';

export class CreateUserDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail({}, { message: i18nValidationMessage('validation.email.invalid') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.email.required') })
  email: string;

  @ApiProperty({ example: 'StrongPass123', minLength: 8 })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.password.required') })
  @MinLength(8, { message: i18nValidationMessage('validation.password.minLength') })
  @MaxLength(50, { message: i18nValidationMessage('validation.password.maxLength') })
  password: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.fullName.required') })
  @MaxLength(100, { message: i18nValidationMessage('validation.fullName.maxLength') })
  fullName: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Nguyen Van B' })
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: i18nValidationMessage('validation.fullName.maxLength') })
  fullName?: string;
}

export class AssignRolesDto {
  @ApiProperty({ type: [String], description: 'Role UUIDs' })
  @IsArray({ message: i18nValidationMessage('validation.roleIds.isArray') })
  @IsUUID('4', { each: true, message: i18nValidationMessage('validation.roleIds.isUuid') })
  roleIds: string[];
}
