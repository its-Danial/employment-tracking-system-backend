import vine from '@vinejs/vine'
import {
  BILLED_TO,
  CANDIDATE_MEDICAL_STATUS,
  CANDIDATE_STAGE_ORDER,
  CANDIDATE_STEP,
  CANDIDATE_VISA_STATUS,
} from '#shared/candidate'
import { lookupHash } from '#utils/sensitive_data'
import { excludeRouteRecord, existingUuid, paginationRule } from '#validators/common_validator'

export const listCandidatesValidator = vine.compile(
  vine.object({
    ...paginationRule(['name', 'createdAt', 'updatedAt', 'flightDate'] as const).getProperties(),
    stage: vine.enum(CANDIDATE_STAGE_ORDER).optional(),
    agentUuid: vine.string().uuid().optional(),
    companyUuid: vine.string().uuid().optional(),
    tradeUuid: vine.string().uuid().optional(),
    /** Only candidates who are medically unfit or had their visa rejected */
    needsAttention: vine.boolean().optional(),
    /** Only candidates with a passport or medical expired or running out */
    expiring: vine.boolean().optional(),
  })
)

export const getCandidateValidator = vine.compile(
  vine.object({ params: vine.object({ uuid: existingUuid('candidates') }) })
)

/** `YYYY-MM-DD`, what the frontend date pickers send */
const day = () => vine.date({ formats: ['YYYY-MM-DD'] })

/**
 * Same fields for create and update. Passport and CNIC are unique within the company, an update
 * excludes the candidate being edited.
 */
const candidateFields = (whereNot?: typeof excludeRouteRecord) => ({
  name: vine.string().trim().minLength(2).maxLength(100),
  fatherName: vine.string().trim().minLength(2).maxLength(100),
  dateOfBirth: day().beforeOrEqual('today'),
  passportNumber: vine
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}\d{7}$/)
    .isUnique({
      table: 'candidates',
      column: 'passport_number_hash',
      transform: lookupHash,
      whereNot,
    }),
  // An expired passport can still be recorded, the candidate then shows a warning
  passportExpiryDate: day().afterField('dateOfBirth'),
  cnicNumber: vine
    .string()
    .trim()
    .regex(/^\d{5}-\d{7}-\d$/)
    .isUnique({ table: 'candidates', column: 'cnic_number_hash', transform: lookupHash, whereNot }),
  phoneNumber: vine.string().trim().maxLength(30).nullable().optional(),
  agentUuid: existingUuid('agents').nullable().optional(),
  billedTo: vine.enum(Object.values(BILLED_TO)).optional(),
  contractVisaUuid: existingUuid('contract_visas').nullable().optional(),
  notes: vine.string().trim().maxLength(2000).nullable().optional(),
})

export const createCandidateValidator = vine.compile(
  vine.object({
    ...candidateFields(),
    agentCharge: vine
      .object({
        amount: vine.number().withoutDecimals().min(1).max(10_000_000),
        description: vine.string().trim().minLength(1).maxLength(120),
      })
      .nullable()
      .optional(),
  })
)

export const updateCandidateValidator = vine.compile(
  vine.object({
    params: vine.object({ uuid: existingUuid('candidates') }),
    ...candidateFields(excludeRouteRecord),
  })
)

/**
 * One shape per step, picked by `step`. Whether the step applies to the candidate's current
 * stage is checked by the service.
 */
const steps = vine.group([
  vine.group.if((data) => data.step === CANDIDATE_STEP.medical, {
    step: vine.literal(CANDIDATE_STEP.medical),
    medicalDate: day().beforeOrEqual('today'),
    medicalStatus: vine.enum([CANDIDATE_MEDICAL_STATUS.fit, CANDIDATE_MEDICAL_STATUS.unfit]),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.eNumberApplication, {
    step: vine.literal(CANDIDATE_STEP.eNumberApplication),
    eNumberApplicationDate: day().beforeOrEqual('today'),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.eNumberIssue, {
    step: vine.literal(CANDIDATE_STEP.eNumberIssue),
    eNumber: vine.string().trim().minLength(3).maxLength(30),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.dropbox, {
    step: vine.literal(CANDIDATE_STEP.dropbox),
    dropboxSubmissionDate: day().beforeOrEqual('today'),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.visa, {
    step: vine.literal(CANDIDATE_STEP.visa),
    visaStatus: vine.enum([CANDIDATE_VISA_STATUS.issued, CANDIDATE_VISA_STATUS.rejected]),
    visaIssuedDate: day()
      .beforeOrEqual('today')
      .nullable()
      .optional()
      .requiredWhen('visaStatus', '=', CANDIDATE_VISA_STATUS.issued),
    contractVisaUuid: existingUuid('contract_visas').nullable().optional(),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.protector, {
    step: vine.literal(CANDIDATE_STEP.protector),
    protectorDate: day().beforeOrEqual('today'),
    protectorRegistrationNumber: vine.string().trim().maxLength(50).nullable().optional(),
    insurancePolicyNumber: vine.string().trim().maxLength(50).nullable().optional(),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.flight, {
    step: vine.literal(CANDIDATE_STEP.flight),
    flightDate: day(),
    flightNumber: vine.string().trim().toUpperCase().minLength(3).maxLength(10),
  }),
  vine.group.if((data) => data.step === CANDIDATE_STEP.departure, {
    step: vine.literal(CANDIDATE_STEP.departure),
    fileDeliveredDate: day().beforeOrEqual('today').nullable().optional(),
  }),
])

export const recordCandidateStepValidator = vine.compile(
  vine
    .object({
      params: vine.object({ uuid: existingUuid('candidates') }),
      step: vine.enum(Object.values(CANDIDATE_STEP)),
    })
    .merge(steps)
)
