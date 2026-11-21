import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Candidate from '#models/candidate'
import type User from '#models/user'
import type { DocumentType } from '#shared/candidate'

export default class CandidateDocument extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare candidateUuid: Candidate['uuid']

  @column()
  declare uploadedByUuid: User['uuid'] | null

  @column()
  declare type: DocumentType

  /** Location on the storage disk. Internal only, files are downloaded through signed URLs */
  @column({ serializeAs: null })
  declare fileKey: string

  @column()
  declare originalName: string

  @column()
  declare mimeType: string

  @column()
  declare sizeBytes: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => Candidate)
  declare candidate: BelongsTo<typeof Candidate>
}
