import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Candidate from '#models/candidate'
import CandidatePayment from '#models/candidate_payment'

export default class Agent extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare name: string

  @column()
  declare contactPhone: string | null

  @column()
  declare contactEmail: string | null

  /** Agreed amount charged per candidate, whole rupees */
  @column()
  declare candidateFee: number | null

  /** Days the agent has to pay a charge */
  @column()
  declare paymentTermsDays: number

  @column.date()
  declare hireDate: DateTime | null

  @column()
  declare notes: string | null

  @column()
  declare isActive: boolean

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @hasMany(() => Candidate)
  declare candidates: HasMany<typeof Candidate>

  /** Entries on the agent's account */
  @hasMany(() => CandidatePayment)
  declare payments: HasMany<typeof CandidatePayment>
}
