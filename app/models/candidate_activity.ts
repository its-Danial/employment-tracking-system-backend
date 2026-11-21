import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { HttpContext } from '@adonisjs/core/http'
import { beforeCreate, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Candidate from '#models/candidate'
import User from '#models/user'
import type { CandidateActivityType } from '#shared/candidate'

export default class CandidateActivity extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare candidateUuid: Candidate['uuid']

  @column()
  declare performedByUuid: User['uuid'] // auto assigned

  @column()
  declare activityType: CandidateActivityType

  @column()
  declare description: string | null

  @column()
  declare oldValue: string | null

  @column()
  declare newValue: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @beforeCreate()
  static assignPerformedBy(candidateActivity: CandidateActivity) {
    // Seeders and background jobs set performedByUuid explicitly, as there is no HTTP context
    if (candidateActivity.performedByUuid) return
    const { auth } = HttpContext.getOrFail()
    candidateActivity.performedByUuid = auth.getUserOrFail().uuid
  }

  @belongsTo(() => Candidate)
  declare candidate: BelongsTo<typeof Candidate>

  @belongsTo(() => User, { foreignKey: 'performedByUuid' })
  declare performedBy: BelongsTo<typeof User>
}
