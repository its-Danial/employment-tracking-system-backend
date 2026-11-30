import type Tenant from '#models/tenant'
import env from '#start/env'

/**
 * A link into a company's app, for emails: APP_FRONTEND_URL with the company's subdomain,
 * e.g. https://al-hazam.example.com/auth/reset-password?token=...
 */
export function companyLink(tenant: Tenant, path: string, query: Record<string, string> = {}) {
  const url = new URL(path, env.get('APP_FRONTEND_URL'))
  url.hostname = `${tenant.subdomain}.${url.hostname}`
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
  return url.toString()
}
