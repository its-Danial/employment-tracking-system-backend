import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import db from '@adonisjs/lucid/services/db'
import { type Infer } from '@vinejs/vine/types'
import {
  clearRecruitmentData,
  createSampleStaff,
  deleteTenantFiles,
  fillWithSampleData,
} from '#database/sample_data'
import Tenant from '#models/tenant'
import User from '#models/user'
import { AccountService } from '#services/account_service'
import { RoleService } from '#services/role_service'
import { conflictError, fieldError } from '#utils/errors'
import {
  type createTenantValidator,
  type updateTenantValidator,
} from '#validators/platform_validator'

type NewTenant = Infer<typeof createTenantValidator>
type TenantChanges = Omit<Infer<typeof updateTenantValidator>, 'params'>

/**
 * Creating and managing companies. Runs outside any tenant, so every tenant model it creates
 * gets `tenantUuid` set explicitly.
 */
@inject()
export class PlatformTenantService {
  constructor(
    protected roleService: RoleService,
    protected accountService: AccountService
  ) {}

  /**
   * Newest first, with how many users each company has
   */
  async listTenants() {
    return this.withUserCount().orderBy('created_at', 'desc')
  }

  /** One company, with its user count like in the list */
  async getTenant(tenantUuid: Tenant['uuid']) {
    return this.withUserCount().where('tenants.uuid', tenantUuid).firstOrFail()
  }

  private withUserCount() {
    return Tenant.query()
      .select('tenants.*')
      .select(
        db
          .from('users')
          .count('*')
          .whereColumn('users.tenant_uuid', 'tenants.uuid')
          .as('user_count')
      )
  }

  /**
   * Company + its default roles + its first admin user, all or nothing
   */
  async createTenant({ admin, withSampleData, ...details }: NewTenant) {
    const { tenant, roles, adminUser } = await db.transaction(async (trx) => {
      const created = await Tenant.create(
        { ...details, isActive: true, isDemo: !!withSampleData },
        { client: trx }
      )
      const defaultRoles = await this.roleService.createDefaultRoles(created.uuid, trx)
      const user = await User.create(
        { ...admin, tenantUuid: created.uuid, roleUuid: defaultRoles.admin.uuid, isActive: true },
        { client: trx }
      )
      return { tenant: created, roles: defaultRoles, adminUser: user }
    })

    await this.accountService.sendWelcome(adminUser, tenant)

    // Sample data is loaded after the company exists, it takes a few seconds. If it fails the
    // company is removed again, so there's never a half-filled demo company.
    if (withSampleData) {
      try {
        // Demo companies are public, so their sample staff get a password nobody knows. The
        // admin can set real ones on the Team page.
        const staff = await createSampleStaff(tenant, roles, {
          withAdmin: false,
          password: string.random(32),
        })
        await fillWithSampleData(tenant, [adminUser, ...this.activeStaff(staff)])
      } catch (error) {
        await this.removeTenant(tenant)
        throw error
      }
    }
    return this.getTenant(tenant.uuid)
  }

  /**
   * Wipes a demo company's recruitment data and loads fresh sample data. Users and roles stay.
   * Refused for real companies. All or nothing, and one reset per company at a time (a double
   * click waits for the first). Old documents are deleted once the new data is in.
   */
  async resetSampleData(tenantUuid: Tenant['uuid']) {
    const tenant = await Tenant.findOrFail(tenantUuid)
    if (!tenant.isDemo) throw conflictError('E_NOT_DEMO')

    await db.transaction(async (trx) => {
      await trx.rawQuery('select pg_advisory_xact_lock(hashtext(?))', [`reset:${tenant.uuid}`])
      const staff = await User.query({ client: trx })
        .where('tenant_uuid', tenant.uuid)
        .where('is_active', true)
        .whereNotNull('role_uuid')
      await clearRecruitmentData(tenant.uuid, trx)
      await fillWithSampleData(tenant, staff, { client: trx })
    })
    await deleteTenantFiles(tenant.uuid)
    return this.getTenant(tenant.uuid)
  }

  /**
   * Deletes a company and everything it owns, for good. Only a deactivated company, and only
   * when its subdomain is typed again as confirmation, so a real company can't go by accident.
   */
  async deleteTenant(tenantUuid: Tenant['uuid'], confirmSubdomain: string) {
    const tenant = await Tenant.findOrFail(tenantUuid)
    if (tenant.isActive) throw conflictError('E_TENANT_ACTIVE')
    if (confirmSubdomain !== tenant.subdomain) throw fieldError('subdomain', 'confirmSubdomain')
    await this.removeTenant(tenant)
  }

  /** Everything a company owns, children first, then its uploaded files */
  private async removeTenant(tenant: Tenant) {
    await db.transaction(async (trx) => {
      await clearRecruitmentData(tenant.uuid, trx)
      // The activity log refuses deletes, except for the company being deleted (migration 0020)
      await trx.rawQuery("select set_config('ets.deleting_tenant', ?, true)", [tenant.uuid])
      await trx.from('audit_logs').where('tenant_uuid', tenant.uuid).delete()
      await trx
        .from('auth_access_tokens')
        .whereIn('tokenable_id', trx.from('users').select('uuid').where('tenant_uuid', tenant.uuid))
        .delete()
      await trx.from('users').where('tenant_uuid', tenant.uuid).delete()
      await trx.from('roles').where('tenant_uuid', tenant.uuid).delete()
      await trx.from('tenants').where('uuid', tenant.uuid).delete()
    })
    await deleteTenantFiles(tenant.uuid)
  }

  private activeStaff(users: User[]) {
    return users.filter((user) => user.isActive && user.roleUuid)
  }

  async updateTenant(tenantUuid: Tenant['uuid'], changes: TenantChanges) {
    const tenant = await Tenant.findOrFail(tenantUuid)
    tenant.merge(changes)
    await tenant.save()
    return this.getTenant(tenant.uuid)
  }
}
