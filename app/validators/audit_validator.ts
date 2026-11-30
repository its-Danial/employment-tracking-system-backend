import vine from '@vinejs/vine'
import { AUDIT_ACTION } from '#shared/audit'
import { uuid } from '#validators/common_validator'

const day = () => vine.date({ formats: ['YYYY-MM-DD'] })

export const listAuditLogsValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional().requiredIfExists('perPage'),
    perPage: vine.number().min(10).max(100).optional().requiredIfExists('page'),
    userUuid: uuid().optional(),
    subjectUuid: uuid().optional(),
    action: vine.enum(Object.values(AUDIT_ACTION)).optional(),
    from: day().optional(),
    to: day().optional(),
  })
)
