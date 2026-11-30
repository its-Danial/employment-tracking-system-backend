import vine from '@vinejs/vine'
import { passwordRule } from '#validators/common_validator'

export const loginValidator = vine.compile(
  vine.object({
    email: vine.string().trim().toLowerCase().email(),
    password: passwordRule,
    rememberMe: vine.boolean().optional(),
  })
)

/**
 * Self registration must never accept role/isActive, otherwise anyone can sign up as an admin
 */
export const registerValidator = vine.compile(
  vine.object({
    fullName: vine.string().minLength(2).maxLength(100),
    email: vine.string().trim().toLowerCase().email().isUnique({ table: 'users', column: 'email' }),
    password: passwordRule,
  })
)

/** Forgot password and resending the verification email */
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
    password: passwordRule,
  })
)

export const verifyEmailValidator = vine.compile(
  vine.object({
    token: linkToken(),
  })
)
