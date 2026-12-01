import { HttpContext } from '@adonisjs/core/http'
import i18nManager from '@adonisjs/i18n/services/main'
import { type GrantedPermission, PERMISSIONS, WILDCARD_PERMISSION } from '#shared/permissions'

/** Parts of the app named in the description, in the order people meet them */
const AREAS = [
  'candidates',
  'contracts',
  'companies',
  'agents',
  'trades',
  'payments',
  'users',
  'roles',
  'settings',
  'audit',
] as const satisfies (keyof typeof PERMISSIONS)[]

type Area = (typeof AREAS)[number]

/**
 * What a role lets someone do, in plain sentences and the request's language. Built from the
 * permissions rather than typed by hand, so it stays true for roles a company makes itself.
 */
export function describeRole(permissions: GrantedPermission[]) {
  const i18n = HttpContext.get()?.i18n ?? i18nManager.locale(i18nManager.defaultLocale)
  if (permissions.includes(WILDCARD_PERMISSION)) return i18n.t('roles.everything')
  if (!permissions.length) return i18n.t('roles.nothing')

  const granted = new Set(permissions)
  const has = (area: Area, check: (action: string) => boolean) =>
    Object.entries(PERMISSIONS[area]).some(
      ([action, permission]) => check(action) && granted.has(permission)
    )
  const canChange = AREAS.filter((area) => has(area, (action) => action !== 'view'))
  const canSeeOnly = AREAS.filter(
    (area) => !canChange.includes(area) && has(area, (action) => action === 'view')
  )
  const list = (areas: Area[]) =>
    new Intl.ListFormat(i18n.locale, { type: 'conjunction' }).format(
      areas.map((area) => i18n.t(`roles.areas.${area}`))
    )

  const sentences = [
    canChange.length
      ? i18n.t('roles.canChange', { list: list(canChange) })
      : i18n.t('roles.onlyLook'),
  ]
  if (canSeeOnly.length) {
    const key = canChange.length ? 'roles.canAlsoSee' : 'roles.canSee'
    sentences.push(i18n.t(key, { list: list(canSeeOnly) }))
  }
  // A role that records money it can't view already says so above, "can't see money" would contradict it
  if (!canChange.includes('payments') && !canSeeOnly.includes('payments')) {
    sentences.push(i18n.t('roles.noMoney'))
  }
  if (granted.has(PERMISSIONS.candidates.view) && !granted.has(PERMISSIONS.documents.download)) {
    sentences.push(i18n.t('roles.noScans'))
  }
  return sentences.join(' ')
}
