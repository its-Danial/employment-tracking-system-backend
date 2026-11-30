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
 * Stops one IP from creating accounts in bulk
 */
export const registerThrottle = limiter.define('register', () => {
  return limiter.allowRequests(5).every('1 hour')
})

/**
 * Forgot password and resend verification send emails, so one IP can only ask a few times
 */
export const emailThrottle = limiter.define('email', () => {
  return limiter.allowRequests(5).every('15 minutes')
})

/**
 * Platform admin API (outside any tenant)
 */
export const platformThrottle = limiter.define('platform', () => {
  return limiter.allowRequests(30).every('1 minute')
})
