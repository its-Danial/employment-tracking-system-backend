import { DateTime } from 'luxon'
import type { UUID } from 'node:crypto'
import { beforeSave, belongsTo, column, computed, hasMany, scope } from '@adonisjs/lucid/orm'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import Agent from '#models/agent'
import BaseTenantModel from '#models/base/base_tenant_model'
import CandidateActivity from '#models/candidate_activity'
import CandidateDocument from '#models/candidate_document'
import CandidatePayment from '#models/candidate_payment'
import ContractVisa from '#models/contract_visa'
import {
  type BilledTo,
  CANDIDATE_MEDICAL_STATUS,
  CANDIDATE_STAGE,
  CANDIDATE_STEP,
  CANDIDATE_VISA_STATUS,
  type CandidateMedicalStatus,
  type CandidateStage,
  type CandidateStep,
  type CandidateVisaStatus,
  DOCUMENT_VALIDITY,
  expiryCutoffs,
  expiryWarnings,
} from '#shared/candidate'
import { encrypted, lookupHash } from '#utils/sensitive_data'

export default class Candidate extends BaseTenantModel {
  @column({ isPrimary: true })
  declare uuid: UUID

  @column()
  declare contractVisaUuid: ContractVisa['uuid'] | null

  @column()
  declare agentUuid: Agent['uuid'] | null

  /** Who new charges go to, see BILLED_TO */
  @column()
  declare billedTo: BilledTo

  // Personal information
  @column()
  declare name: string

  @column()
  declare fatherName: string

  @column.date()
  declare dateOfBirth: DateTime

  // Encrypted at rest. Search and uniqueness use the *Hash columns, kept in sync below.
  @column(encrypted)
  declare passportNumber: string

  @column({ serializeAs: null })
  declare passportNumberHash: string

  @column.date()
  declare passportExpiryDate: DateTime | null

  @column(encrypted)
  declare cnicNumber: string

  @column({ serializeAs: null })
  declare cnicNumberHash: string

  @column(encrypted)
  declare phoneNumber: string | null

  @column()
  declare stage: CandidateStage

  // Medical
  @column()
  declare medicalStatus: CandidateMedicalStatus

  @column.date()
  declare medicalDate: DateTime | null

  // E-Number (issued when set)
  @column()
  declare eNumber: string | null

  @column.date()
  declare eNumberApplicationDate: DateTime | null

  // Dropbox (submitted when the date is set)
  @column.date()
  declare dropboxSubmissionDate: DateTime | null

  // Visa
  @column()
  declare visaStatus: CandidateVisaStatus

  @column.date()
  declare visaIssuedDate: DateTime | null

  // Protector of Emigrants
  @column.date()
  declare protectorDate: DateTime | null

  @column()
  declare protectorRegistrationNumber: string | null

  @column()
  declare insurancePolicyNumber: string | null

  // Flight
  @column.date()
  declare flightDate: DateTime | null

  @column()
  declare flightNumber: string | null

  // File delivery
  @column.date()
  declare fileDeliveredDate: DateTime | null

  @column()
  declare notes: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => ContractVisa)
  declare contractVisa: BelongsTo<typeof ContractVisa>

  @belongsTo(() => Agent)
  declare agent: BelongsTo<typeof Agent>

  @hasMany(() => CandidateActivity)
  declare activities: HasMany<typeof CandidateActivity>

  @hasMany(() => CandidateDocument)
  declare documents: HasMany<typeof CandidateDocument>

  @hasMany(() => CandidatePayment)
  declare payments: HasMany<typeof CandidatePayment>

  @beforeSave()
  static syncLookupHashes(candidate: Candidate) {
    if (candidate.$dirty.passportNumber) {
      candidate.passportNumberHash = lookupHash(candidate.passportNumber)
    }
    if (candidate.$dirty.cnicNumber) candidate.cnicNumberHash = lookupHash(candidate.cnicNumber)
  }

  /**
   * What can be recorded next. A failed medical or rejected visa repeats that step, so a re-test
   * or a new application can be recorded.
   */
  @computed()
  get nextStep(): CandidateStep | null {
    switch (this.stage) {
      case CANDIDATE_STAGE.registered:
        return CANDIDATE_STEP.medical
      case CANDIDATE_STAGE.medical:
        return this.medicalStatus === CANDIDATE_MEDICAL_STATUS.fit
          ? CANDIDATE_STEP.eNumberApplication
          : CANDIDATE_STEP.medical
      case CANDIDATE_STAGE.eNumber:
        return this.eNumber ? CANDIDATE_STEP.dropbox : CANDIDATE_STEP.eNumberIssue
      case CANDIDATE_STAGE.dropbox:
        return CANDIDATE_STEP.visa
      case CANDIDATE_STAGE.visa:
        return this.visaStatus === CANDIDATE_VISA_STATUS.issued
          ? CANDIDATE_STEP.protector
          : CANDIDATE_STEP.visa
      case CANDIDATE_STAGE.protector:
        return CANDIDATE_STEP.flight
      case CANDIDATE_STAGE.ticketed:
        return CANDIDATE_STEP.departure
      default:
        return null
    }
  }

  /** Passport and medical warnings as of today, see `expiryWarnings` */
  get expiryWarnings() {
    return expiryWarnings(
      {
        stage: this.stage,
        passportExpiryDate: this.passportExpiryDate?.toISODate() ?? null,
        medicalStatus: this.medicalStatus,
        medicalDate: this.medicalDate?.toISODate() ?? null,
      },
      DateTime.now().toISODate()!
    )
  }

  /**
   * Candidates with at least one expiry warning, the SQL twin of `expiryWarnings`
   */
  static withExpiryWarnings = scope((query: ModelQueryBuilderContract<typeof Candidate>) => {
    const { passportBefore, medicalBefore } = expiryCutoffs(DateTime.now().toISODate()!)
    // A medical expires `medicalDays` after it was taken
    const medicalTakenBefore = DateTime.fromISO(medicalBefore)
      .minus({ days: DOCUMENT_VALIDITY.medicalDays })
      .toISODate()!
    query.whereNot('stage', CANDIDATE_STAGE.departed).where((q) => {
      q.where('passport_expiry_date', '<', passportBefore)
      if (DOCUMENT_VALIDITY.medicalWarnings) {
        q.orWhere((medical) =>
          medical
            .where('medical_status', CANDIDATE_MEDICAL_STATUS.fit)
            .where('medical_date', '<', medicalTakenBefore)
        )
      }
    })
  })

  /**
   * Loads what lists show next to a candidate: their agent, and the visa they are placed on
   * with its trade, contract and employer
   */
  static withPlacement = scope((query: ModelQueryBuilderContract<typeof Candidate>) => {
    query
      .preload('agent')
      .preload('contractVisa', (visa) =>
        visa.preload('trade').preload('contract', (contract) => contract.preload('company'))
      )
  })
}
