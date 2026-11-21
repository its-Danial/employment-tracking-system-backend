import { TenantFactory } from '#database/factories/tenant_factory'
import { USER_FACTORY_PASSWORD, UserFactory } from '#database/factories/user_factory'
import type Role from '#models/role'
import type Tenant from '#models/tenant'
import User from '#models/user'
import { RoleService } from '#services/role_service'

export { USER_FACTORY_PASSWORD }

/**
 * Tenant with the default roles. Pass a subdomain so requests can target it via X-Tenant.
 */
export async function createTenant(subdomain: string) {
  const tenant = await TenantFactory.merge({ subdomain }).create()
  const roles = await new RoleService().createDefaultRoles(tenant.uuid)
  return { tenant, roles }
}

export async function createUser(tenant: Tenant, role: Role | null, overrides = {}) {
  return UserFactory.merge({
    tenantUuid: tenant.uuid,
    roleUuid: role?.uuid ?? null,
    ...overrides,
  }).create()
}

export async function createToken(user: User) {
  const token = await User.accessTokens.create(user)
  return token.value!.release()
}
