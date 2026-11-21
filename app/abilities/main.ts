/*
|--------------------------------------------------------------------------
| Bouncer abilities
|--------------------------------------------------------------------------
|
| Role based checks go through `hasPermission`. Record level rules (e.g. an
| agent can only see their own candidates) belong in policies.
|
*/
import { Bouncer } from '@adonisjs/bouncer'
import type User from '#models/user'
import type { Permission } from '#shared/permissions'

export const hasPermission = Bouncer.ability((user: User, permission: Permission) =>
  user.hasPermission(permission)
)
