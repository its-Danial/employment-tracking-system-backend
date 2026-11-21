import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import User from '#models/user'
import { UserService } from '#services/user_service'
import type { SuccessResponse } from '#shared/api'
import type { AuthSession } from '#shared/entities'
import UserTransformer from '#transformers/user_transformer'
import { loginValidator, registerValidator } from '#validators/auth_validator'

@inject()
export default class AuthController {
  constructor(protected userService: UserService) {}

  /**
   * Self registered users get no role, so they can't see anything until an admin assigns one
   */
  async register({ request, response }: HttpContext) {
    const payload = await request.validateUsing(registerValidator)
    const user = await this.userService.createUser(payload)
    return response.created(await this.createSession(user))
  }

  /**
   * 5 failed attempts for the same account from the same IP blocks it for 15 minutes.
   * A successful login resets the counter.
   */
  async login({ request, response, tenant, i18n }: HttpContext) {
    const { email, password, rememberMe } = await request.validateUsing(loginValidator)

    const loginLimiter = limiter.use({
      requests: 5,
      duration: '15 mins',
      blockDuration: '15 mins',
    })
    const key = `login:${tenant.uuid}:${request.ip()}:${email}`

    const [throttleError, user] = await loginLimiter.penalize(key, () =>
      this.userService.verifyCredentials(email, password)
    )
    if (throttleError) {
      const minutes = Math.ceil(throttleError.response.availableIn / 60)
      return response.header('Retry-After', throttleError.response.availableIn).tooManyRequests({
        message: i18n.t('errors.E_TOO_MANY_LOGIN_ATTEMPTS', { minutes }),
      })
    }

    return response.ok(await this.createSession(user, rememberMe ? '30 days' : '12 hours'))
  }

  /**
   * Current user with role and permissions. The frontend calls this on load so permission
   * changes made by an admin apply without the user logging out.
   */
  async me({ auth, serialize }: HttpContext) {
    return serialize(UserTransformer.transform(auth.getUserOrFail()))
  }

  async logout({ response, auth }: HttpContext) {
    const user = auth.getUserOrFail()
    await User.accessTokens.delete(user, user.currentAccessToken.identifier)
    return response.noContent()
  }

  /**
   * Issues an access token and returns it with the user (role loaded, so permissions are included).
   * Without "remember me" the session lasts a working day, so a shared office computer logs out.
   */
  private async createSession(
    user: User,
    expiresIn: '30 days' | '12 hours' = '12 hours'
  ): Promise<SuccessResponse<AuthSession>> {
    await user.load('role')
    const token = await User.accessTokens.create(user, ['*'], { expiresIn })
    return {
      data: {
        user: new UserTransformer(user).toObject(),
        token: { value: token.value!.release(), expiresAt: token.expiresAt!.toISOString() },
      },
    }
  }

  // TODO:
  // - Logout all sessions for a User
  // - Logout all sessions for current Tenant
  // - Logout everywhere except current session
  // - Password reset
}
