import factory from '@adonisjs/lucid/factories'
import Trade from '#models/trade'

/**
 * `tenantUuid` must be merged in
 */
export const TradeFactory = factory
  .define(Trade, async ({ faker }) => {
    return {
      name: faker.person.jobTitle(),
      description: faker.lorem.sentence(),
    }
  })
  .build()
