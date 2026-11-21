import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/cors'
import env from '#start/env'

/**
 * Comma separated list in CORS_ALLOWED_ORIGINS. A `*.` prefix matches any subdomain, which is
 * needed for tenant subdomains, e.g. `https://*.example.com,https://example.com`
 */
const allowedOrigins = (env.get('CORS_ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const isAllowedOrigin = (origin: string) =>
  allowedOrigins.some((allowed) => {
    if (!allowed.includes('*.')) return allowed === origin
    const [protocol, domain] = allowed.split('*.')
    return origin.startsWith(protocol) && origin.endsWith(`.${domain}`)
  })

/**
 * Configuration options to tweak the CORS policy. The following
 * options are documented on the official documentation website.
 *
 * https://docs.adonisjs.com/guides/security/cors
 */
const corsConfig = defineConfig({
  enabled: true,
  // Any origin is allowed in development so *.localhost tenant subdomains work without config
  origin: (requestOrigin) => !app.inProduction || isAllowedOrigin(requestOrigin),
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  headers: true,
  exposeHeaders: [],
  // Auth uses bearer tokens, not cookies, so credentials are never needed
  credentials: false,
  maxAge: 90,
})

export default corsConfig
