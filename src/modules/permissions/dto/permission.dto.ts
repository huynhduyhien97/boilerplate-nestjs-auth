import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { i18nValidationMessage } from 'nestjs-i18n';

export class CreatePermissionDto {
  @ApiProperty({ example: 'user', description: 'Resource name' })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.resource.required') })
  resource: string;

  @ApiProperty({ example: 'read', description: 'Action: read | create | update | delete' })
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('validation.action.required') })
  action: string;

  @ApiPropertyOptional({ example: 'Allow reading user data' })
  @IsOptional()
  @IsString()
  description?: string;
}
