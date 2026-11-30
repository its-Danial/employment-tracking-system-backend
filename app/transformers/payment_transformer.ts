import { BaseTransformer } from '@adonisjs/core/transformers'
import type CandidatePaymentModel from '#models/candidate_payment'
import type { Payment } from '#shared/entities'

/**
 * Needs `recordedBy`, `candidate` and `agent` loaded
 */
export default class PaymentTransformer extends BaseTransformer<CandidatePaymentModel> {
  toObject(): Payment {
    const { recordedBy, candidate, agent } = this.resource
    return {
      uuid: this.resource.uuid,
      kind: this.resource.kind,
      amount: this.resource.amount,
      description: this.resource.description,
      method: this.resource.method,
      reference: this.resource.reference,
      paidOn: this.resource.paidOn.toISODate()!,
      dueOn: this.resource.dueOn?.toISODate() ?? null,
      recordedBy: recordedBy ? { uuid: recordedBy.uuid, fullName: recordedBy.fullName } : null,
      candidate: candidate ? { uuid: candidate.uuid, name: candidate.name } : null,
      agent: agent ? { uuid: agent.uuid, name: agent.name } : null,
      createdAt: this.resource.createdAt.toISO()!,
    }
  }
}
