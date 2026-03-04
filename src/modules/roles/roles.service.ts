import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Role } from './entities/role.entity';
import { Permission } from '../permissions/entities/permission.entity';
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto';
import { __ } from '../../common/helpers/translate.helper';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(Permission)
    private readonly permRepo: Repository<Permission>,
  ) {}

  async create(dto: CreateRoleDto): Promise<Role> {
    const exists = await this.roleRepo.findOne({ where: { name: dto.name } });
    if (exists) throw new ConflictException(__('role.alreadyExists'));

    const permissions = dto.permissionIds?.length
      ? await this.permRepo.findBy({ id: In(dto.permissionIds) })
      : [];

    return this.roleRepo.save(this.roleRepo.create({ ...dto, permissions }));
  }

  async findAll(): Promise<Role[]> {
    return this.roleRepo.find({ relations: ['permissions'] });
  }

  async findById(id: string): Promise<Role> {
    const role = await this.roleRepo.findOne({ where: { id }, relations: ['permissions'] });
    if (!role) throw new NotFoundException(__('role.notFound'));
    return role;
  }

  async update(id: string, dto: UpdateRoleDto): Promise<Role> {
    const role = await this.findById(id);
    if (dto.name !== undefined) role.name = dto.name;
    if (dto.description !== undefined) role.description = dto.description;
    if (dto.permissionIds !== undefined) {
      role.permissions = dto.permissionIds.length
        ? await this.permRepo.findBy({ id: In(dto.permissionIds) })
        : [];
    }
    return this.roleRepo.save(role);
  }

  async remove(id: string): Promise<void> {
    const role = await this.findById(id);
    await this.roleRepo.remove(role);
  }

  async findByName(name: string): Promise<Role | null> {
    return this.roleRepo.findOne({ where: { name }, relations: ['permissions'] });
  }
}
