import type { ObjectValues } from './utils.js'

/**
 * Steps of the recruitment process, in order. A candidate's `stage` is the step they are at.
 */
export const CANDIDATE_STAGE = {
  registered: 'registered',
  medical: 'medical',
  eNumber: 'e_number',
  dropbox: 'dropbox',
  visa: 'visa',
  /** Passport stamped at the Protector of Emigrants (emigration clearance) */
  protector: 'protector',
  ticketed: 'ticketed',
  departed: 'departed',
} as const

export const CANDIDATE_STAGE_ORDER = Object.values(CANDIDATE_STAGE)

/**
 * What can be recorded next for a candidate. Each step moves them along, the API picks the one
 * that applies (see Candidate.nextStep) and sends it with the candidate.
 */
export const CANDIDATE_STEP = {
  /** Medical result, also used to record a re-test after being unfit */
  medical: 'medical',
  /** Applied for the E-Number (protector), moves them to the E-Number stage */
  eNumberApplication: 'e_number_application',
  /** The E-Number came back */
  eNumberIssue: 'e_number_issue',
  dropbox: 'dropbox',
  /** Visa issued or rejected, a rejected visa can be recorded again */
  visa: 'visa',
  /** Protector of Emigrants stamp, with the FSA registration and insurance */
  protector: 'protector',
  /** Flight booked, can be changed until departure */
  flight: 'flight',
  departure: 'departure',
} as const

export const CANDIDATE_MEDICAL_STATUS = {
  pending: 'pending',
  fit: 'fit',
  unfit: 'unfit',
} as const

export const CANDIDATE_VISA_STATUS = {
  pending: 'pending',
  issued: 'issued',
  rejected: 'rejected',
} as const

/**
 * What happened to a candidate, for their history timeline
 */
export const CANDIDATE_ACTIVITY = {
  created: 'created',
  updated: 'updated',
  stageChanged: 'stage_changed',
  medicalFit: 'medical_fit',
  medicalUnfit: 'medical_unfit',
  eNumberIssued: 'e_number_issued',
  dropboxSubmitted: 'dropbox_submitted',
  visaIssued: 'visa_issued',
  visaRejected: 'visa_rejected',
  protectorStamped: 'protector_stamped',
  flightBooked: 'flight_booked',
  departed: 'departed',
  documentUploaded: 'document_uploaded',
  documentDeleted: 'document_deleted',
  note: 'note',
} as const

export const DOCUMENT_TYPE = {
  passport: 'passport',
  cnic: 'cnic',
  photo: 'photo',
  medicalReport: 'medical_report',
  visa: 'visa',
  ticket: 'ticket',
  other: 'other',
} as const

/**
 * Upload limits, checked by the API and shown in the upload UI
 */
export const DOCUMENT_UPLOAD = {
  maxSizeMb: 10,
  extensions: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
} as const

export type CandidateStage = ObjectValues<typeof CANDIDATE_STAGE>
export type CandidateStep = ObjectValues<typeof CANDIDATE_STEP>
export type CandidateMedicalStatus = ObjectValues<typeof CANDIDATE_MEDICAL_STATUS>
export type CandidateVisaStatus = ObjectValues<typeof CANDIDATE_VISA_STATUS>
export type CandidateActivityType = ObjectValues<typeof CANDIDATE_ACTIVITY>
export type DocumentType = ObjectValues<typeof DOCUMENT_TYPE>

/**
 * Money ledger for a candidate. A charge is what they owe (service fee, medical, protector
 * fees...), a payment is money received, a refund is money given back.
 * Balance owed = charges - payments + refunds.
 */
export const PAYMENT_KIND = {
  charge: 'charge',
  payment: 'payment',
  refund: 'refund',
} as const

export const PAYMENT_METHOD = {
  cash: 'cash',
  bankTransfer: 'bank_transfer',
  cheque: 'cheque',
  mobileWallet: 'mobile_wallet',
} as const

export type PaymentKind = ObjectValues<typeof PAYMENT_KIND>
export type PaymentMethod = ObjectValues<typeof PAYMENT_METHOD>

/**
 * Who the company collects a candidate's charges from. Most candidates come through an agent,
 * who is billed and pays in instalments on their own account.
 */
export const BILLED_TO = {
  agent: 'agent',
  candidate: 'candidate',
} as const

export type BilledTo = ObjectValues<typeof BILLED_TO>

/**
 * Where an agent's charges for a candidate or contract stand, matching the aging bar: fully
 * paid, something left but not due yet, or something past its due date. An agent's payments
 * clear their charges oldest due date first.
 */
export const CHARGE_STATUS = {
  paid: 'paid',
  notDue: 'not_due',
  overdue: 'overdue',
} as const

export type ChargeStatus = ObjectValues<typeof CHARGE_STATUS>

/** Days after the charge an agent has to pay, unless the agent has their own terms */
export const DEFAULT_PAYMENT_TERMS_DAYS = 30

/**
 * How long documents stay usable. Saudi Arabia (like most Gulf countries) wants at least six
 * months left on a passport. A GAMCA medical is taken to last 90 days, not yet confirmed with
 * the office, so medical warnings are off until it is.
 */
export const DOCUMENT_VALIDITY = {
  passportMinMonths: 6,
  /** Turn on once the 90 days are confirmed */
  medicalWarnings: false as boolean,
  medicalDays: 90,
  /** Warn this many days before the medical runs out */
  medicalWarnDays: 14,
} as const

export const EXPIRY_WARNING = {
  passportExpired: 'passport_expired',
  /** Less than `passportMinMonths` left */
  passportExpiring: 'passport_expiring',
  medicalExpired: 'medical_expired',
  medicalExpiring: 'medical_expiring',
} as const

export type ExpiryWarningType = ObjectValues<typeof EXPIRY_WARNING>

/** `YYYY-MM-DD` dates only, worked out in UTC so the result doesn't depend on the time zone */
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`)
const toDate = (date: Date) => date.toISOString().slice(0, 10)

export function addDays(date: string, days: number) {
  const result = toUtc(date)
  result.setUTCDate(result.getUTCDate() + days)
  return toDate(result)
}

/** 31 August plus six months is 28 (or 29) February, not 3 March */
export function addMonths(date: string, months: number) {
  const result = toUtc(date)
  const day = result.getUTCDate()
  result.setUTCDate(1)
  result.setUTCMonth(result.getUTCMonth() + months)
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate()
  result.setUTCDate(Math.min(day, lastDay))
  return toDate(result)
}

/** The last day the medical counts, null until a fit result is recorded */
export function medicalExpiryDate(candidate: {
  medicalStatus: CandidateMedicalStatus
  medicalDate: string | null
}) {
  if (candidate.medicalStatus !== CANDIDATE_MEDICAL_STATUS.fit || !candidate.medicalDate) {
    return null
  }
  return addDays(candidate.medicalDate, DOCUMENT_VALIDITY.medicalDays)
}

/**
 * A passport expiring before `passportBefore`, or a medical expiring before `medicalBefore`,
 * gets a warning. Also used by the SQL filter.
 */
export function expiryCutoffs(today: string) {
  return {
    passportBefore: addMonths(today, DOCUMENT_VALIDITY.passportMinMonths),
    medicalBefore: addDays(today, DOCUMENT_VALIDITY.medicalWarnDays),
  }
}

/**
 * Passport and medical warnings for a candidate who hasn't departed. Never blocks a step.
 */
export function expiryWarnings(
  candidate: {
    stage: CandidateStage
    passportExpiryDate: string | null
    medicalStatus: CandidateMedicalStatus
    medicalDate: string | null
  },
  today: string
): { type: ExpiryWarningType; date: string }[] {
  if (candidate.stage === CANDIDATE_STAGE.departed) return []

  const cutoffs = expiryCutoffs(today)
  const warnings: { type: ExpiryWarningType; date: string }[] = []
  const passport = candidate.passportExpiryDate
  if (passport && passport < today) {
    warnings.push({ type: EXPIRY_WARNING.passportExpired, date: passport })
  } else if (passport && passport < cutoffs.passportBefore) {
    warnings.push({ type: EXPIRY_WARNING.passportExpiring, date: passport })
  }
  const medical = DOCUMENT_VALIDITY.medicalWarnings ? medicalExpiryDate(candidate) : null
  if (medical && medical < today) {
    warnings.push({ type: EXPIRY_WARNING.medicalExpired, date: medical })
  } else if (medical && medical < cutoffs.medicalBefore) {
    warnings.push({ type: EXPIRY_WARNING.medicalExpiring, date: medical })
  }
  return warnings
}
