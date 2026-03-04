import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permission } from './entities/permission.entity';
import { CreatePermissionDto } from './dto/permission.dto';
import { ApiResponse } from '../../common/response/api-response';
import { __ } from '../../common/helpers/translate.helper';

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permission)
    private readonly repo: Repository<Permission>,
  ) {}

  async create(dto: CreatePermissionDto): Promise<Permission> {
    const name = `${dto.resource}:${dto.action}`;
    const exists = await this.repo.findOne({ where: { name } });
    if (exists) throw new ConflictException(__('permission.alreadyExists'));
    return this.repo.save(this.repo.create({ ...dto, name }));
  }

  async findAll(): Promise<Permission[]> {
    return this.repo.find({ order: { resource: 'ASC', action: 'ASC' } });
  }

  async findById(id: string): Promise<Permission> {
    const p = await this.repo.findOne({ where: { id } });
    if (!p) throw new NotFoundException(__('permission.notFound'));
    return p;
  }

  async remove(id: string): Promise<void> {
    const p = await this.findById(id);
    await this.repo.remove(p);
  }
}
