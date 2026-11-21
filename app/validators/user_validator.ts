import vine from '@vinejs/vine'
import { excludeRouteRecord, existingUuid, passwordRule } from '#validators/common_validator'

export const createUserValidator = vine.compile(
  vine.object({
    fullName: vine.string().trim().minLength(2).maxLength(100),
    email: vine.string().trim().toLowerCase().email().isUnique({ table: 'users', column: 'email' }),
    password: passwordRule,
    roleUuid: existingUuid('roles').nullable().optional(),
    isActive: vine.boolean().optional(),
  })
)

export const updateUserValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('users') }),
    fullName: vine.string().trim().minLength(2).maxLength(100).optional(),
    email: vine
      .string()
      .trim()
      .toLowerCase()
      .email()
      .isUnique({ table: 'users', column: 'email', whereNot: excludeRouteRecord })
      .optional(),
    password: passwordRule.optional(),
    roleUuid: existingUuid('roles').nullable().optional(),
    isActive: vine.boolean().optional(),
  })
)

export const getUserValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('users') }) })
)

export const deleteUserValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('users') }) })
)
