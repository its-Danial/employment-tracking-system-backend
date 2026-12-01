import type { UUID } from 'node:crypto'
import vine from '@vinejs/vine'

/** Logging in. Older accounts may still have an 8 character password. */
export const passwordRule = vine.string().minLength(8).maxLength(100)

/** Setting a password: a reset, a new user or a password change */
export const newPasswordRule = vine.string().minLength(10).maxLength(100)

/**
 * Any well formed uuid, typed as one. Use `existingUuid` when the record must exist in the
 * current company.
 */
export const uuid = () =>
  vine
    .string()
    .uuid()
    .transform((value) => value as UUID)

/**
 * A uuid of an existing record in `table`, within the current tenant
 * @example params: vine.object({ uuid: existingUuid('trades') })
 */
export const existingUuid = (table: string) =>
  vine
    .string()
    .uuid()
    .doesExist({ table, column: 'uuid' })
    .transform((value) => value as UUID)

/**
 * `sortableColumns` is a whitelist so clients can't sort by arbitrary columns (e.g. tenant_uuid)
 * or trigger a 500 with a column that doesn't exist. Searchable columns are decided by the service.
 */
export const paginationRule = <Column extends string>(sortableColumns: readonly Column[]) =>
  vine.object({
    search: vine.string().trim().maxLength(100).optional(),
    page: vine.number().min(1).optional().requiredIfExists('perPage'),
    perPage: vine.number().min(10).max(100).optional().requiredIfExists('page'),
    sortBy: vine.enum(sortableColumns).optional(),
    sortOrder: vine.enum(['asc', 'desc']).optional(),
  })

/**
 * For `isUnique({ whereNot })` on update routes: excludes the record being updated.
 * Unique checks run even when `params.uuid` failed validation, so an invalid uuid must not reach
 * the query (Postgres throws on a malformed uuid).
 */
export const excludeRouteRecord = (data: { params?: { uuid?: unknown } }) => {
  const routeUuid = data.params?.uuid
  return typeof routeUuid === 'string' && vine.helpers.isUUID(routeUuid) ? { uuid: routeUuid } : {}
}
