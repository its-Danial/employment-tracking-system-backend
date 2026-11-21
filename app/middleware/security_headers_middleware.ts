import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Headers for an API that only ever returns JSON and file downloads holding personal data:
 * - responses are never cached by browsers or proxies
 * - browsers must not guess content types, frame the API or leak its URLs as a referrer
 * - in production, browsers must use HTTPS for a year once they've seen it
 */
export default class SecurityHeadersMiddleware {
  async handle({ response }: HttpContext, next: NextFn) {
    response.header('Cache-Control', 'no-store')
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('X-Frame-Options', 'DENY')
    response.header('Referrer-Policy', 'no-referrer')
    response.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    response.header('Cross-Origin-Resource-Policy', 'cross-origin')
    if (app.inProduction) {
      response.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
    }
    return next()
  }
}
