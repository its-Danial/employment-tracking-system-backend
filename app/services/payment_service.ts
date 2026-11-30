import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { type Infer } from '@vinejs/vine/types'
import Candidate from '#models/candidate'
import CandidatePayment from '#models/candidate_payment'
import { AgentAccountService } from '#services/agent_account_service'
import { BILLED_TO, PAYMENT_KIND } from '#shared/candidate'
import type { CandidateLedger, PaymentTotals } from '#shared/entities'
import { fieldError } from '#utils/errors'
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
 * The money ledger, on candidates' and agents' accounts. Queries are tenant scoped (see
 * BaseTenantModel). Totals are read from model rows on purpose, `.pojo()` would skip the
 * tenant condition.
 */
@inject()
export class PaymentService {
  constructor(protected agentAccounts: AgentAccountService) {}

  /**
   * A candidate's entries. Charges on an agent's account count as received as far as the
   * agent's payments cover them.
   */
  async getCandidateLedger(candidateUuid: Candidate['uuid']) {
    const [candidate, entries] = await Promise.all([
      Candidate.query().where('uuid', candidateUuid).preload('agent').firstOrFail(),
      CandidatePayment.query()
        .where('candidate_uuid', candidateUuid)
        .preload('recordedBy')
        .preload('candidate')
        .preload('agent')
        .orderBy('paid_on', 'desc')
        .orderBy('created_at', 'desc'),
    ])

    const totals: PaymentTotals = { charged: 0, received: 0, refunded: 0, outstanding: 0 }
    for (const entry of entries.filter(({ agentUuid }) => !agentUuid)) {
      if (entry.kind === PAYMENT_KIND.charge) totals.charged += entry.amount
      if (entry.kind === PAYMENT_KIND.payment) totals.received += entry.amount
      if (entry.kind === PAYMENT_KIND.refund) totals.refunded += entry.amount
    }

    // Usually one agent, more if the candidate moved between agents
    const agentUuids = [...new Set(entries.map(({ agentUuid }) => agentUuid).filter((u) => !!u))]
    const perAgent = await Promise.all(agentUuids.map((uuid) => this.agentAccounts.allocate(uuid!)))
    const allocations = perAgent
      .flat()
      .filter(({ charge }) => charge.candidateUuid === candidateUuid)
    for (const { charge, covered } of allocations) {
      totals.charged += charge.amount
      totals.received += covered
    }
    totals.outstanding = totals.charged - totals.received + totals.refunded

    const { agent } = candidate
    const billing: CandidateLedger['billing'] = {
      billedTo: candidate.billedTo,
      agent: agent
        ? {
            uuid: agent.uuid,
            name: agent.name,
            candidateFee: agent.candidateFee,
            paymentTermsDays: agent.paymentTermsDays,
          }
        : null,
      status: allocations.length ? this.agentAccounts.statusOf(allocations) : null,
    }
    return { entries, totals, billing }
  }

  /**
   * A charge for a candidate billed to their agent goes on the agent's account. That agent's
   * payments are recorded on the agent, so they're refused here.
   */
  async record({ params, paidOn, dueOn, ...data }: Infer<typeof createPaymentValidator>) {
    const candidate = await Candidate.query()
      .where('uuid', params.uuid)
      .preload('agent')
      .firstOrFail()
    const day = DateTime.fromJSDate(paidOn)
    const { agent } = candidate
    if (candidate.billedTo === BILLED_TO.agent && agent) {
      if (data.kind !== PAYMENT_KIND.charge) throw fieldError('kind', 'paidByAgent')
      return CandidatePayment.create({
        ...data,
        method: null,
        candidateUuid: candidate.uuid,
        agentUuid: agent.uuid,
        paidOn: day,
        dueOn: this.agentAccounts.dueDate(agent, day, dueOn),
      })
    }
    return CandidatePayment.create({ ...data, candidateUuid: candidate.uuid, paidOn: day })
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
      .preload('agent')
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')
      .paginate(page, perPage)
  }

  /** Totals across every page of the same filters */
  async filteredTotals(filters: LedgerFilters) {
    return this.totals(this.filtered(filters))
  }

  private filtered({ search, kind, method, from, to, agentUuid }: LedgerFilters) {
    const query = CandidatePayment.query()
    if (agentUuid) query.where('agent_uuid', agentUuid)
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
          .orWhereHas('agent', (agent) => agent.whereILike('name', `%${search}%`))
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
