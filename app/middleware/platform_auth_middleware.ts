import { safeEqual } from '@adonisjs/core/helpers'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import env from '#start/env'

export const PLATFORM_KEY_HEADER = 'x-platform-key'

/**
 * Guards the platform admin API (creating and managing companies), which sits outside any tenant.
 * Access needs the `PLATFORM_ADMIN_KEY` from .env. When the key isn't set the API doesn't exist (404).
 */
export default class PlatformAuthMiddleware {
  async handle({ request, response, i18n }: HttpContext, next: NextFn) {
    const platformKey = env.get('PLATFORM_ADMIN_KEY')
    if (!platformKey) return response.notFound({ message: i18n.t('errors.E_ROUTE_NOT_FOUND') })

    // Constant time comparison, so the key can't be guessed from response timings
    if (!safeEqual(request.header(PLATFORM_KEY_HEADER) ?? '', platformKey)) {
      return response.unauthorized({ message: i18n.t('errors.E_INVALID_PLATFORM_KEY') })
    }

    return next()
  }
}
