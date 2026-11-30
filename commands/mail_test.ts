import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import mail from '@adonisjs/mail/services/main'
import AccountMail from '#mails/account_mail'
import Tenant from '#models/tenant'
import User from '#models/user'
import { companyLink } from '#utils/app_links'

/**
 * Sends one welcome email to check the SMTP settings, e.g. after changing provider. Uses
 * made-up company and user data, nothing is saved. Waits for the send, so errors show here.
 *
 * @example docker compose exec api node ace mail:test you@example.com
 */
export default class MailTest extends BaseCommand {
  static commandName = 'mail:test'
  static description = 'Send a test email to check the SMTP settings'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Where to send it' })
  declare to: string

  async run() {
    const tenant = new Tenant().merge({ name: 'Al-Hazam', subdomain: 'al-hazam', color: null })
    const user = new User().merge({ fullName: 'Mail test', email: this.to })
    const link = companyLink(tenant, '/auth/login')

    try {
      const response = await mail.send(new AccountMail(user, tenant, 'welcome', link, 'en'))
      this.logger.success(`Sent to ${this.to} (message id ${response.messageId})`)
    } catch (error) {
      this.logger.error(`Sending failed: ${(error as Error).message}`)
      this.exitCode = 1
    }
  }
}
