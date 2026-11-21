import factory from '@adonisjs/lucid/factories'
import ContractVisa from '#models/contract_visa'

/**
 * `tenantUuid`, `contractUuid` and `tradeUuid` must be merged in
 */
export const ContractVisaFactory = factory
  .define(ContractVisa, async ({ faker }) => {
    return {
      visaNumber: faker.string.numeric(10),
      totalVisas: faker.number.int({ min: 5, max: 30 }),
      allocatedVisas: 0,
      note: null,
    }
  })
  .build()
