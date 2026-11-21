import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { HttpContext } from '@adonisjs/core/http'
import { beforeCreate, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Candidate from '#models/candidate'
import User from '#models/user'
import type { PaymentKind, PaymentMethod } from '#shared/candidate'

export default class CandidatePayment extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare candidateUuid: Candidate['uuid']

  @column()
  declare recordedByUuid: User['uuid'] | null // auto assigned

  @column()
  declare kind: PaymentKind

  /** Whole rupees, always positive. The kind says which way the money went. */
  @column()
  declare amount: number

  @column()
  declare description: string | null

  @column()
  declare method: PaymentMethod | null

  @column()
  declare reference: string | null

  @column.date()
  declare paidOn: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @beforeCreate()
  static assignRecordedBy(payment: CandidatePayment) {
    // Seeders set it explicitly, there's no HTTP context there
    if (payment.recordedByUuid !== undefined) return
    payment.recordedByUuid = HttpContext.get()?.auth.user?.uuid ?? null
  }

  @belongsTo(() => Candidate)
  declare candidate: BelongsTo<typeof Candidate>

  @belongsTo(() => User, { foreignKey: 'recordedByUuid' })
  declare recordedBy: BelongsTo<typeof User>
}
