import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import Candidate from '#models/candidate'
import CandidateActivity from '#models/candidate_activity'
import CandidatePayment from '#models/candidate_payment'
import ContractVisa from '#models/contract_visa'
import {
  BILLED_TO,
  CANDIDATE_ACTIVITY,
  CANDIDATE_MEDICAL_STATUS,
  CANDIDATE_STAGE,
  CANDIDATE_STEP,
  CANDIDATE_VISA_STATUS,
  type CandidateActivityType,
  PAYMENT_KIND,
} from '#shared/candidate'
import { CONTRACT_STATUS } from '#shared/contract'
import type { CandidateFormOptions } from '#shared/entities'
import { fieldError } from '#utils/errors'
import { canSeeMoney } from '#utils/money_access'
import {
  type createCandidateValidator,
  type recordCandidateStepValidator,
  type updateCandidateValidator,
} from '#validators/candidate_validator'

type CandidateData = Infer<typeof createCandidateValidator>
type StepData = Infer<typeof recordCandidateStepValidator>

const toDay = (date: Date) => DateTime.fromJSDate(date)

/**
 * Creating, editing and moving candidates through the stages. Every change is written to the
 * candidate's history. Queries are tenant scoped (see BaseTenantModel).
 */
export class CandidateFormService {
  async getFormOptions(): Promise<CandidateFormOptions> {
    const [agents, visas] = await Promise.all([
      Agent.query().where('is_active', true).orderBy('name'),
      ContractVisa.query()
        .whereRaw('allocated_visas < total_visas')
        .whereHas('contract', (contract) => contract.where('status', CONTRACT_STATUS.active))
        .preload('trade')
        .preload('contract', (contract) => contract.preload('company'))
        .orderBy('created_at'),
    ])
    return {
      agents: agents.map(({ uuid, name, candidateFee }) => ({
        uuid,
        name,
        candidateFee: canSeeMoney() ? candidateFee : null,
      })),
      visas: visas.map((visa) => ({
        uuid: visa.uuid,
        visaNumber: visa.visaNumber,
        trade: visa.trade.name,
        company: visa.contract.company.name,
        country: visa.contract.company.country,
        contractNumber: visa.contract.contractNumber,
        remaining: visa.remainingVisas,
      })),
    }
  }

  /** `agentCharge` puts a first charge (usually the agent's agreed fee) on the agent's account */
  async createCandidate({
    contractVisaUuid,
    dateOfBirth,
    passportExpiryDate,
    agentCharge,
    ...data
  }: CandidateData) {
    const billedTo = this.billedTo(data)
    if (agentCharge && billedTo !== BILLED_TO.agent) {
      throw fieldError('agentCharge', 'agentChargeNeedsAgent')
    }
    return db.transaction(async (trx) => {
      const candidate = new Candidate().useTransaction(trx)
      candidate.merge({
        ...data,
        billedTo,
        dateOfBirth: toDay(dateOfBirth),
        passportExpiryDate: toDay(passportExpiryDate),
      })
      await this.place(candidate, contractVisaUuid ?? null, trx)
      await candidate.save()
      await this.log(candidate, CANDIDATE_ACTIVITY.created, trx)

      if (agentCharge && candidate.agentUuid) {
        const agent = await Agent.findOrFail(candidate.agentUuid, { client: trx })
        const today = DateTime.now().startOf('day')
        await CandidatePayment.create(
          {
            ...agentCharge,
            kind: PAYMENT_KIND.charge,
            candidateUuid: candidate.uuid,
            agentUuid: agent.uuid,
            paidOn: today,
            dueOn: today.plus({ days: agent.paymentTermsDays }),
          },
          { client: trx }
        )
      }
      return candidate
    })
  }

  async updateCandidate({
    params,
    contractVisaUuid,
    dateOfBirth,
    passportExpiryDate,
    ...data
  }: Infer<typeof updateCandidateValidator>) {
    return db.transaction(async (trx) => {
      const candidate = await Candidate.query({ client: trx })
        .where('uuid', params.uuid)
        .forUpdate()
        .firstOrFail()
      // Kept as it was unless picked, and back to the candidate when the agent is removed
      const agentUuid = data.agentUuid === undefined ? candidate.agentUuid : data.agentUuid
      const billedTo = data.billedTo ?? (agentUuid ? candidate.billedTo : BILLED_TO.candidate)
      candidate.merge({
        ...data,
        billedTo: this.billedTo({ agentUuid, billedTo }),
        dateOfBirth: toDay(dateOfBirth),
        passportExpiryDate: toDay(passportExpiryDate),
      })
      if (contractVisaUuid !== undefined) await this.place(candidate, contractVisaUuid, trx)
      await candidate.save()
      await this.log(candidate, CANDIDATE_ACTIVITY.updated, trx)
      return candidate
    })
  }

  /**
   * Records the next step (medical result, E-Number, visa...) and moves the candidate along.
   * Only the step the candidate is due for is accepted, so stages can't be skipped.
   */
  async recordStep({ params, ...step }: StepData) {
    return db.transaction(async (trx) => {
      const candidate = await Candidate.query({ client: trx })
        .where('uuid', params.uuid)
        .forUpdate()
        .firstOrFail()
      if (candidate.nextStep !== step.step) throw fieldError('step', 'stepNotAllowed')

      let activity: CandidateActivityType
      switch (step.step) {
        case CANDIDATE_STEP.medical: {
          const fit = step.medicalStatus === CANDIDATE_MEDICAL_STATUS.fit
          candidate.merge({
            stage: CANDIDATE_STAGE.medical,
            medicalDate: toDay(step.medicalDate),
            medicalStatus: step.medicalStatus,
          })
          activity = fit ? CANDIDATE_ACTIVITY.medicalFit : CANDIDATE_ACTIVITY.medicalUnfit
          break
        }
        case CANDIDATE_STEP.eNumberApplication:
          candidate.merge({
            stage: CANDIDATE_STAGE.eNumber,
            eNumberApplicationDate: toDay(step.eNumberApplicationDate),
          })
          activity = CANDIDATE_ACTIVITY.stageChanged
          break
        case CANDIDATE_STEP.eNumberIssue:
          candidate.eNumber = step.eNumber
          activity = CANDIDATE_ACTIVITY.eNumberIssued
          break
        case CANDIDATE_STEP.dropbox:
          candidate.merge({
            stage: CANDIDATE_STAGE.dropbox,
            dropboxSubmissionDate: toDay(step.dropboxSubmissionDate),
          })
          activity = CANDIDATE_ACTIVITY.dropboxSubmitted
          break
        case CANDIDATE_STEP.visa: {
          const issued = step.visaStatus === CANDIDATE_VISA_STATUS.issued
          if (step.contractVisaUuid) await this.place(candidate, step.contractVisaUuid, trx)
          // A visa is issued for a specific visa number, so the candidate must be placed on one
          if (issued && !candidate.contractVisaUuid) {
            throw fieldError('contractVisaUuid', 'visaPlacementRequired')
          }
          candidate.merge({
            stage: CANDIDATE_STAGE.visa,
            visaStatus: step.visaStatus,
            visaIssuedDate: issued && step.visaIssuedDate ? toDay(step.visaIssuedDate) : null,
          })
          activity = issued ? CANDIDATE_ACTIVITY.visaIssued : CANDIDATE_ACTIVITY.visaRejected
          break
        }
        case CANDIDATE_STEP.protector:
          candidate.merge({
            stage: CANDIDATE_STAGE.protector,
            protectorDate: toDay(step.protectorDate),
            protectorRegistrationNumber: step.protectorRegistrationNumber ?? null,
            insurancePolicyNumber: step.insurancePolicyNumber ?? null,
          })
          activity = CANDIDATE_ACTIVITY.protectorStamped
          break
        case CANDIDATE_STEP.flight:
          candidate.merge({
            stage: CANDIDATE_STAGE.ticketed,
            flightDate: toDay(step.flightDate),
            flightNumber: step.flightNumber,
          })
          activity = CANDIDATE_ACTIVITY.flightBooked
          break
        case CANDIDATE_STEP.departure:
          candidate.merge({
            stage: CANDIDATE_STAGE.departed,
            fileDeliveredDate: step.fileDeliveredDate ? toDay(step.fileDeliveredDate) : null,
          })
          activity = CANDIDATE_ACTIVITY.departed
          break
      }

      await candidate.save()
      await this.log(candidate, activity, trx, candidate.stage)
      return candidate
    })
  }

  /**
   * Moves the candidate onto a visa (or off it with null), keeping each visa's count of used
   * places right. A full visa is refused. Rows are locked so two people can't take the last place.
   */
  private async place(
    candidate: Candidate,
    contractVisaUuid: ContractVisa['uuid'] | null,
    trx: TransactionClientContract
  ) {
    if (candidate.contractVisaUuid === contractVisaUuid) return

    if (contractVisaUuid) {
      const visa = await ContractVisa.query({ client: trx })
        .where('uuid', contractVisaUuid)
        .forUpdate()
        .firstOrFail()
      if (visa.remainingVisas <= 0) throw fieldError('contractVisaUuid', 'visaFull')
      visa.allocatedVisas += 1
      await visa.save()
    }
    if (candidate.contractVisaUuid) {
      const previous = await ContractVisa.query({ client: trx })
        .where('uuid', candidate.contractVisaUuid)
        .forUpdate()
        .first()
      if (previous) {
        previous.allocatedVisas = Math.max(0, previous.allocatedVisas - 1)
        await previous.save()
      }
    }
    candidate.contractVisaUuid = contractVisaUuid
  }

  /**
   * Who the candidate's charges go to: their agent unless picked otherwise. Only a candidate
   * with an agent can be billed to one.
   */
  private billedTo({ agentUuid, billedTo }: Pick<CandidateData, 'agentUuid' | 'billedTo'>) {
    if (!billedTo) return agentUuid ? BILLED_TO.agent : BILLED_TO.candidate
    if (billedTo === BILLED_TO.agent && !agentUuid) throw fieldError('billedTo', 'agentRequired')
    return billedTo
  }

  private async log(
    candidate: Candidate,
    activityType: CandidateActivityType,
    trx: TransactionClientContract,
    newValue: string | null = null
  ) {
    await CandidateActivity.create(
      {
        candidateUuid: candidate.uuid,
        activityType,
        newValue: activityType === CANDIDATE_ACTIVITY.stageChanged ? newValue : null,
      },
      { client: trx }
    )
  }
}
