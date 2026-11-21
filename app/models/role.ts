import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import User from '#models/user'
import { type GrantedPermission, type Permission, WILDCARD_PERMISSION } from '#shared/permissions'

export default class Role extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare name: string

  @column()
  declare description: string | null

  // jsonb is parsed by the pg driver on read, but has to be serialized on write
  @column({ prepare: (value: GrantedPermission[]) => JSON.stringify(value) })
  declare permissions: GrantedPermission[]

  @column()
  declare isSystem: boolean

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @hasMany(() => User)
  declare users: HasMany<typeof User>

  hasPermission(permission: Permission) {
    return this.permissions.includes(WILDCARD_PERMISSION) || this.permissions.includes(permission)
  }
}
