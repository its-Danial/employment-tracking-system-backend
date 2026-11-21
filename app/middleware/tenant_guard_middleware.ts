import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import Tenant from '#models/tenant'

declare module '@adonisjs/core/http' {
  interface HttpContext {
    tenant: Tenant
  }
}

export const TENANT_HEADER = 'x-tenant'

/**
 * Resolves the company (tenant) of the request. Applied to every tenant route group in
 * start/routes.ts. After this, tenant models are scoped automatically (see BaseTenantModel).
 */
export default class TenantGuardMiddleware {
  /**
   * The frontend and API usually live on different hosts (e.g. al-hazam.app.com and
   * api.app.com), so the API's own hostname can't identify the tenant. The frontend
   * sends its subdomain in the X-Tenant header; the hostname is only a fallback.
   */
  protected resolveSubdomain(ctx: HttpContext) {
    const header = ctx.request.header(TENANT_HEADER)?.trim().toLowerCase()
    if (header) return header
    return ctx.request.hostname()?.split('.')[0]
  }

  /**
   * @param options.allowInactive Lets deactivated companies through, only for their public info
   */
  async handle(ctx: HttpContext, next: NextFn, options: { allowInactive?: boolean } = {}) {
    const { response, i18n } = ctx
    const subdomain = this.resolveSubdomain(ctx)

    const tenant = subdomain ? await Tenant.findBy('subdomain', subdomain) : null
    if (!tenant) return response.notFound({ message: i18n.t('errors.E_TENANT_NOT_FOUND') })

    if (!tenant.isActive && !options.allowInactive) {
      return response.forbidden({ message: i18n.t('errors.E_TENANT_INACTIVE') })
    }

    ctx.tenant = tenant
    return next()
  }
}
