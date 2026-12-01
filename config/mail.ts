import { defineConfig, transports } from '@adonisjs/mail'
import env from '#start/env'

/**
 * SMTP, so the provider can be swapped from the env. Locally Mailpit
 * (`brew services start mailpit`, inbox on http://localhost:8025).
 */
const username = env.get('SMTP_USERNAME')
const password = env.get('SMTP_PASSWORD')

const mailConfig = defineConfig({
  default: env.get('MAIL_MAILER'),

  from: {
    address: env.get('MAIL_FROM_ADDRESS'),
    name: env.get('MAIL_FROM_NAME'),
  },

  mailers: {
    smtp: transports.smtp({
      host: env.get('SMTP_HOST'),
      port: env.get('SMTP_PORT'),
      // Port 465 is TLS from the start, other ports upgrade with STARTTLS when offered
      secure: env.get('SMTP_PORT') === 465,
      auth: username && password ? { type: 'login', user: username, pass: password } : undefined,
      // Nodemailer waits minutes by default, which keeps a dead connection in the queue
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    }),
  },
})

export default mailConfig

declare module '@adonisjs/mail/types' {
  export interface MailersList extends InferMailers<typeof mailConfig> {}
}
