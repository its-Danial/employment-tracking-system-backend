import { setTimeout as sleep } from 'node:timers/promises'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { AccountService } from '#services/account_service'
import { AuditService } from '#services/audit_service'
import { UserService } from '#services/user_service'
import type { SuccessResponse } from '#shared/api'
import { AUDIT_ACTION } from '#shared/audit'
import type { AuthSession } from '#shared/entities'
import UserTransformer from '#transformers/user_transformer'
import {
  emailOnlyValidator,
  loginValidator,
  resetPasswordValidator,
} from '#validators/auth_validator'

@inject()
export default class AuthController {
  constructor(
    protected userService: UserService,
    protected accountService: AccountService,
    protected auditService: AuditService
  ) {}

  /**
   * Always 204, so the form can't be used to find which emails have accounts. A real account
   * does a little more database work, so every answer takes at least 300 ms to hide that too.
   */
  async forgotPassword({ request, response, tenant }: HttpContext) {
    const { email } = await request.validateUsing(emailOnlyValidator)
    await Promise.all([this.accountService.requestPasswordReset(tenant, email), sleep(300)])
    return response.noContent()
  }

  async resetPassword({ request, response }: HttpContext) {
    const { token, password } = await request.validateUsing(resetPasswordValidator)
    const user = await this.accountService.resetPassword(token, password)
    await this.auditService.record(AUDIT_ACTION.passwordReset, { user })
    return response.noContent()
  }

  /**
   * 5 failed attempts for the same account from the same IP block that IP for 15 minutes.
   * 20 failed attempts from any number of IPs block the account for an hour, so spreading a
   * password guess over many addresses doesn't get around the first limit.
   * A successful login resets both counters.
   */
  async login({ request, response, tenant, i18n }: HttpContext) {
    const { email, password, rememberMe } = await request.validateUsing(loginValidator)

    const perIp = limiter.use({ requests: 5, duration: '15 mins', blockDuration: '15 mins' })
    const perAccount = limiter.use({ requests: 20, duration: '1 hour', blockDuration: '1 hour' })
    const ipKey = `login:${tenant.uuid}:${request.ip()}:${email}`
    const accountKey = `login-account:${tenant.uuid}:${email}`

    const tooManyAttempts = async (availableIn: number) => {
      await this.auditService.record(AUDIT_ACTION.loginFailed, { email })
      const minutes = Math.ceil(availableIn / 60)
      return response.header('Retry-After', availableIn).tooManyRequests({
        message: i18n.t('errors.E_TOO_MANY_LOGIN_ATTEMPTS', { minutes }),
      })
    }

    if (await perAccount.isBlocked(accountKey)) {
      return tooManyAttempts(await perAccount.availableIn(accountKey))
    }

    const [throttleError, user] = await perIp
      .penalize(ipKey, () => this.userService.verifyCredentials(email, password))
      .catch(async (error) => {
        await this.auditService.record(AUDIT_ACTION.loginFailed, { email })
        // Going over the limit throws and blocks the account, the next attempt sees the block
        await perAccount.consume(accountKey).catch(() => {})
        throw error
      })
    if (throttleError) return tooManyAttempts(throttleError.response.availableIn)

    await perAccount.delete(accountKey)
    await this.auditService.record(AUDIT_ACTION.login, { user })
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
    await this.auditService.record(AUDIT_ACTION.logout)
    return response.noContent()
  }

  /** Signs the user out on every other device, this one stays logged in */
  async logoutOthers({ response, auth }: HttpContext) {
    const user = auth.getUserOrFail()
    await db
      .from('auth_access_tokens')
      .where('tokenable_id', user.uuid)
      .whereNot('id', String(user.currentAccessToken.identifier))
      .delete()
    await this.auditService.record(AUDIT_ACTION.signedOutOthers)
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
}
