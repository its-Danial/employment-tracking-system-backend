import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { compose } from '@adonisjs/core/helpers'
import hash from '@adonisjs/core/services/hash'
import { belongsTo, column, computed } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Role from '#models/role'
import type { GrantedPermission, Permission } from '#shared/permissions'

const AuthFinder = withAuthFinder(() => hash.use('scrypt'), {
  uids: ['email'],
  passwordColumnName: 'password',
})

export default class User extends compose(BaseTenantModel, AuthFinder) {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare fullName: string | null

  @column()
  declare email: string

  @column({ serializeAs: null })
  declare password: string

  @column()
  declare roleUuid: Role['uuid'] | null

  @column()
  declare isActive: boolean

  /** Null only for a self sign-up that hasn't clicked the link in the verification email */
  @column.dateTime()
  declare emailVerifiedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => Role)
  declare role: BelongsTo<typeof Role>

  /**
   * Requires the `role` relation to be loaded (the auth middleware does this)
   */
  @computed()
  get permissions(): GrantedPermission[] {
    return this.role?.permissions ?? []
  }

  hasPermission(permission: Permission) {
    return this.role?.hasPermission(permission) ?? false
  }

  static accessTokens = DbAccessTokensProvider.forModel(User, {
    expiresIn: '30 days',
    prefix: 'ets_',
  })
}
