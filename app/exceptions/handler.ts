import { ExceptionHandler, type HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * In debug mode, the exception handler will display verbose errors
   * with pretty printed stack traces.
   */
  protected debug = !app.inProduction

  /**
   * The method is used for handling errors and returning
   * response to the client
   */
  async handle(error: unknown, ctx: HttpContext) {
    // In production an unexpected error only says something went wrong. Its message can hold
    // SQL and table names; the full error is still in the logs (see report).
    if (app.inProduction && this.isUnexpected(error)) {
      return ctx.response.status(500).send({ message: ctx.i18n.t('errors.E_UNEXPECTED') })
    }
    return super.handle(error, ctx)
  }

  /**
   * The method is used to report error to the logging service or
   * the third party error monitoring service.
   *
   * @note You should not attempt to send a response from this method.
   */
  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }

  /** Not one of our own HTTP errors (validation, not found, conflict...), so a bug or a crash */
  private isUnexpected(error: unknown) {
    const status = (error as { status?: unknown } | null)?.status
    return typeof status !== 'number' || status >= 500
  }
}
