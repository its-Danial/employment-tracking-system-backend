import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import BaseTenantModel from '#models/base/base_tenant_model'
import Company from '#models/company'
import ContractVisa from '#models/contract_visa'
import { type ContractStatus } from '#shared/contract'

export default class Contract extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare companyUuid: Company['uuid']

  @column()
  declare contractNumber: string

  @column()
  declare title: string

  @column()
  declare status: ContractStatus

  @column.date()
  declare startDate: DateTime | null

  @column.date()
  declare endDate: DateTime | null

  @column()
  declare note: string | null

  @column.date()
  declare demandLetterDate: DateTime | null

  @column()
  declare permissionNumber: string | null

  @column.date()
  declare permissionDate: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => Company)
  declare company: BelongsTo<typeof Company>

  @hasMany(() => ContractVisa)
  declare visas: HasMany<typeof ContractVisa>
}
