import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Candidate from '#models/candidate'
import { CANDIDATE_MEDICAL_STATUS, CANDIDATE_STAGE, CANDIDATE_VISA_STATUS } from '#shared/candidate'

export const FIRST_NAMES = [
  'Muhammad',
  'Ali',
  'Usman',
  'Bilal',
  'Hamza',
  'Imran',
  'Asif',
  'Kashif',
  'Naveed',
  'Faisal',
  'Tariq',
  'Zubair',
  'Shahid',
  'Waqas',
  'Adeel',
  'Rizwan',
  'Sajid',
  'Junaid',
  'Arshad',
  'Nadeem',
]
export const LAST_NAMES = [
  'Khan',
  'Ahmed',
  'Hussain',
  'Iqbal',
  'Malik',
  'Butt',
  'Chaudhry',
  'Raza',
  'Shah',
  'Akhtar',
  'Javed',
  'Aslam',
  'Qureshi',
  'Mirza',
  'Abbasi',
  'Rana',
  'Bhatti',
  'Sheikh',
  'Anwar',
  'Yousaf',
]

/**
 * Candidates start at the beginning of the pipeline. `tenantUuid` must be merged in.
 */
export const CandidateFactory = factory
  .define(Candidate, async ({ faker }) => {
    const pakistaniName = () =>
      `${faker.helpers.arrayElement(FIRST_NAMES)} ${faker.helpers.arrayElement(LAST_NAMES)}`

    return {
      name: pakistaniName(),
      fatherName: pakistaniName(),
      dateOfBirth: DateTime.fromJSDate(faker.date.birthdate({ mode: 'age', min: 21, max: 45 })),
      passportNumber: `${faker.string.alpha({ length: 2, casing: 'upper' })}${faker.string.numeric(7)}`,
      // Pakistani passports last 5 or 10 years, so most have a few years left
      passportExpiryDate: DateTime.fromJSDate(faker.date.soon({ days: 365 * 5 })).plus({
        months: 7,
      }),
      cnicNumber: `${faker.string.numeric(5)}-${faker.string.numeric(7)}-${faker.string.numeric(1)}`,
      phoneNumber: `+92 3${faker.string.numeric(2)} ${faker.string.numeric(7)}`,
      stage: CANDIDATE_STAGE.registered,
      medicalStatus: CANDIDATE_MEDICAL_STATUS.pending,
      visaStatus: CANDIDATE_VISA_STATUS.pending,
    }
  })
  .build()
