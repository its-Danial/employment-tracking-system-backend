import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import vine from '@vinejs/vine'
import Tenant from '#models/tenant'

/**
 * For platform routes about one company (`/platform/tenants/:uuid/...`): makes that company
 * the request's tenant, so tenant models are scoped to it like in any company request.
 * Without it they refuse to query (see BaseTenantModel). Runs after the platform key check.
 */
export default class PlatformTenantMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const uuid = ctx.params.uuid
    const tenant =
      typeof uuid === 'string' && vine.helpers.isUUID(uuid) ? await Tenant.find(uuid) : null
    if (!tenant) return ctx.response.notFound({ message: ctx.i18n.t('errors.E_TENANT_NOT_FOUND') })

    ctx.tenant = tenant
    return next()
  }
}
