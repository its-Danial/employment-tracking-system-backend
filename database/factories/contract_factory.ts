import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Contract from '#models/contract'
import { CONTRACT_STATUS } from '#shared/contract'

/**
 * `tenantUuid` and `companyUuid` must be merged in
 */
export const ContractFactory = factory
  .define(Contract, async ({ faker }) => {
    const startDate = DateTime.fromJSDate(faker.date.past({ years: 1 }))
    const demandLetterDate = startDate.minus({ days: faker.number.int({ min: 20, max: 60 }) })
    const hasPermission = faker.datatype.boolean({ probability: 0.8 })

    return {
      contractNumber: `CN-${faker.string.numeric(6)}`,
      title: `${faker.helpers.arrayElement(['Construction', 'Maintenance', 'Hospitality', 'Facility management', 'Oil & gas'])} project`,
      status: faker.helpers.weightedArrayElement([
        { value: CONTRACT_STATUS.active, weight: 6 },
        { value: CONTRACT_STATUS.completed, weight: 2 },
        { value: CONTRACT_STATUS.inactive, weight: 1 },
        { value: CONTRACT_STATUS.cancelled, weight: 1 },
      ]),
      startDate,
      endDate: startDate.plus({ months: faker.number.int({ min: 6, max: 24 }) }),
      note: null,
      demandLetterDate,
      permissionNumber: hasPermission ? `PE-${faker.string.numeric(5)}/${startDate.year}` : null,
      permissionDate: hasPermission
        ? demandLetterDate.plus({ days: faker.number.int({ min: 5, max: 15 }) })
        : null,
    }
  })
  .build()
