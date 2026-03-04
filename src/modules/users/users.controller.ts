import {
  Controller, Get, Put, Body, UseGuards,
  Param, Query, HttpStatus,
} from '@nestjs/common';
import {
  ApiTags, ApiBearerAuth, ApiOperation, ApiQuery,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateUserDto, AssignRolesDto } from './dto/user.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { ApiResponse, buildPagination } from '../../common/response/api-response';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { __ } from '../../common/helpers/translate.helper';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile' })
  async getProfile(@CurrentUser() user: any) {
    const data = await this.usersService.findById(user.id);
    const { password, sessions, ...result } = data as any;
    return ApiResponse.ok(__('user.profileRetrieved'), result);
  }

  @Put('me')
  @ApiOperation({ summary: 'Update current user profile' })
  async updateProfile(@CurrentUser() user: any, @Body() dto: UpdateUserDto) {
    const data = await this.usersService.update(user.id, dto);
    const { password, sessions, ...result } = data as any;
    return ApiResponse.ok(__('user.profileUpdated'), result);
  }

  @Get()
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'List all users (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async findAll(@Query() query: PaginationDto) {
    const { page = 1, limit = 10 } = query;
    const { items, total } = await this.usersService.findAll(page, limit);
    const safeItems = items.map(({ password, sessions, ...u }: any) => u);
    return ApiResponse.paginated(__('user.listRetrieved'), safeItems, buildPagination(total, page, limit));
  }

  @Get(':id')
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'Get user by ID' })
  async findOne(@Param('id') id: string) {
    const data = await this.usersService.findById(id);
    const { password, sessions, ...result } = data as any;
    return ApiResponse.ok(__('user.profileRetrieved'), result);
  }

  @Put(':id/roles')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Assign roles to user (replaces existing roles)' })
  async assignRoles(@Param('id') id: string, @Body() dto: AssignRolesDto) {
    const data = await this.usersService.assignRoles(id, dto.roleIds);
    const { password, sessions, ...result } = data as any;
    return ApiResponse.ok(__('user.rolesAssigned'), result);
  }
}
