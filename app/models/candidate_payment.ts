import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { HttpContext } from '@adonisjs/core/http'
import { beforeCreate, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Agent from '#models/agent'
import BaseTenantModel from '#models/base/base_tenant_model'
import Candidate from '#models/candidate'
import User from '#models/user'
import type { PaymentKind, PaymentMethod } from '#shared/candidate'

export default class CandidatePayment extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  /** Empty for an agent's payments and refunds */
  @column()
  declare candidateUuid: Candidate['uuid'] | null

  /** Set when the entry is on the agent's account rather than the candidate's */
  @column()
  declare agentUuid: Agent['uuid'] | null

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

  /** Charges on an agent's account */
  @column.date()
  declare dueOn: DateTime | null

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

  @belongsTo(() => Agent)
  declare agent: BelongsTo<typeof Agent>

  @belongsTo(() => User, { foreignKey: 'recordedByUuid' })
  declare recordedBy: BelongsTo<typeof User>
}
