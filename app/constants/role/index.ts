import {
  ALL_PERMISSIONS,
  type GrantedPermission,
  PERMISSIONS,
  WILDCARD_PERMISSION,
} from '#shared/permissions'

const VIEW_PERMISSIONS = ALL_PERMISSIONS.filter((permission) => permission.endsWith('.view'))

/** Money is only shown to roles that handle it, not to read-only users */
const MONEY_PERMISSIONS: GrantedPermission[] = Object.values(PERMISSIONS.payments)

const ADMINISTRATION_PERMISSIONS: GrantedPermission[] = [
  ...Object.values(PERMISSIONS.users),
  ...Object.values(PERMISSIONS.roles),
  PERMISSIONS.settings.update,
  PERMISSIONS.audit.view,
]

interface DefaultRole {
  name: string
  description: string
  permissions: GrantedPermission[]
  /** System roles can't be renamed or deleted, so a tenant can never lock itself out */
  isSystem: boolean
}

/**
 * Roles created for every new tenant. Tenants can add their own roles on top of these.
 */
export const DEFAULT_ROLES = {
  admin: {
    name: 'Admin',
    description: 'Full access, including users, roles and company settings',
    permissions: [WILDCARD_PERMISSION],
    isSystem: true,
  },
  manager: {
    name: 'Manager',
    description: 'Manages all recruitment data, can view users',
    permissions: [
      ...ALL_PERMISSIONS.filter((permission) => !ADMINISTRATION_PERMISSIONS.includes(permission)),
      PERMISSIONS.users.view,
    ],
    isSystem: false,
  },
  dataEntry: {
    name: 'Data Entry',
    description: 'Adds and updates candidates, views everything else',
    permissions: [
      ...VIEW_PERMISSIONS.filter((permission) => !ADMINISTRATION_PERMISSIONS.includes(permission)),
      PERMISSIONS.candidates.create,
      PERMISSIONS.candidates.update,
      PERMISSIONS.payments.create,
    ],
    isSystem: false,
  },
  viewer: {
    name: 'Viewer',
    description: 'Read only access to recruitment data and reports, without payments',
    permissions: VIEW_PERMISSIONS.filter(
      (permission) =>
        !ADMINISTRATION_PERMISSIONS.includes(permission) && !MONEY_PERMISSIONS.includes(permission)
    ),
    isSystem: false,
  },
} as const satisfies Record<string, DefaultRole>
