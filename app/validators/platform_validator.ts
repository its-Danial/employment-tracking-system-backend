import vine from '@vinejs/vine'
import { RESERVED_SUBDOMAINS } from '#shared/platform'
import { existingUuid, passwordRule } from '#validators/common_validator'

const hexColorRule = vine.string().regex(/^#[\da-f]{6}$/i)

export const createTenantValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(100),
    subdomain: vine
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z\d](?:[a-z\d-]{0,28}[a-z\d])?$/)
      .notIn([...RESERVED_SUBDOMAINS])
      .isUnique({ table: 'tenants', column: 'subdomain', global: true }),
    contactEmail: vine.string().trim().toLowerCase().email(),
    contactPhone: vine.string().trim().maxLength(30).nullable().optional(),
    companyWebsite: vine.string().trim().url().nullable().optional(),
    color: hexColorRule.nullable().optional(),
    admin: vine.object({
      fullName: vine.string().trim().minLength(2).maxLength(100),
      email: vine.string().trim().toLowerCase().email(),
      password: passwordRule,
    }),
  })
)

export const updateTenantValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('tenants') }),
    name: vine.string().trim().minLength(2).maxLength(100).optional(),
    contactEmail: vine.string().trim().toLowerCase().email().optional(),
    contactPhone: vine.string().trim().maxLength(30).nullable().optional(),
    companyWebsite: vine.string().trim().url().nullable().optional(),
    color: hexColorRule.nullable().optional(),
    isActive: vine.boolean().optional(),
  })
)
