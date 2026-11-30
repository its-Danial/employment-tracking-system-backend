import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

/**
 * Failed login. Thrown (rather than returned) so the login rate limiter counts it as a failure.
 */
export default class InvalidCredentialsException extends Exception {
  static status = 400
  static code = 'E_INVALID_CREDENTIALS'
  static message = 'Invalid email or password'

  /**
   * `identifier` picks the translated message, e.g. `errors.E_ACCOUNT_DISABLED`
   */
  constructor(protected identifier = 'errors.E_INVALID_CREDENTIALS') {
    super()
  }

  async handle(error: this, { response, i18n }: HttpContext) {
    // The code lets the login page offer the right next step, e.g. resending the verification
    const code = error.identifier.replace('errors.', '')
    response.status(error.status).send({ message: i18n.t(error.identifier), code })
  }
}
