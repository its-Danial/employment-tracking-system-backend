import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import Candidate from '#models/candidate'
import CandidatePayment from '#models/candidate_payment'
import { BILLED_TO, CHARGE_STATUS, type ChargeStatus, PAYMENT_KIND } from '#shared/candidate'
import type {
  AgentAccountSummary,
  AgentAging,
  AgentCandidateCharges,
  AgentContractCharges,
} from '#shared/entities'
import { fieldError } from '#utils/errors'
import { type createAgentPaymentValidator } from '#validators/payment_validator'

const today = () => DateTime.now().toSQLDate()!
const extra = (model: { $extras: Record<string, unknown> }, key: string) =>
  Number(model.$extras[key] ?? 0)

/**
 * An agent's payments clear their charges oldest due date first, so the overdue part of the
 * balance is whatever past-due charges the net amount paid doesn't cover.
 */
const OVERDUE_SQL =
  'greatest(0, account.past_due - greatest(0, account.received - account.refunded))'
const BALANCE_SQL = '(account.charged - account.received + account.refunded)'

/** Reads the totals selected by `AgentAccountService.withAccount` */
export function accountSummaryOf(agent: Agent): AgentAccountSummary {
  const lastPaidOn = agent.$extras.last_payment_on as string | null | undefined
  return {
    charged: extra(agent, 'charged'),
    received: extra(agent, 'received'),
    refunded: extra(agent, 'refunded'),
    balance: extra(agent, 'balance'),
    overdue: extra(agent, 'overdue'),
    paidThisMonth: extra(agent, 'paid_this_month'),
    lastPayment: lastPaidOn
      ? { amount: extra(agent, 'last_payment_amount'), paidOn: lastPaidOn }
      : null,
  }
}

const STATUS_ORDER: ChargeStatus[] = [
  CHARGE_STATUS.overdue,
  CHARGE_STATUS.notDue,
  CHARGE_STATUS.paid,
]
const sortByStatus = <Row extends { status: ChargeStatus }>(rows: Row[]) =>
  rows.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status))

/** One charge on an agent's account and how much of it the agent's payments cover */
interface Allocation {
  charge: CandidatePayment
  covered: number
}

/**
 * Agent accounts: charges for the candidates an agent brings, and the agent's instalments.
 * Queries are tenant scoped (see BaseTenantModel). The joined subqueries only read rows of an
 * agent already scoped to the company.
 */
export class AgentAccountService {
  /** Adds the account totals and last payment to an agent query, see `summaryOf` */
  withAccount(query: ModelQueryBuilderContract<typeof Agent>) {
    return query
      .select('agents.*')
      .select(
        db.raw(
          'account.charged, account.received, account.refunded, account.past_due, account.paid_this_month'
        )
      )
      .select(db.raw(`${BALANCE_SQL} as balance, ${OVERDUE_SQL} as overdue`))
      .select(
        db.raw(
          "last_payment.amount as last_payment_amount, to_char(last_payment.paid_on, 'YYYY-MM-DD') as last_payment_on"
        )
      )
      .joinRaw(
        `left join lateral (
          select
            coalesce(sum(amount) filter (where kind = 'charge'), 0) as charged,
            coalesce(sum(amount) filter (where kind = 'payment'), 0) as received,
            coalesce(sum(amount) filter (where kind = 'refund'), 0) as refunded,
            coalesce(sum(amount) filter (where kind = 'charge' and due_on < ?), 0) as past_due,
            coalesce(sum(amount) filter (where kind = 'payment' and paid_on >= ?), 0) as paid_this_month
          from candidate_payments where candidate_payments.agent_uuid = agents.uuid
        ) account on true`,
        [today(), DateTime.now().startOf('month').toSQLDate()]
      )
      .joinRaw(
        `left join lateral (
          select amount, paid_on from candidate_payments
          where candidate_payments.agent_uuid = agents.uuid and kind = 'payment'
          order by paid_on desc, created_at desc
          limit 1
        ) last_payment on true`
      )
  }

  orderByMoney(
    query: ModelQueryBuilderContract<typeof Agent>,
    by: 'balance' | 'overdue',
    order: 'asc' | 'desc'
  ) {
    return query.orderByRaw(`${by === 'balance' ? BALANCE_SQL : OVERDUE_SQL} ${order}`)
  }

  /** Every entry with the balance after it (newest first), aging and candidates */
  async getStatement(agentUuid: Agent['uuid']) {
    const [entries, allocations] = await Promise.all([
      CandidatePayment.query()
        .where('agent_uuid', agentUuid)
        .preload('recordedBy')
        .preload('candidate')
        .preload('agent')
        .orderBy('paid_on', 'asc')
        .orderBy('created_at', 'asc'),
      this.allocate(agentUuid, { withPlacement: true }),
    ])

    let balance = 0
    const statement = entries.map((entry) => {
      balance += entry.kind === PAYMENT_KIND.payment ? -entry.amount : entry.amount
      return { entry, balanceAfter: balance }
    })

    return {
      aging: this.aging(allocations),
      statement: statement.reverse(),
      contracts: this.byContract(allocations),
      candidates: this.byCandidate(allocations),
    }
  }

  async record(
    agentUuid: Agent['uuid'],
    { paidOn, dueOn, candidateUuid, ...data }: Infer<typeof createAgentPaymentValidator>
  ) {
    const agent = await Agent.findOrFail(agentUuid)
    const isCharge = data.kind === PAYMENT_KIND.charge
    if (isCharge && candidateUuid) {
      const candidate = await Candidate.find(candidateUuid)
      if (candidate?.agentUuid !== agent.uuid) {
        throw fieldError('candidateUuid', 'notAgentCandidate')
      }
      // They'd be charged twice: on their own ledger and on the agent's
      if (candidate.billedTo !== BILLED_TO.agent) {
        throw fieldError('candidateUuid', 'candidatePaysDirectly')
      }
    }
    const day = DateTime.fromJSDate(paidOn)
    return CandidatePayment.create({
      ...data,
      agentUuid: agent.uuid,
      candidateUuid: isCharge ? (candidateUuid ?? null) : null,
      method: isCharge ? null : (data.method ?? null),
      paidOn: day,
      dueOn: isCharge ? this.dueDate(agent, day, dueOn) : null,
    })
  }

  async delete(agentUuid: Agent['uuid'], paymentUuid: CandidatePayment['uuid']) {
    const payment = await CandidatePayment.query()
      .where('uuid', paymentUuid)
      .where('agent_uuid', agentUuid)
      .firstOrFail()
    await payment.delete()
  }

  /** A charge's due date: the one picked, or the agent's payment terms from the charge date */
  dueDate(agent: Agent, chargedOn: DateTime, picked?: Date | null) {
    return picked ? DateTime.fromJSDate(picked) : chargedOn.plus({ days: agent.paymentTermsDays })
  }

  /**
   * Spreads what the agent has paid (less refunds) over their charges, oldest due date first.
   * `withPlacement` also loads the contract each candidate is placed on.
   */
  async allocate(agentUuid: Agent['uuid'], { withPlacement = false } = {}): Promise<Allocation[]> {
    const rows = await CandidatePayment.query()
      .where('agent_uuid', agentUuid)
      .preload('candidate', (candidate) => {
        if (withPlacement) {
          candidate.preload('contractVisa', (visa) =>
            visa.preload('contract', (contract) => contract.preload('company'))
          )
        }
      })
      .orderBy('due_on', 'asc')
      .orderBy('paid_on', 'asc')
      .orderBy('created_at', 'asc')

    const charges = rows.filter((row) => row.kind === PAYMENT_KIND.charge)
    let pool = rows.reduce(
      (sum, row) =>
        sum +
        (row.kind === PAYMENT_KIND.payment ? row.amount : 0) -
        (row.kind === PAYMENT_KIND.refund ? row.amount : 0),
      0
    )
    return charges.map((charge) => {
      const covered = Math.min(Math.max(pool, 0), charge.amount)
      pool -= covered
      return { charge, covered }
    })
  }

  /** Status of a group of charges, e.g. one candidate's */
  statusOf(allocations: Allocation[]): ChargeStatus {
    const now = today()
    const unpaid = allocations.filter(({ charge, covered }) => covered < charge.amount)
    if (!unpaid.length) return CHARGE_STATUS.paid
    if (unpaid.some(({ charge }) => charge.dueOn && charge.dueOn.toSQLDate()! < now)) {
      return CHARGE_STATUS.overdue
    }
    return CHARGE_STATUS.notDue
  }

  private aging(allocations: Allocation[]): AgentAging {
    const now = DateTime.now().startOf('day')
    const aging: AgentAging = { notDue: 0, days1To30: 0, days31To60: 0, over60: 0 }
    for (const { charge, covered } of allocations) {
      const unpaid = charge.amount - covered
      if (!unpaid) continue
      const daysLate = charge.dueOn ? Math.floor(now.diff(charge.dueOn, 'days').days) : 0
      if (daysLate <= 0) aging.notDue += unpaid
      else if (daysLate <= 30) aging.days1To30 += unpaid
      else if (daysLate <= 60) aging.days31To60 += unpaid
      else aging.over60 += unpaid
    }
    return aging
  }

  /**
   * Charges grouped by the contract their candidate is placed on, the ones still owing first.
   * Candidates not placed yet, and charges not for a candidate, share one group without a contract.
   */
  private byContract(allocations: Allocation[]): AgentContractCharges[] {
    const groups = new Map<string, Allocation[]>()
    for (const allocation of allocations) {
      const key = allocation.charge.candidate?.contractVisa?.contract?.uuid ?? ''
      groups.set(key, [...(groups.get(key) ?? []), allocation])
    }
    return sortByStatus(
      [...groups.values()].map((group) => {
        const contract = group.find(({ charge }) => charge.candidate?.contractVisa)?.charge
          .candidate.contractVisa.contract
        const candidates = new Set(group.map(({ charge }) => charge.candidateUuid).filter(Boolean))
        return {
          contract: contract
            ? {
                uuid: contract.uuid,
                contractNumber: contract.contractNumber,
                title: contract.title,
                company: { name: contract.company.name, country: contract.company.country },
              }
            : null,
          candidatesCount: candidates.size,
          ...this.summarize(group),
        }
      })
    )
  }

  /** Candidates with charges on the account, the ones still owing first */
  private byCandidate(allocations: Allocation[]): AgentCandidateCharges[] {
    const groups = new Map<Candidate['uuid'], Allocation[]>()
    for (const allocation of allocations) {
      const uuid = allocation.charge.candidateUuid
      if (uuid) groups.set(uuid, [...(groups.get(uuid) ?? []), allocation])
    }
    return sortByStatus(
      [...groups.values()].map((group) => {
        const { candidate } = group[0].charge
        return {
          candidate: { uuid: candidate.uuid, name: candidate.name, stage: candidate.stage },
          ...this.summarize(group),
        }
      })
    )
  }

  /** Totals, status and next due date of a group of charges */
  private summarize(group: Allocation[]) {
    const unpaid = group.find(({ charge, covered }) => covered < charge.amount)
    return {
      charged: group.reduce((sum, { charge }) => sum + charge.amount, 0),
      paid: group.reduce((sum, { covered }) => sum + covered, 0),
      status: this.statusOf(group),
      dueOn: unpaid?.charge.dueOn?.toISODate() ?? null,
    }
  }
}
