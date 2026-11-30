import vine from '@vinejs/vine'
import { existingUuid, paginationRule } from '#validators/common_validator'

export const listAgentsValidator = vine.compile(
  paginationRule(['name', 'createdAt', 'balance', 'overdue'] as const)
)

export const agentValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(100),
    contactPhone: vine.string().trim().maxLength(30).nullable().optional(),
    contactEmail: vine.string().trim().toLowerCase().email().nullable().optional(),
    hireDate: vine
      .date({ formats: ['YYYY-MM-DD'] })
      .beforeOrEqual('today')
      .nullable()
      .optional(),
    notes: vine.string().trim().maxLength(2000).nullable().optional(),
    isActive: vine.boolean(),
    candidateFee: vine.number().withoutDecimals().min(0).max(10_000_000).nullable().optional(),
    paymentTermsDays: vine.number().withoutDecimals().min(0).max(365).optional(),
  })
)

export const agentParamsValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('agents') }) })
)
