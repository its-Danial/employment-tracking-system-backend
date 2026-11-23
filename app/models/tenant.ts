import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { BaseModel, column } from '@adonisjs/lucid/orm'

/**
 * No hasMany relations on purpose: every tenant scoped model extends BaseTenantModel, which
 * imports Tenant, so importing them here creates a circular import that crashes on load.
 * Tenant data is scoped automatically, just use `Model.query()` (see BaseTenantModel).
 */
export default class Tenant extends BaseModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare name: string // Company name

  @column()
  declare subdomain: string

  @column()
  declare companyWebsite: string | null

  @column()
  declare contactEmail: string

  @column()
  declare contactPhone: string | null

  @column()
  declare address: string | null

  /** Holds sample data that can be wiped and reloaded from the platform page */
  @column()
  declare isDemo: boolean

  @column()
  declare isActive: boolean

  // @column()
  // declare planType: string

  // @column()
  // declare planStartDate: DateTime | null

  // @column.dateTime()
  // declare planEndDate: DateTime | null

  @column()
  declare color: string | null

  @column()
  declare logoUrl: string | null

  @column()
  declare tagline: string | null

  @column()
  declare description: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
