import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Candidate from '#models/candidate'

const toNullableNumber = (value: string | null) => (value === null ? null : Number(value))

export default class Agent extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare name: string

  @column()
  declare contactPhone: string | null

  @column()
  declare contactEmail: string | null

  // pg returns decimal columns as strings to avoid precision loss; these values are small enough
  @column({ consume: toNullableNumber })
  declare commissionRate: number | null

  @column({ consume: toNullableNumber })
  declare fee: number | null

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
}
