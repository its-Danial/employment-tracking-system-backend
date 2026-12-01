import { Exception } from '@adonisjs/core/exceptions'
import { HttpContext } from '@adonisjs/core/http'
import mail from '@adonisjs/mail/services/main'
import AccountMail, { type AccountMailKind } from '#mails/account_mail'
import type Tenant from '#models/tenant'
import User from '#models/user'
import UserToken, { USER_TOKEN_TYPE } from '#models/user_token'
import { companyLink } from '#utils/app_links'

const RESET_VALID_FOR = { hours: 1 }

const invalidLink = () => {
  const message = HttpContext.get()?.i18n.t('errors.E_INVALID_LINK') ?? 'Invalid link'
  return new Exception(message, { status: 400, code: 'E_INVALID_LINK' })
}

/**
 * Password reset and welcome emails. Sent with `sendLater`, so the request doesn't wait on SMTP.
 * Failed sends are logged from start/events.ts.
 */
export class AccountService {
  /** Sends a reset link to an active user. Says nothing about whether the email exists. */
  async requestPasswordReset(tenant: Tenant, email: string) {
    const user = await User.findBy('email', email)
    if (!user?.isActive) return
    const token = await UserToken.issue(user, USER_TOKEN_TYPE.passwordReset, RESET_VALID_FOR)
    await this.send(user, tenant, 'reset_password', '/auth/reset-password', token)
  }

  /** Sets the new password and logs the user out everywhere */
  async resetPassword(token: string, password: string) {
    const record = await UserToken.findValid(token, USER_TOKEN_TYPE.passwordReset)
    if (!record?.user.isActive) throw invalidLink()

    const user = record.user
    user.password = password
    await user.save()
    await record.delete()
    for (const accessToken of await User.accessTokens.all(user)) {
      await User.accessTokens.delete(user, accessToken.identifier)
    }
    return user
  }

  /** Demo companies are skipped: their staff have made-up addresses */
  async sendWelcome(user: User, tenant: Tenant) {
    if (tenant.isDemo) return
    await this.send(user, tenant, 'welcome', '/auth/login', null)
  }

  private async send(
    user: User,
    tenant: Tenant,
    kind: AccountMailKind,
    path: string,
    token: string | null
  ) {
    const link = companyLink(tenant, path, token ? { token } : {})
    const locale = HttpContext.get()?.i18n.locale ?? 'en'
    await mail.sendLater(new AccountMail(user, tenant, kind, link, locale))
  }
}
