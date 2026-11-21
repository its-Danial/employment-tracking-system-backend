import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DEFAULT_ROLES } from '#constants/role/index'
import Role from '#models/role'
import type Tenant from '#models/tenant'

export class RoleService {
  /**
   * Creates the default role set for a newly onboarded tenant
   */
  async createDefaultRoles(tenantUuid: Tenant['uuid'], trx?: TransactionClientContract) {
    const roles = await Role.createMany(
      Object.values(DEFAULT_ROLES).map((role) => ({
        ...role,
        permissions: [...role.permissions],
        tenantUuid,
      })),
      { client: trx }
    )

    const [admin, manager, dataEntry, viewer] = roles
    return { admin, manager, dataEntry, viewer }
  }
}
