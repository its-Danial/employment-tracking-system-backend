import { BaseTransformer } from '@adonisjs/core/transformers'
import type CandidatePaymentModel from '#models/candidate_payment'
import type { Payment } from '#shared/entities'

/**
 * Needs `recordedBy` and `candidate` loaded
 */
export default class PaymentTransformer extends BaseTransformer<CandidatePaymentModel> {
  toObject(): Payment {
    const { recordedBy, candidate } = this.resource
    return {
      uuid: this.resource.uuid,
      kind: this.resource.kind,
      amount: this.resource.amount,
      description: this.resource.description,
      method: this.resource.method,
      reference: this.resource.reference,
      paidOn: this.resource.paidOn.toISODate()!,
      recordedBy: recordedBy ? { uuid: recordedBy.uuid, fullName: recordedBy.fullName } : null,
      candidate: { uuid: candidate.uuid, name: candidate.name },
      createdAt: this.resource.createdAt.toISO()!,
    }
  }
}
