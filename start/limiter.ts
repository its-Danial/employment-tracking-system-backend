/*
|--------------------------------------------------------------------------
| HTTP rate limiters
|--------------------------------------------------------------------------
|
| Limits are stored in Postgres (`rate_limits` table) so no Redis is needed.
| Keys default to the client IP. Behind a proxy/load balancer, make sure
| `trustProxy` is configured in config/app.ts, otherwise every user shares the proxy IP.
|
*/
import limiter from '@adonisjs/limiter/services/main'

/**
 * Applies to auth routes as a whole, on top of the per-account failed-login limit in AuthController
 */
export const authThrottle = limiter.define('auth', () => {
  return limiter.allowRequests(20).every('1 minute')
})

/**
 * Document uploads, per user. Each one is encrypted in memory on a small server, and storage is
 * shared by every company.
 */
export const uploadThrottle = limiter.define('upload', (ctx) => {
  return limiter
    .allowRequests(60)
    .every('1 hour')
    .usingKey(ctx.auth.user?.uuid ?? ctx.request.ip())
})

/** Endpoints that send emails */
export const emailThrottle = limiter.define('email', () => {
  return limiter.allowRequests(5).every('15 minutes')
})

/**
 * Platform admin API (outside any tenant)
 */
export const platformThrottle = limiter.define('platform', () => {
  return limiter.allowRequests(30).every('1 minute')
})
