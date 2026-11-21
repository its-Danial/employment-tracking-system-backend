import factory from '@adonisjs/lucid/factories'
import Role from '#models/role'

/**
 * `tenantUuid` must be merged in. Prefer `RoleService.createDefaultRoles()` for real role sets.
 */
export const RoleFactory = factory
  .define(Role, async ({ faker }) => {
    return {
      name: faker.person.jobTitle(),
      description: faker.lorem.sentence(),
      permissions: [],
      isSystem: false,
    }
  })
  .build()
