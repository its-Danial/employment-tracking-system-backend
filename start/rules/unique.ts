import { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import vine, { VineNumber, VineString } from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import type Tenant from '#models/tenant'

interface Options {
  table: string
  column: string
  tenantUuid?: Tenant['uuid']
  /**
   * If true, checks uniqueness globally across all tenants
   * If false (default), checks uniqueness within current tenant
   */
  global?: boolean
  /**
   * Exclude a specific record from the uniqueness check (useful for updates).
   * Pass a function to read from the validated data, e.g. `(data) => ({ uuid: data.params.uuid })`
   */
  whereNot?: Record<string, any> | ((data: any) => Record<string, any>)
  /**
   * Changes the value before it's compared, e.g. `lookupHash` to check an encrypted field
   * against its hash column
   */
  transform?: (value: string) => string
}

async function isUnique(value: unknown, options: Options, field: FieldContext) {
  if (typeof value !== 'string' && typeof value !== 'number') return

  const compared = options.transform ? options.transform(String(value)) : value
  const query = db.from(options.table).select(options.column).where(options.column, compared)

  // Add whereNot conditions if provided (useful for updates)
  const whereNot: Record<string, any> | undefined =
    typeof options.whereNot === 'function' ? options.whereNot(field.data) : options.whereNot
  if (whereNot) {
    Object.entries(whereNot).forEach(([key, val]) => query.whereNot(key, val))
  }

  // Handle tenant scoping
  if (!options.global) {
    // Default behavior: check uniqueness within tenant
    let tenantUuid = options.tenantUuid

    // If no explicit tenantUuid provided, get from HTTP context
    if (!tenantUuid) {
      try {
        const ctx = HttpContext.getOrFail()
        tenantUuid = ctx.tenant?.uuid
      } catch {
        // If no HTTP context available, fall back to global check
        // This might happen in CLI commands or background jobs
      }
    }

    if (tenantUuid) query.andWhere('tenant_uuid', tenantUuid)
  }
  // If options.global is true, we don't add tenant filtering

  const result = await query.first()

  if (result) {
    const scope = options.global ? 'globally' : 'within your organization'
    field.report(`This {{ field }} is already taken ${scope}`, 'isUnique', field)
  }
}

export const isUniqueRule = vine.createRule(isUnique)

declare module '@vinejs/vine' {
  interface VineString {
    isUnique(options: Options): this
  }

  interface VineNumber {
    isUnique(options: Options): this
  }
}

VineString.macro('isUnique', function (this: VineString, options: Options) {
  return this.use(isUniqueRule(options))
})

VineNumber.macro('isUnique', function (this: VineNumber, options: Options) {
  return this.use(isUniqueRule(options))
})
