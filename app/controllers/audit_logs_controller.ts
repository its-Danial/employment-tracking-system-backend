import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AuditService } from '#services/audit_service'
import { AUDIT_ACTION } from '#shared/audit'
import AuditLogTransformer from '#transformers/audit_log_transformer'
import { listAuditLogsValidator } from '#validators/audit_validator'

@inject()
export default class AuditLogsController {
  constructor(protected auditService: AuditService) {}

  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 50,
      ...filters
    } = await request.validateUsing(listAuditLogsValidator)
    const logs = await this.auditService.paginate(filters, page, perPage)
    // Opening the log or changing its filters, not every page turn
    if (page === 1) await this.auditService.record(AUDIT_ACTION.auditViewed)
    return serialize(AuditLogTransformer.paginate(logs.all(), logs.getMeta()))
  }
}
