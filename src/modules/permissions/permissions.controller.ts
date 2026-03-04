import {
  Controller, Get, Post, Delete,
  Body, Param, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PermissionsService } from './permissions.service';
import { CreatePermissionDto } from './dto/permission.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { ApiResponse } from '../../common/response/api-response';
import { __ } from '../../common/helpers/translate.helper';

@ApiTags('Permissions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Post()
  @RequirePermissions('permission:create')
  @ApiOperation({ summary: 'Create a new permission' })
  async create(@Body() dto: CreatePermissionDto) {
    const data = await this.permissionsService.create(dto);
    return ApiResponse.created(__('permission.created'), data);
  }

  @Get()
  @RequirePermissions('permission:read')
  @ApiOperation({ summary: 'List all permissions' })
  async findAll() {
    const data = await this.permissionsService.findAll();
    return ApiResponse.ok(__('permission.listRetrieved'), data);
  }

  @Delete(':id')
  @RequirePermissions('permission:delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a permission' })
  async remove(@Param('id') id: string) {
    await this.permissionsService.remove(id);
    return ApiResponse.ok(__('permission.deleted'), null);
  }
}
