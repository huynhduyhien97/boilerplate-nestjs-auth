import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Permission } from '../modules/permissions/entities/permission.entity';
import { Role } from '../modules/roles/entities/role.entity';
import { User } from '../modules/users/entities/user.entity';

interface PermDef { resource: string; action: string; description?: string }

const PERMISSION_DEFS: PermDef[] = [
  { resource: 'user', action: 'read', description: 'View users' },
  { resource: 'user', action: 'create', description: 'Create users' },
  { resource: 'user', action: 'update', description: 'Update users' },
  { resource: 'user', action: 'delete', description: 'Delete users' },
  { resource: 'role', action: 'read', description: 'View roles' },
  { resource: 'role', action: 'create', description: 'Create roles' },
  { resource: 'role', action: 'update', description: 'Update roles' },
  { resource: 'role', action: 'delete', description: 'Delete roles' },
  { resource: 'permission', action: 'read', description: 'View permissions' },
  { resource: 'permission', action: 'create', description: 'Create permissions' },
  { resource: 'permission', action: 'delete', description: 'Delete permissions' },
];

/**
 * Idempotent seeder — runs on every app startup, skips already-seeded data.
 *
 * Roles seeded:
 *   system-admin → all permissions (bypass via PermissionsGuard)
 *   admin        → user & role read/create/update
 *   user         → user:read (self)
 *
 * System admin user:
 *   email: adminsystem@gmail.com | password: Admin@System123
 */
@Injectable()
export class DatabaseSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseSeeder.name);

  constructor(
    @InjectRepository(Permission)
    private readonly permRepo: Repository<Permission>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async onApplicationBootstrap() {
    const permissions = await this.seedPermissions();
    const roles = await this.seedRoles(permissions);
    await this.seedSystemAdmin(roles);
  }

  // ── Permissions ───────────────────────────────────────────────────────────

  private async seedPermissions(): Promise<Map<string, Permission>> {
    const map = new Map<string, Permission>();

    for (const def of PERMISSION_DEFS) {
      const name = `${def.resource}:${def.action}`;
      let perm = await this.permRepo.findOne({ where: { name } });
      if (!perm) {
        perm = await this.permRepo.save(
          this.permRepo.create({ name, resource: def.resource, action: def.action, description: def.description }),
        );
        this.logger.log(`  ✓ Permission seeded: ${name}`);
      }
      map.set(name, perm);
    }
    return map;
  }

  // ── Roles ─────────────────────────────────────────────────────────────────

  private async seedRoles(perms: Map<string, Permission>): Promise<Map<string, Role>> {
    const map = new Map<string, Role>();

    const roleDefs = [
      {
        name: 'system-admin',
        description: 'Full system access — bypasses all permission checks',
        permissionNames: [...perms.keys()], // all permissions
      },
      {
        name: 'admin',
        description: 'Administrative access to manage users and roles',
        permissionNames: [
          'user:read', 'user:create', 'user:update',
          'role:read', 'role:create', 'role:update',
          'permission:read',
        ],
      },
      {
        name: 'user',
        description: 'Standard user access',
        permissionNames: ['user:read'],
      },
    ];

    for (const def of roleDefs) {
      let role = await this.roleRepo.findOne({
        where: { name: def.name },
        relations: ['permissions'],
      });

      if (!role) {
        role = await this.roleRepo.save(
          this.roleRepo.create({
            name: def.name,
            description: def.description,
            permissions: def.permissionNames.map((n) => perms.get(n)).filter(Boolean) as Permission[],
          }),
        );
        this.logger.log(`  ✓ Role seeded: ${def.name}`);
      }
      map.set(def.name, role);
    }
    return map;
  }

  // ── System Admin User ─────────────────────────────────────────────────────

  private async seedSystemAdmin(roles: Map<string, Role>) {
    const email = 'adminsystem@gmail.com';
    const exists = await this.userRepo.findOne({ where: { email } });
    if (exists) return;

    const hashedPassword = await bcrypt.hash('admin@123', 12);
    const systemAdminRole = roles.get('system-admin');

    await this.userRepo.save(
      this.userRepo.create({
        email,
        password: hashedPassword,
        fullName: 'Admin System',
        isActive: true,
        roles: systemAdminRole ? [systemAdminRole] : [],
      }),
    );

    this.logger.log('  ✓ System admin user seeded: adminsystem@gmail.com');
    this.logger.warn('  ⚠ Change the system admin password immediately in production!');
  }
}
