import { DateTime } from 'luxon'
import { Exception } from '@adonisjs/core/exceptions'
import { HttpContext } from '@adonisjs/core/http'
import mail from '@adonisjs/mail/services/main'
import AccountMail, { type AccountMailKind } from '#mails/account_mail'
import type Tenant from '#models/tenant'
import User from '#models/user'
import UserToken, { USER_TOKEN_TYPE } from '#models/user_token'
import { companyLink } from '#utils/app_links'

const RESET_VALID_FOR = { hours: 1 }
const VERIFY_VALID_FOR = { hours: 24 }

const invalidLink = () => {
  const message = HttpContext.get()?.i18n.t('errors.E_INVALID_LINK') ?? 'Invalid link'
  return new Exception(message, { status: 400, code: 'E_INVALID_LINK' })
}

/**
 * The account emails: password reset, email verification after sign-up, and the welcome email
 * when an admin adds someone. Emails go out in the background (`sendLater`), so a request for
 * an unknown email answers just as fast as one for a real account.
 */
export class AccountService {
  /** Sends a reset link to an active user. Says nothing about whether the email exists. */
  async requestPasswordReset(tenant: Tenant, email: string) {
    const user = await User.findBy('email', email)
    if (!user?.isActive) return
    const token = await UserToken.issue(user, USER_TOKEN_TYPE.passwordReset, RESET_VALID_FOR)
    await this.send(user, tenant, 'reset_password', '/auth/reset-password', token)
  }

  /**
   * Sets the new password and logs the user out everywhere. Opening the link proves they own
   * the inbox, so an unverified sign-up counts as verified too.
   */
  async resetPassword(token: string, password: string) {
    const record = await UserToken.findValid(token, USER_TOKEN_TYPE.passwordReset)
    if (!record?.user.isActive) throw invalidLink()

    const user = record.user
    user.password = password
    user.emailVerifiedAt ??= DateTime.now()
    await user.save()
    await record.delete()
    for (const accessToken of await User.accessTokens.all(user)) {
      await User.accessTokens.delete(user, accessToken.identifier)
    }
  }

  async sendVerification(user: User, tenant: Tenant) {
    const token = await UserToken.issue(user, USER_TOKEN_TYPE.emailVerification, VERIFY_VALID_FOR)
    await this.send(user, tenant, 'verify_email', '/auth/verify-email', token)
  }

  /** Sends a new link if the email belongs to an unverified sign-up, otherwise does nothing */
  async resendVerification(tenant: Tenant, email: string) {
    const user = await User.findBy('email', email)
    if (!user?.isActive || user.emailVerifiedAt) return
    await this.sendVerification(user, tenant)
  }

  /** Marks the email verified and returns the user, so the caller can log them in */
  async verifyEmail(token: string) {
    const record = await UserToken.findValid(token, USER_TOKEN_TYPE.emailVerification)
    if (!record?.user.isActive) throw invalidLink()

    const user = record.user
    user.emailVerifiedAt = DateTime.now()
    await user.save()
    await record.delete()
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
    // Written in the language of the request that caused it
    const locale = HttpContext.get()?.i18n.locale ?? 'en'
    await mail.sendLater(new AccountMail(user, tenant, kind, link, locale))
  }
}
