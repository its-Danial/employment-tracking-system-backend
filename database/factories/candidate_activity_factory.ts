import factory from '@adonisjs/lucid/factories'
import CandidateActivity from '#models/candidate_activity'

/**
 * `tenantUuid`, `candidateUuid`, `performedByUuid` and `activityType` must be merged in
 */
export const CandidateActivityFactory = factory
  .define(CandidateActivity, async ({ faker }) => {
    return {
      description: faker.lorem.sentence(),
      oldValue: null,
      newValue: null,
    }
  })
  .build()
