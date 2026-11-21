import factory from '@adonisjs/lucid/factories'
import User from '#models/user'

export const USER_FACTORY_PASSWORD = 'Password@123'

/**
 * `tenantUuid` (and usually `roleUuid`) must be merged in, e.g. `UserFactory.merge({ tenantUuid })`
 */
export const UserFactory = factory
  .define(User, async ({ faker }) => {
    return {
      fullName: faker.person.fullName(),
      email: faker.internet.email().toLowerCase(),
      password: USER_FACTORY_PASSWORD,
      isActive: true,
    }
  })
  .state('inactive', (user) => {
    user.isActive = false
  })
  .build()
