import factory from '@adonisjs/lucid/factories'
import { TENANT_DEFAULT_COLOR } from '#constants/tenant/color'
import Tenant from '#models/tenant'

export const TenantFactory = factory
  .define(Tenant, async ({ faker }) => {
    return {
      name: faker.company.name(),
      subdomain: faker.internet.domainWord().toLowerCase(),
      companyWebsite: faker.internet.url(),
      contactEmail: faker.internet.email().toLowerCase(),
      contactPhone: faker.phone.number({ style: 'international' }),
      address: faker.location.streetAddress(),
      isActive: true,
      color: TENANT_DEFAULT_COLOR,
      logoUrl: null, // Random image URLs would make the browser call a third party
      tagline: faker.company.buzzPhrase(),
      description: faker.lorem.paragraph(),
    }
  })
  .build()
