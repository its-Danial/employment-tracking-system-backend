import type { UUID } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import Tenant from '#models/tenant'
import { AccountService } from '#services/account_service'
import { AuditService } from '#services/audit_service'
import { PlatformTenantService } from '#services/platform_tenant_service'
import { TeamService } from '#services/team_service'
import { AUDIT_ACTION, type AuditAction } from '#shared/audit'
import PlatformTenantTransformer from '#transformers/platform_tenant_transformer'
import RoleTransformer from '#transformers/role_transformer'
import UserTransformer from '#transformers/user_transformer'
import {
  createTenantUserValidator,
  createTenantValidator,
  deleteTenantValidator,
  tenantParamsValidator,
  tenantUserParamsValidator,
  updateTenantUserValidator,
  updateTenantValidator,
} from '#validators/platform_validator'

/**
 * Companies (tenants), managed by the platform owner. See PlatformAuthMiddleware.
 */
@inject()
export default class TenantsController {
  constructor(
    protected platformTenantService: PlatformTenantService,
    protected teamService: TeamService,
    protected accountService: AccountService,
    protected auditService: AuditService
  ) {}

  /** Logged in the company's own activity log, as done by the platform owner */
  private async log(action: AuditAction, tenantUuid: Tenant['uuid'], subjectUuid?: UUID) {
    const tenant = await Tenant.findOrFail(tenantUuid)
    await this.auditService.record(action, { tenant, subjectUuid, byPlatform: true })
  }

  async index({ serialize }: HttpContext) {
    const tenants = await this.platformTenantService.listTenants()
    return serialize(PlatformTenantTransformer.transform(tenants))
  }

  async store({ request, response, serialize }: HttpContext) {
    const payload = await request.validateUsing(createTenantValidator)
    const tenant = await this.platformTenantService.createTenant(payload)
    await this.log(AUDIT_ACTION.tenantCreated, tenant.uuid)
    return response.created(await serialize(PlatformTenantTransformer.transform(tenant)))
  }

  async update({ request, serialize }: HttpContext) {
    const { params, ...changes } = await request.validateUsing(updateTenantValidator)
    const tenant = await this.platformTenantService.updateTenant(params.uuid, changes)
    await this.log(AUDIT_ACTION.tenantUpdated, params.uuid)
    return serialize(PlatformTenantTransformer.transform(tenant))
  }

  /** A deactivated company and everything it owns, for good */
  async destroy({ request, response }: HttpContext) {
    const { params, subdomain } = await request.validateUsing(deleteTenantValidator)
    await this.platformTenantService.deleteTenant(params.uuid, subdomain)
    return response.noContent()
  }

  /** Demo companies only: wipe and load fresh sample data */
  async resetSampleData({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(tenantParamsValidator)
    const tenant = await this.platformTenantService.resetSampleData(params.uuid)
    await this.log(AUDIT_ACTION.sampleDataReset, params.uuid)
    return serialize(PlatformTenantTransformer.transform(tenant))
  }

  async users({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(tenantParamsValidator)
    return serialize(UserTransformer.transform(await this.teamService.listUsers(params.uuid)))
  }

  async roles({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(tenantParamsValidator)
    return serialize(RoleTransformer.transform(await this.teamService.listRoles(params.uuid)))
  }

  async storeUser({ request, response, serialize }: HttpContext) {
    const { params, ...payload } = await request.validateUsing(createTenantUserValidator)
    const user = await this.teamService.createUser(params.uuid, payload)
    await this.accountService.sendWelcome(user, await Tenant.findOrFail(params.uuid))
    await this.log(AUDIT_ACTION.userCreated, params.uuid, user.uuid)
    response.status(201)
    return serialize(UserTransformer.transform(user))
  }

  async updateUser({ request, serialize }: HttpContext) {
    const { params, ...changes } = await request.validateUsing(updateTenantUserValidator)
    const user = await this.teamService.updateUser(params.uuid, params.userUuid, changes)
    await this.log(AUDIT_ACTION.userUpdated, params.uuid, user.uuid)
    return serialize(UserTransformer.transform(user))
  }

  async destroyUser({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(tenantUserParamsValidator)
    await this.teamService.deleteUser(params.uuid, params.userUuid)
    await this.log(AUDIT_ACTION.userDeleted, params.uuid, params.userUuid)
    return response.noContent()
  }
}
