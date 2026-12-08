import vine from '@vinejs/vine'
import { CONTRACT_STATUS } from '#shared/contract'
import {
  excludeRouteRecord,
  existingUuid,
  paginationRule,
  uuid,
} from '#validators/common_validator'

export const listContractsValidator = vine.compile(
  vine.object({
    ...paginationRule(['contractNumber', 'startDate', 'createdAt'] as const).getProperties(),
    status: vine.enum(Object.values(CONTRACT_STATUS)).optional(),
  })
)

const day = () => vine.date({ formats: ['YYYY-MM-DD'] })

const contractFields = (whereNot?: typeof excludeRouteRecord) => ({
  companyUuid: existingUuid('companies'),
  // Unique within the company (tenant)
  contractNumber: vine
    .string()
    .trim()
    .minLength(2)
    .maxLength(50)
    .isUnique({ table: 'contracts', column: 'contract_number', whereNot }),
  title: vine.string().trim().minLength(2).maxLength(150),
  status: vine.enum(Object.values(CONTRACT_STATUS)),
  startDate: day().nullable().optional(),
  endDate: day().afterOrSameAs('startDate').nullable().optional(),
  note: vine.string().trim().maxLength(2000).nullable().optional(),
  demandLetterDate: day().nullable().optional(),
  permissionNumber: vine.string().trim().minLength(2).maxLength(50).nullable().optional(),
  permissionDate: day().afterOrSameAs('demandLetterDate').nullable().optional(),
  /** One line per trade. A visa with a uuid is an existing one being edited. */
  visas: vine
    .array(
      vine.object({
        uuid: uuid().optional(),
        tradeUuid: existingUuid('trades'),
        visaNumber: vine.string().trim().minLength(3).maxLength(30),
        totalVisas: vine.number().withoutDecimals().min(1).max(10_000),
        note: vine.string().trim().maxLength(500).nullable().optional(),
      })
    )
    .maxLength(100)
    .distinct('visaNumber'),
})

export const contractValidator = vine.compile(vine.object(contractFields()))

export const updateContractValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('contracts') }),
    ...contractFields(excludeRouteRecord),
  })
)

export const contractParamsValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('contracts') }) })
)
