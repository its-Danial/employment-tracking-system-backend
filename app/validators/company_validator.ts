import vine from '@vinejs/vine'
import { excludeRouteRecord, existingUuid, paginationRule } from '#validators/common_validator'

export const listCompaniesValidator = vine.compile(paginationRule(['name', 'createdAt'] as const))

/** Employer names are unique within a company */
const companyFields = (whereNot?: typeof excludeRouteRecord) => ({
  name: vine
    .string()
    .trim()
    .minLength(2)
    .maxLength(150)
    .isUnique({ table: 'companies', column: 'name', whereNot }),
  arabicName: vine.string().trim().maxLength(150).nullable().optional(),
  country: vine.string().trim().minLength(2).maxLength(60),
  companyWebsite: vine.string().trim().url().nullable().optional(),
  contactInfo: vine.string().trim().maxLength(500).nullable().optional(),
})

export const companyValidator = vine.compile(vine.object(companyFields()))

export const updateCompanyValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('companies') }),
    ...companyFields(excludeRouteRecord),
  })
)

export const companyParamsValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('companies') }) })
)
