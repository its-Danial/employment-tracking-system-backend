import type { UUID } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { AuditService } from '#services/audit_service'
import type { AuditAction } from '#shared/audit'

/**
 * Adds an activity log entry once the request has succeeded, so a refused or failed request
 * isn't logged as done. The record is the route's `:uuid`, or for a create, the new record.
 * Must run after the `auth` middleware.
 *
 * @example router.get('candidates/:uuid', ...).use(middleware.audit(AUDIT_ACTION.candidateViewed))
 */
@inject()
export default class AuditMiddleware {
  constructor(protected auditService: AuditService) {}

  async handle(ctx: HttpContext, next: NextFn, action: AuditAction) {
    await next()
    if (ctx.response.getStatus() >= 400) return
    const subjectUuid = (ctx.params.uuid as UUID | undefined) ?? createdUuid(ctx)
    await this.auditService.record(action, { subjectUuid })
  }
}

/** The uuid in a `{ data: { uuid } }` response */
function createdUuid(ctx: HttpContext): UUID | null {
  const body = ctx.response.getBody() as { data?: { uuid?: UUID } } | undefined
  return body?.data?.uuid ?? null
}
