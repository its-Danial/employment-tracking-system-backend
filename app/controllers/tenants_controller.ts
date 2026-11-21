import type { HttpContext } from '@adonisjs/core/http'
import TenantTransformer from '#transformers/tenant_transformer'

export default class TenantsController {
  /**
   * Public profile of the current tenant (resolved by the tenant middleware), shown before login
   */
  async info({ tenant, serialize }: HttpContext) {
    return serialize(TenantTransformer.transform(tenant))
  }
}
