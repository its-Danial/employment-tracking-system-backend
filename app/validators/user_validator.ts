import vine from '@vinejs/vine'
import { existingUuid, newPasswordRule, uuid } from '#validators/common_validator'

/**
 * Users of one company. Email uniqueness and the role belonging to the company are checked by
 * TeamService, which knows the company even on the platform routes.
 */
const userFields = {
  fullName: vine.string().trim().minLength(2).maxLength(100),
  email: vine.string().trim().toLowerCase().email(),
  password: newPasswordRule,
  roleUuid: uuid().nullable().optional(),
  isActive: vine.boolean().optional(),
}

export const createUserValidator = vine.compile(vine.object(userFields))

export const updateUserValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('users') }),
    fullName: userFields.fullName.optional(),
    email: userFields.email.optional(),
    password: newPasswordRule.optional(),
    roleUuid: userFields.roleUuid,
    isActive: userFields.isActive,
  })
)

export const userParamsValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('users') }) })
)
