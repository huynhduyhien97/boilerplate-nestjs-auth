import {
  Controller, Get, Post, Put, Delete,
  Body, Param, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { ApiResponse } from '../../common/response/api-response';
import { __ } from '../../common/helpers/translate.helper';

@ApiTags('Roles')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @RequirePermissions('role:create')
  @ApiOperation({ summary: 'Create a new role' })
  async create(@Body() dto: CreateRoleDto) {
    const data = await this.rolesService.create(dto);
    return ApiResponse.created(__('role.created'), data);
  }

  @Get()
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'List all roles' })
  async findAll() {
    const data = await this.rolesService.findAll();
    return ApiResponse.ok(__('role.listRetrieved'), data);
  }

  @Get(':id')
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'Get role by ID' })
  async findOne(@Param('id') id: string) {
    const data = await this.rolesService.findById(id);
    return ApiResponse.ok(__('role.retrieved'), data);
  }

  @Put(':id')
  @RequirePermissions('role:update')
  @ApiOperation({ summary: 'Update role and its permissions' })
  async update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    const data = await this.rolesService.update(id, dto);
    return ApiResponse.ok(__('role.updated'), data);
  }

  @Delete(':id')
  @RequirePermissions('role:delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a role' })
  async remove(@Param('id') id: string) {
    await this.rolesService.remove(id);
    return ApiResponse.ok(__('role.deleted'), null);
  }
}
