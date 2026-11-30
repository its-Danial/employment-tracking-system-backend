import { HttpContext } from '@adonisjs/core/http'
import { PERMISSIONS } from '#shared/permissions'

/**
 * Whether the signed-in user may see money. Agents and the dashboard are shown to read-only
 * roles too, so their money figures are left out for users without `payments.view`.
 */
export function canSeeMoney() {
  return HttpContext.get()?.auth.user?.hasPermission(PERMISSIONS.payments.view) ?? false
}
