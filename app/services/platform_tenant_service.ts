import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import Tenant from '#models/tenant'
import User from '#models/user'
import { RoleService } from '#services/role_service'
import type { CreateTenantRequest, UpdateTenantRequest } from '#shared/platform'

/**
 * Creating and managing companies. Runs outside any tenant, so every tenant model it creates
 * gets `tenantUuid` set explicitly.
 */
@inject()
export class PlatformTenantService {
  constructor(protected roleService: RoleService) {}

  /**
   * Newest first, with how many users each company has
   */
  async listTenants() {
    return Tenant.query()
      .select('tenants.*')
      .select(
        db
          .from('users')
          .count('*')
          .whereColumn('users.tenant_uuid', 'tenants.uuid')
          .as('user_count')
      )
      .orderBy('created_at', 'desc')
  }

  /**
   * Company + its default roles + its first admin user, all or nothing
   */
  async createTenant({ admin, ...details }: CreateTenantRequest) {
    return db.transaction(async (trx) => {
      const tenant = await Tenant.create({ ...details, isActive: true }, { client: trx })
      const roles = await this.roleService.createDefaultRoles(tenant.uuid, trx)
      await User.create(
        { ...admin, tenantUuid: tenant.uuid, roleUuid: roles.admin.uuid, isActive: true },
        { client: trx }
      )
      return tenant
    })
  }

  async updateTenant(tenantUuid: Tenant['uuid'], changes: UpdateTenantRequest) {
    const tenant = await Tenant.findOrFail(tenantUuid)
    tenant.merge(changes)
    await tenant.save()
    return tenant
  }
}
