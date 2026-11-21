import factory from '@adonisjs/lucid/factories'
import Company from '#models/company'

export const GULF_COUNTRIES = [
  'Saudi Arabia',
  'United Arab Emirates',
  'Qatar',
  'Oman',
  'Kuwait',
  'Bahrain',
] as const

/**
 * `tenantUuid` must be merged in
 */
export const CompanyFactory = factory
  .define(Company, async ({ faker }) => {
    return {
      name: `${faker.company.name()} ${faker.helpers.arrayElement(['Contracting', 'Trading', 'Group', 'Est.'])}`,
      arabicName: null,
      companyWebsite: faker.internet.url(),
      contactInfo: faker.phone.number({ style: 'international' }),
      country: faker.helpers.arrayElement(GULF_COUNTRIES),
    }
  })
  .build()
