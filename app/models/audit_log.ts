import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { column } from '@adonisjs/lucid/orm'
import BaseTenantModel from '#models/base/base_tenant_model'
import type User from '#models/user'
import type { AuditAction, AuditSubject } from '#shared/audit'

/** One entry in the activity log, see AuditService */
export default class AuditLog extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare userUuid: User['uuid'] | null

  @column()
  declare userName: string | null

  @column()
  declare userEmail: string | null

  /** Done by the platform owner, not a company user */
  @column()
  declare byPlatform: boolean

  @column()
  declare action: AuditAction

  @column()
  declare subjectType: AuditSubject | null

  @column()
  declare subjectUuid: UUID | null

  @column()
  declare ipAddress: string | null

  @column()
  declare userAgent: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
