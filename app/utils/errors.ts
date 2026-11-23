import { Exception } from '@adonisjs/core/exceptions'
import { HttpContext } from '@adonisjs/core/http'
import { errors } from '@vinejs/vine'

const translate = (key: string, data?: Record<string, unknown>) =>
  HttpContext.get()?.i18n.t(key, data) ?? key

/**
 * A 422 shaped like the validators' errors, so the form shows it under the field.
 * `rule` is a key in resources/lang/<lang>/validator.json (shared.messages).
 */
export function fieldError(field: string, rule: string, data?: Record<string, unknown>) {
  const message = translate(`validator.shared.messages.${rule}`, data)
  return new errors.E_VALIDATION_ERROR([{ field, message, rule }])
}

/**
 * A 409 for a change that clashes with other data, e.g. deleting an agent who still has
 * candidates. `key` is in resources/lang/<lang>/errors.json, the frontend shows the message.
 */
export function conflictError(key: string, data?: Record<string, unknown>) {
  return new Exception(translate(`errors.${key}`, data), { status: 409, code: key })
}
