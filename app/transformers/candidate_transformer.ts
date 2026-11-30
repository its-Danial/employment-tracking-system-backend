import { BaseTransformer } from '@adonisjs/core/transformers'
import type CandidateModel from '#models/candidate'
import type CandidateActivityModel from '#models/candidate_activity'
import type {
  Candidate,
  CandidateActivity,
  CandidateDocument,
  CandidateSummary,
} from '#shared/entities'

/**
 * Needs the `withPlacement` scope loaded (agent, visa with trade, contract and employer)
 */
export class CandidateSummaryTransformer extends BaseTransformer<CandidateModel> {
  toObject(): CandidateSummary {
    const { agent, contractVisa } = this.resource
    const company = contractVisa?.contract?.company
    return {
      uuid: this.resource.uuid,
      name: this.resource.name,
      fatherName: this.resource.fatherName,
      passportNumber: this.resource.passportNumber,
      passportExpiryDate: this.resource.passportExpiryDate?.toISODate() ?? null,
      phoneNumber: this.resource.phoneNumber,
      stage: this.resource.stage,
      medicalStatus: this.resource.medicalStatus,
      visaStatus: this.resource.visaStatus,
      flightDate: this.resource.flightDate?.toISODate() ?? null,
      flightNumber: this.resource.flightNumber,
      expiryWarnings: this.resource.expiryWarnings,
      trade: contractVisa?.trade
        ? { uuid: contractVisa.trade.uuid, name: contractVisa.trade.name }
        : null,
      company: company
        ? { uuid: company.uuid, name: company.name, country: company.country }
        : null,
      agent: agent ? { uuid: agent.uuid, name: agent.name } : null,
      billedTo: this.resource.billedTo,
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}

/**
 * Needs `performedBy` loaded
 */
export class CandidateActivityTransformer extends BaseTransformer<CandidateActivityModel> {
  toObject(): CandidateActivity {
    const { performedBy } = this.resource
    return {
      uuid: this.resource.uuid,
      activityType: this.resource.activityType,
      newValue: this.resource.newValue,
      performedBy: performedBy ? { uuid: performedBy.uuid, fullName: performedBy.fullName } : null,
      createdAt: this.resource.createdAt.toISO()!,
    }
  }
}

/**
 * Full profile: needs `withPlacement`, `activities.performedBy` and `documents` loaded
 */
export default class CandidateTransformer extends BaseTransformer<CandidateModel> {
  toObject(): Candidate {
    const { contractVisa } = this.resource
    const contract = contractVisa?.contract
    return {
      ...new CandidateSummaryTransformer(this.resource).toObject(),
      dateOfBirth: this.resource.dateOfBirth.toISODate()!,
      cnicNumber: this.resource.cnicNumber,
      medicalDate: this.resource.medicalDate?.toISODate() ?? null,
      eNumber: this.resource.eNumber,
      eNumberApplicationDate: this.resource.eNumberApplicationDate?.toISODate() ?? null,
      dropboxSubmissionDate: this.resource.dropboxSubmissionDate?.toISODate() ?? null,
      visaIssuedDate: this.resource.visaIssuedDate?.toISODate() ?? null,
      fileDeliveredDate: this.resource.fileDeliveredDate?.toISODate() ?? null,
      protectorDate: this.resource.protectorDate?.toISODate() ?? null,
      protectorRegistrationNumber: this.resource.protectorRegistrationNumber,
      insurancePolicyNumber: this.resource.insurancePolicyNumber,
      notes: this.resource.notes,
      contract: contract
        ? { uuid: contract.uuid, contractNumber: contract.contractNumber, title: contract.title }
        : null,
      contractVisaUuid: this.resource.contractVisaUuid,
      visaNumber: contractVisa?.visaNumber ?? null,
      nextStep: this.resource.nextStep,
      activities: this.resource.activities.map((activity) =>
        new CandidateActivityTransformer(activity).toObject()
      ),
      documents: this.resource.documents.map((document): CandidateDocument => ({
        uuid: document.uuid,
        type: document.type,
        originalName: document.originalName,
        mimeType: document.mimeType,
        sizeBytes: document.sizeBytes,
        createdAt: document.createdAt.toISO()!,
      })),
    }
  }
}
