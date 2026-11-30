import i18nManager from '@adonisjs/i18n/services/main'
import { BaseMail } from '@adonisjs/mail'
import type Tenant from '#models/tenant'
import type User from '#models/user'

/** The account emails, each has its texts under `emails.<kind>` in resources/lang */
export type AccountMailKind = 'reset_password' | 'verify_email' | 'welcome'

/** Passport green, used when the company hasn't picked a colour */
const DEFAULT_COLOR = '#0e4a3a'

/** "Al-Hazam (Demo)" → "AH", like the company mark in the app */
const initialsOf = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('')

/**
 * White or ink text on the company colour, whichever reads better. A company can pick a light
 * colour, and white on it would fail contrast.
 */
function textOn(hex: string) {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
  // Contrast against white is (1.05) / (L + 0.05), so white wins while L stays under ~0.18
  return luminance < 0.18 ? '#ffffff' : '#0f1714'
}

/**
 * Emails about a staff member's own account: a heading, a short paragraph and one button.
 * Written in the language the request came in, branded with the company's name and colour.
 */
export default class AccountMail extends BaseMail {
  constructor(
    readonly user: User,
    readonly tenant: Tenant,
    readonly kind: AccountMailKind,
    readonly link: string,
    readonly locale: string
  ) {
    super()
  }

  prepare() {
    const i18n = i18nManager.locale(this.locale)
    const data = {
      company: this.tenant.name,
      name: this.user.fullName ?? this.user.email,
      email: this.user.email,
    }
    const t = (key: string) => i18n.t(`emails.${this.kind}.${key}`, data)
    const content = {
      heading: t('heading'),
      body: t('body'),
      action: t('action'),
      note: t('note'),
      link: this.link,
    }
    const color = this.tenant.color ?? DEFAULT_COLOR
    const rtl = i18n.locale === 'ur'

    this.message
      .to(this.user.email)
      .subject(t('subject'))
      .htmlView('emails/account', {
        ...content,
        linkHint: i18n.t('emails.linkHint'),
        footer: i18n.t('emails.footer', data),
        company: this.tenant.name,
        initials: initialsOf(this.tenant.name),
        color,
        onColor: textOn(color),
        lang: i18n.locale,
        dir: rtl ? 'rtl' : 'ltr',
        start: rtl ? 'right' : 'left',
        lineHeight: rtl ? '1.75' : '1.5',
      })
      .text(
        [content.heading, content.body, `${content.action}: ${content.link}`, content.note].join(
          '\n\n'
        )
      )
  }
}
