import vine from '@vinejs/vine'
import { CONTRACT_STATUS } from '#shared/contract'
import { paginationRule } from '#validators/common_validator'

/**
 * Lists of the reference records candidates are linked to: employers, their contracts and agents
 */
export const listCompaniesValidator = vine.compile(paginationRule(['name', 'createdAt'] as const))

export const listContractsValidator = vine.compile(
  vine.object({
    ...paginationRule(['contractNumber', 'startDate', 'createdAt'] as const).getProperties(),
    status: vine.enum(Object.values(CONTRACT_STATUS)).optional(),
  })
)

export const listAgentsValidator = vine.compile(paginationRule(['name', 'createdAt'] as const))
