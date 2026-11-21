import { Exception } from '@adonisjs/core/exceptions'
import { HttpContext } from '@adonisjs/core/http'
import {
  BaseModel,
  beforeCreate,
  beforeFetch,
  beforeFind,
  beforePaginate,
  belongsTo,
  column,
} from '@adonisjs/lucid/orm'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Tenant from '#models/tenant'

type TenantQuery = ModelQueryBuilderContract<typeof BaseTenantModel>

/**
 * Tenant of the current HTTP request, or `null` outside a request (seeders, tests, CLI, jobs).
 */
function currentTenantUuid(): Tenant['uuid'] | null {
  const ctx = HttpContext.get()
  if (!ctx) return null

  // Fail closed: a request without a resolved tenant must never run an unscoped query
  if (!ctx.tenant) throw new Exception('Tenant not resolved for this request', { status: 500 })
  return ctx.tenant.uuid
}

/**
 * Base model for all tenant-scoped models. Inside an HTTP request it automatically:
 * - sets `tenantUuid` on create
 * - adds `WHERE tenant_uuid = <current tenant>` to every query (find, fetch, paginate, preloads)
 *
 * So services never pass tenant uuids around. Notes:
 * - Bulk `Model.query().update()` / `.delete()` are NOT scoped by Lucid hooks. Load the
 *   records first (scoped) and update/delete the instances instead.
 * - Outside a request nothing is scoped, so seeders/jobs must set `tenantUuid` explicitly.
 */
export default class BaseTenantModel extends BaseModel {
  @column({ serializeAs: null })
  declare tenantUuid: Tenant['uuid']

  @belongsTo(() => Tenant)
  declare tenant: BelongsTo<typeof Tenant>

  @beforeCreate()
  static assignTenant(model: BaseTenantModel) {
    if (model.tenantUuid) return
    const tenantUuid = currentTenantUuid()
    if (!tenantUuid)
      throw new Exception(`tenantUuid is required to create ${model.constructor.name}`)
    model.tenantUuid = tenantUuid
  }

  @beforeFind()
  @beforeFetch()
  static scopeToTenant(query: TenantQuery) {
    const tenantUuid = currentTenantUuid()
    // Table-qualified so it still works when the query joins other tenant tables
    if (tenantUuid) query.where(`${query.model.table}.tenant_uuid`, tenantUuid)
  }

  @beforePaginate()
  static scopePaginationToTenant([countQuery, query]: [TenantQuery, TenantQuery]) {
    BaseTenantModel.scopeToTenant(countQuery)
    BaseTenantModel.scopeToTenant(query)
  }
}
