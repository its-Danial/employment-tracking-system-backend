import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { hasPermission } from '#abilities/main'
import type { Permission } from '#shared/permissions'

/**
 * Denies the request (403) unless the user has every given permission.
 * Must run after the `auth` middleware.
 *
 * @example router.get('/', [TradesController, 'index']).use(middleware.can(PERMISSIONS.trades.view))
 */
export default class CanMiddleware {
  async handle(ctx: HttpContext, next: NextFn, permissions: Permission | Permission[]) {
    for (const permission of [permissions].flat()) {
      await ctx.bouncer.authorize(hasPermission, permission)
    }
    return next()
  }
}
