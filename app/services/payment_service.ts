import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { type Infer } from '@vinejs/vine/types'
import type Candidate from '#models/candidate'
import CandidatePayment from '#models/candidate_payment'
import { PAYMENT_KIND } from '#shared/candidate'
import type { PaymentTotals } from '#shared/entities'
import {
  type createPaymentValidator,
  type paymentTotalsValidator,
} from '#validators/payment_validator'

type LedgerFilters = Infer<typeof paymentTotalsValidator>
type ListFilters = LedgerFilters & {
  sortBy?: 'paidOn' | 'amount' | 'createdAt'
  sortOrder?: 'asc' | 'desc'
}

/**
 * The money ledger. Queries are tenant scoped (see BaseTenantModel). Totals are read from
 * model rows on purpose, `.pojo()` would skip the tenant condition.
 */
export class PaymentService {
  async getCandidateLedger(candidateUuid: Candidate['uuid']) {
    const [entries, totals] = await Promise.all([
      CandidatePayment.query()
        .where('candidate_uuid', candidateUuid)
        .preload('recordedBy')
        .preload('candidate')
        .orderBy('paid_on', 'desc')
        .orderBy('created_at', 'desc'),
      this.totals(CandidatePayment.query().where('candidate_uuid', candidateUuid)),
    ])
    return { entries, totals }
  }

  async record({ params, paidOn, ...data }: Infer<typeof createPaymentValidator>) {
    return CandidatePayment.create({
      ...data,
      candidateUuid: params.uuid,
      paidOn: DateTime.fromJSDate(paidOn),
    })
  }

  async delete(candidateUuid: Candidate['uuid'], paymentUuid: CandidatePayment['uuid']) {
    const payment = await CandidatePayment.query()
      .where('uuid', paymentUuid)
      .where('candidate_uuid', candidateUuid)
      .firstOrFail()
    await payment.delete()
  }

  async paginate(
    { sortBy = 'paidOn', sortOrder = 'desc', ...filters }: ListFilters,
    page: number,
    perPage: number
  ) {
    return this.filtered(filters)
      .preload('recordedBy')
      .preload('candidate')
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')
      .paginate(page, perPage)
  }

  /** Totals across every page of the same filters */
  async filteredTotals(filters: LedgerFilters) {
    return this.totals(this.filtered(filters))
  }

  private filtered({ search, kind, method, from, to }: LedgerFilters) {
    const query = CandidatePayment.query()
    if (kind) query.where('kind', kind)
    if (method) query.where('method', method)
    if (from) query.where('paid_on', '>=', DateTime.fromJSDate(from).toSQLDate()!)
    if (to) query.where('paid_on', '<=', DateTime.fromJSDate(to).toSQLDate()!)
    if (search) {
      query.where((q) =>
        q
          .whereILike('reference', `%${search}%`)
          .orWhereILike('description', `%${search}%`)
          .orWhereHas('candidate', (candidate) => candidate.whereILike('name', `%${search}%`))
      )
    }
    return query
  }

  private async totals(query: ReturnType<typeof CandidatePayment.query>): Promise<PaymentTotals> {
    const sumOf = (kind: string) =>
      db.raw(`coalesce(sum(case when kind = ? then amount end), 0) as ${kind}`, [kind])
    const row = (await query
      .select(sumOf(PAYMENT_KIND.charge), sumOf(PAYMENT_KIND.payment), sumOf(PAYMENT_KIND.refund))
      .first()) as CandidatePayment | null
    const value = (key: string) => Number(row?.$extras[key] ?? 0)
    const [charged, received, refunded] = [value('charge'), value('payment'), value('refund')]
    return { charged, received, refunded, outstanding: charged - received + refunded }
  }
}
