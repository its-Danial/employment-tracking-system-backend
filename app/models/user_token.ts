import { DateTime } from 'luxon'
import { createHash, randomBytes } from 'node:crypto'
import type { UUID } from 'node:crypto'
import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import User from '#models/user'
import type { ObjectValues } from '#shared/utils'

export const USER_TOKEN_TYPE = {
  passwordReset: 'password_reset',
  emailVerification: 'email_verification',
} as const

export type UserTokenType = ObjectValues<typeof USER_TOKEN_TYPE>

/** The token is long and random, so a plain SHA-256 is enough to store it safely */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * A one-time link sent by email. Only the hash is stored, the plain token is in the email.
 */
export default class UserToken extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare userUuid: User['uuid']

  @column()
  declare type: UserTokenType

  @column({ serializeAs: null })
  declare tokenHash: string

  @column.dateTime()
  declare expiresAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  /**
   * Replaces any earlier link of the same type, so only the newest email works.
   * Returns the plain token for the email.
   */
  static async issue(user: User, type: UserTokenType, validFor: { hours: number }) {
    const existing = await UserToken.query().where('user_uuid', user.uuid).where('type', type)
    await Promise.all(existing.map((token) => token.delete()))

    const token = randomBytes(32).toString('base64url')
    await UserToken.create({
      tenantUuid: user.tenantUuid,
      userUuid: user.uuid,
      type,
      tokenHash: hashToken(token),
      expiresAt: DateTime.now().plus(validFor),
    })
    return token
  }

  /** The unexpired token of this type, with its user, or null */
  static async findValid(token: string, type: UserTokenType) {
    return UserToken.query()
      .where('token_hash', hashToken(token))
      .where('type', type)
      .where('expires_at', '>', DateTime.now().toSQL()!)
      .preload('user')
      .first()
  }
}
