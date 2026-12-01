import vine from '@vinejs/vine'
import { RESERVED_SUBDOMAINS } from '#shared/platform'
import { existingUuid, newPasswordRule, uuid } from '#validators/common_validator'

const hexColorRule = vine.string().regex(/^#[\da-f]{6}$/i)

export const createTenantValidator = vine.compile(
  vine.object({
    name: vine
      .string()
      .trim()
      .minLength(2)
      .maxLength(100)
      .isUnique({ table: 'tenants', column: 'name', global: true }),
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
    withSampleData: vine.boolean().optional(),
    admin: vine.object({
      fullName: vine.string().trim().minLength(2).maxLength(100),
      email: vine.string().trim().toLowerCase().email(),
      password: newPasswordRule,
    }),
  })
)

export const updateTenantValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('tenants') }),
    name: vine
      .string()
      .trim()
      .minLength(2)
      .maxLength(100)
      .isUnique({
        table: 'tenants',
        column: 'name',
        global: true,
        // Another company may not have it, keeping its own name is fine
        whereNot: (data) => ({ uuid: data.params.uuid }),
      })
      .optional(),
    contactEmail: vine.string().trim().toLowerCase().email().optional(),
    contactPhone: vine.string().trim().maxLength(30).nullable().optional(),
    companyWebsite: vine.string().trim().url().nullable().optional(),
    address: vine.string().trim().maxLength(255).nullable().optional(),
    color: hexColorRule.nullable().optional(),
    tagline: vine.string().trim().maxLength(120).nullable().optional(),
    description: vine.string().trim().maxLength(1000).nullable().optional(),
    isActive: vine.boolean().optional(),
  })
)

// The routes below run behind PlatformTenantMiddleware, which already checked the company exists
/** Deleting a company: its subdomain is typed again as confirmation */
export const deleteTenantValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('tenants') }),
    subdomain: vine.string().trim(),
  })
)

export const tenantParamsValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: uuid() }) })
)

/** A user of a company, from the platform page */
export const tenantUserParamsValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: uuid(), userUuid: uuid() }),
  })
)

export const createTenantUserValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: uuid() }),
    fullName: vine.string().trim().minLength(2).maxLength(100),
    email: vine.string().trim().toLowerCase().email(),
    password: newPasswordRule,
    roleUuid: uuid().nullable().optional(),
    isActive: vine.boolean().optional(),
  })
)

export const updateTenantUserValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: uuid(), userUuid: uuid() }),
    fullName: vine.string().trim().minLength(2).maxLength(100).optional(),
    email: vine.string().trim().toLowerCase().email().optional(),
    password: newPasswordRule.optional(),
    roleUuid: uuid().nullable().optional(),
    isActive: vine.boolean().optional(),
  })
)
