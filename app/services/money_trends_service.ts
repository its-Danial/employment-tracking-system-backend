import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Agent from '#models/agent'
import CandidatePayment from '#models/candidate_payment'
import { PAYMENT_KIND } from '#shared/candidate'
import type { CollectedByAgent, MonthlyMoney } from '#shared/entities'

/** Payments received less refunds paid out */
const COLLECTED_SQL = `coalesce(sum(amount) filter (where kind = 'payment'), 0)
  - coalesce(sum(amount) filter (where kind = 'refund'), 0)`

/** Longest range a chart shows, so a wide date range can't build a huge response */
const MAX_MONTHS = 36

interface Range {
  from?: Date
  to?: Date
}

/**
 * Money over time: collected per month, overdue at each month end, and who paid in a period.
 * Queries are tenant scoped (see BaseTenantModel); sums are read from model rows on purpose,
 * `.pojo()` would skip the tenant condition.
 */
export class MoneyTrendsService {
  /**
   * One entry per calendar month in the range, the last 12 months by default. Overdue only
   * applies to agent accounts, they're the only charges with a due date.
   */
  async monthly({ from, to, agentUuid }: Range & { agentUuid?: Agent['uuid'] }) {
    const { start, end } = this.months(from, to)
    const lastDay = end.endOf('month').toSQLDate()!
    const today = DateTime.now().startOf('day')

    const collectedQuery = CandidatePayment.query()
      .select(
        db.raw(`to_char(paid_on, 'YYYY-MM') as month`),
        db.raw(`${COLLECTED_SQL} as collected`)
      )
      .whereBetween('paid_on', [start.toSQLDate()!, lastDay])
      .groupByRaw(`to_char(paid_on, 'YYYY-MM')`)
    const ledgerQuery = CandidatePayment.query()
      .select('agent_uuid', 'kind', 'amount', 'paid_on', 'due_on')
      .whereNotNull('agent_uuid')
      .where('paid_on', '<=', lastDay)
    if (agentUuid) {
      collectedQuery.where('agent_uuid', agentUuid)
      ledgerQuery.where('agent_uuid', agentUuid)
    }
    const [collectedRows, ledger] = await Promise.all([collectedQuery, ledgerQuery])

    const collected = new Map(
      collectedRows.map((row) => [String(row.$extras.month), Number(row.$extras.collected)])
    )
    const byAgent = Map.groupBy(ledger, (row) => row.agentUuid!)

    const result: MonthlyMoney[] = []
    for (let month = start; month <= end; month = month.plus({ months: 1 })) {
      const monthEnd = DateTime.min(month.endOf('month').startOf('day'), today)
      result.push({
        month: month.toFormat('yyyy-MM'),
        collected: collected.get(month.toFormat('yyyy-MM')) ?? 0,
        overdue: [...byAgent.values()].reduce(
          (sum, rows) => sum + this.overdueOn(rows, monthEnd),
          0
        ),
      })
    }
    return result
  }

  /** Who paid in the period, most first. Candidates paying directly are one row. */
  async collectedByAgent({ from, to }: Range): Promise<CollectedByAgent[]> {
    const query = CandidatePayment.query()
      .select('agent_uuid', db.raw(`${COLLECTED_SQL} as collected`))
      .whereIn('kind', [PAYMENT_KIND.payment, PAYMENT_KIND.refund])
      .groupBy('agent_uuid')
    if (from) query.where('paid_on', '>=', DateTime.fromJSDate(from).toSQLDate()!)
    if (to) query.where('paid_on', '<=', DateTime.fromJSDate(to).toSQLDate()!)
    const rows = await query

    const agentUuids = rows.map((row) => row.agentUuid).filter((uuid) => uuid !== null)
    const agents = agentUuids.length ? await Agent.query().whereIn('uuid', agentUuids) : []
    const names = new Map(agents.map((agent) => [agent.uuid, agent.name]))

    return rows
      .map((row) => ({
        agent: row.agentUuid ? { uuid: row.agentUuid, name: names.get(row.agentUuid) ?? '' } : null,
        collected: Number(row.$extras.collected),
      }))
      .filter((row) => row.collected !== 0)
      .sort((a, b) => b.collected - a.collected)
  }

  /** Collected this month, last month and this year so far, for the dashboard */
  async collectedSummary() {
    const now = DateTime.now()
    const day = (date: DateTime) => date.toSQLDate()!
    const row = (await CandidatePayment.query()
      .select(
        db.raw(
          `coalesce(sum(case kind when 'payment' then amount when 'refund' then -amount end)
            filter (where paid_on >= ?), 0) as this_month`,
          [day(now.startOf('month'))]
        ),
        db.raw(
          `coalesce(sum(case kind when 'payment' then amount when 'refund' then -amount end)
            filter (where paid_on >= ? and paid_on < ?), 0) as last_month`,
          [day(now.minus({ months: 1 }).startOf('month')), day(now.startOf('month'))]
        ),
        db.raw(
          `coalesce(sum(case kind when 'payment' then amount when 'refund' then -amount end)
            filter (where paid_on >= ?), 0) as this_year`,
          [day(now.startOf('year'))]
        )
      )
      .first()) as CandidatePayment | null
    const value = (key: string) => Number(row?.$extras[key] ?? 0)
    return {
      thisMonth: value('this_month'),
      lastMonth: value('last_month'),
      thisYear: value('this_year'),
    }
  }

  /**
   * One agent's overdue amount on a day: charges already past due by then, less what they had
   * paid (net of refunds) by then. Same rule as the agent's account.
   */
  private overdueOn(rows: CandidatePayment[], day: DateTime) {
    let pastDue = 0
    let paid = 0
    for (const row of rows) {
      if (row.paidOn > day) continue
      if (row.kind === PAYMENT_KIND.charge && row.dueOn && row.dueOn < day) pastDue += row.amount
      if (row.kind === PAYMENT_KIND.payment) paid += row.amount
      if (row.kind === PAYMENT_KIND.refund) paid -= row.amount
    }
    return Math.max(0, pastDue - Math.max(0, paid))
  }

  /**
   * First day of the first and of the last month, the last 12 months by default. A range longer
   * than MAX_MONTHS keeps its most recent months.
   */
  private months(from?: Date, to?: Date) {
    const end = (to ? DateTime.fromJSDate(to) : DateTime.now()).startOf('month')
    const earliest = end.minus({ months: MAX_MONTHS - 1 })
    const start = from ? DateTime.fromJSDate(from).startOf('month') : end.minus({ months: 11 })
    return { start: DateTime.max(start, earliest), end }
  }
}
