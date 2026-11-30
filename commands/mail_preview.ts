import { mkdir, writeFile } from 'node:fs/promises'
import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import AccountMail, { type AccountMailKind } from '#mails/account_mail'
import Tenant from '#models/tenant'
import User from '#models/user'

const KINDS: AccountMailKind[] = ['reset_password', 'verify_email', 'welcome']
const LOCALES = ['en', 'ur']

/**
 * Renders every account email in every language to HTML files, for checking the design in a
 * browser. Uses made-up data, nothing is saved or sent. Development only.
 *
 * @example node ace mail:preview --color "#1d3f8f"
 */
export default class MailPreview extends BaseCommand {
  static commandName = 'mail:preview'
  static description = 'Render the account emails to tmp/mail-previews'
  static options: CommandOptions = { startApp: true }

  @flags.string({ description: 'Company colour to preview with, e.g. "#1d3f8f"' })
  declare color?: string

  async run() {
    if (this.app.inProduction) {
      this.logger.error('mail:preview is for development only')
      this.exitCode = 1
      return
    }

    const tenant = new Tenant().merge({
      name: 'Al-Hazam',
      subdomain: 'al-hazam',
      color: this.color ?? null,
    })
    const user = new User().merge({ fullName: 'Usman Akhtar', email: 'usman@al-hazam.test' })
    const folder = this.app.makePath('tmp/mail-previews')
    await mkdir(folder, { recursive: true })

    for (const kind of KINDS) {
      for (const locale of LOCALES) {
        const link = `http://al-hazam.localhost:5174/auth/${kind}?token=preview-token-preview-token`
        const mail = new AccountMail(user, tenant, kind, link, locale)
        await mail.buildWithContents()
        const file = `${folder}/${kind}-${locale}.html`
        await writeFile(file, mail.message.toJSON().message.html as string)
        this.logger.info(`Wrote ${this.app.relativePath(file)}`)
      }
    }
  }
}
