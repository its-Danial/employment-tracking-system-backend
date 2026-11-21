import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import { FIRST_NAMES, LAST_NAMES } from '#database/factories/candidate_factory'
import Agent from '#models/agent'

/**
 * `tenantUuid` must be merged in
 */
export const AgentFactory = factory
  .define(Agent, async ({ faker }) => {
    return {
      name: `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`,
      contactPhone: `+92 3${faker.string.numeric(2)} ${faker.string.numeric(7)}`,
      contactEmail: faker.helpers.maybe(() => faker.internet.email().toLowerCase()) ?? null,
      commissionRate: faker.number.float({ min: 0.02, max: 0.1, fractionDigits: 2 }),
      fee: faker.number.int({ min: 10, max: 50 }) * 1000,
      hireDate: DateTime.fromJSDate(faker.date.past({ years: 5 })),
      notes: null,
      isActive: faker.datatype.boolean({ probability: 0.9 }),
    }
  })
  .build()
