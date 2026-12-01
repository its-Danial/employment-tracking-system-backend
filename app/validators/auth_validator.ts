import vine from '@vinejs/vine'
import { newPasswordRule, passwordRule } from '#validators/common_validator'

export const loginValidator = vine.compile(
  vine.object({
    email: vine.string().trim().toLowerCase().email(),
    password: passwordRule,
    rememberMe: vine.boolean().optional(),
  })
)

/** Forgot password */
export const emailOnlyValidator = vine.compile(
  vine.object({
    email: vine.string().trim().toLowerCase().email(),
  })
)

/** The token from an emailed link */
const linkToken = () => vine.string().trim().minLength(20).maxLength(100)

export const resetPasswordValidator = vine.compile(
  vine.object({
    token: linkToken(),
    password: newPasswordRule,
  })
)
