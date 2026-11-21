import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PlatformTenantService } from '#services/platform_tenant_service'
import PlatformTenantTransformer from '#transformers/platform_tenant_transformer'
import { createTenantValidator, updateTenantValidator } from '#validators/platform_validator'

/**
 * Companies (tenants), managed by the platform owner. See PlatformAuthMiddleware.
 */
@inject()
export default class TenantsController {
  constructor(protected platformTenantService: PlatformTenantService) {}

  async index({ serialize }: HttpContext) {
    const tenants = await this.platformTenantService.listTenants()
    return serialize(PlatformTenantTransformer.transform(tenants))
  }

  async store({ request, response, serialize }: HttpContext) {
    const payload = await request.validateUsing(createTenantValidator)
    const tenant = await this.platformTenantService.createTenant(payload)
    return response.created(await serialize(PlatformTenantTransformer.transform(tenant)))
  }

  async update({ request, serialize }: HttpContext) {
    const { params, ...changes } = await request.validateUsing(updateTenantValidator)
    const tenant = await this.platformTenantService.updateTenant(params.uuid, changes)
    return serialize(PlatformTenantTransformer.transform(tenant))
  }
}
