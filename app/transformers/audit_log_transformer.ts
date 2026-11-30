import { BaseTransformer } from '@adonisjs/core/transformers'
import type AuditLogModel from '#models/audit_log'
import type { AuditLogEntry } from '#shared/entities'

/**
 * Needs `$extras.subjectLabel`, set by AuditService.paginate
 */
export default class AuditLogTransformer extends BaseTransformer<AuditLogModel> {
  toObject(): AuditLogEntry {
    const { subjectType, subjectUuid } = this.resource
    return {
      uuid: this.resource.uuid,
      action: this.resource.action,
      user: {
        uuid: this.resource.userUuid,
        fullName: this.resource.userName,
        email: this.resource.userEmail,
      },
      byPlatform: this.resource.byPlatform,
      subject:
        subjectType && subjectUuid
          ? {
              type: subjectType,
              uuid: subjectUuid,
              label: this.resource.$extras.subjectLabel ?? null,
            }
          : null,
      ipAddress: this.resource.ipAddress,
      userAgent: this.resource.userAgent,
      createdAt: this.resource.createdAt.toISO()!,
    }
  }
}
