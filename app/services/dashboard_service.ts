import { DateTime } from 'luxon'
import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import Candidate from '#models/candidate'
import CandidateActivity from '#models/candidate_activity'
import CandidatePayment from '#models/candidate_payment'
import ContractVisa from '#models/contract_visa'
import { MoneyTrendsService } from '#services/money_trends_service'
import {
  CANDIDATE_MEDICAL_STATUS,
  CANDIDATE_STAGE,
  CANDIDATE_STAGE_ORDER,
  CANDIDATE_VISA_STATUS,
  type CandidateStage,
} from '#shared/candidate'
import { canSeeMoney } from '#utils/money_access'

const extra = (row: { $extras: Record<string, unknown> } | undefined, key: string) =>
  Number(row?.$extras[key] ?? 0)

/**
 * Numbers and short lists for the dashboard. Every query is tenant scoped (see BaseTenantModel).
 * Aggregates read `$extras` from model rows on purpose: `.pojo()` skips the fetch hooks, so it
 * would also skip the tenant condition and count every company's data.
 */
@inject()
export class DashboardService {
  constructor(protected moneyTrends: MoneyTrendsService) {}

  async getDashboard() {
    const [
      stageRows,
      departed,
      blocked,
      expiring,
      visas,
      upcomingFlights,
      recentActivity,
      agentAccounts,
      collected,
    ] = await Promise.all([
      Candidate.query().select('stage').count('* as total').groupBy('stage'),
      Candidate.query()
        .where('stage', CANDIDATE_STAGE.departed)
        .where('flight_date', '>=', DateTime.now().minus({ days: 30 }).toSQLDate())
        .count('* as total'),
      Candidate.query()
        .where((q) =>
          q
            .where('medical_status', CANDIDATE_MEDICAL_STATUS.unfit)
            .orWhere('visa_status', CANDIDATE_VISA_STATUS.rejected)
        )
        .count('* as total'),
      Candidate.query()
        .apply((scopes) => scopes.withExpiryWarnings())
        .count('* as total'),
      ContractVisa.query().sum('total_visas as total').sum('allocated_visas as allocated'),
      Candidate.query()
        .apply((scopes) => scopes.withPlacement())
        .where('stage', CANDIDATE_STAGE.ticketed)
        .where('flight_date', '>=', DateTime.now().toSQLDate())
        .orderBy('flight_date', 'asc')
        .orderBy('uuid')
        .limit(6),
      CandidateActivity.query()
        .preload('candidate')
        .preload('performedBy')
        .orderBy('created_at', 'desc')
        .limit(8),
      canSeeMoney() ? this.agentAccounts() : null,
      canSeeMoney() ? this.moneyTrends.collectedSummary() : null,
    ])

    const stageCounts = Object.fromEntries(
      CANDIDATE_STAGE_ORDER.map((stage) => [
        stage,
        extra(
          stageRows.find((row) => row.stage === stage),
          'total'
        ),
      ])
    ) as Record<CandidateStage, number>

    return {
      totalCandidates: Object.values(stageCounts).reduce((sum, count) => sum + count, 0),
      stageCounts,
      departedLast30Days: extra(departed[0], 'total'),
      blockedCount: extra(blocked[0], 'total'),
      expiringCount: extra(expiring[0], 'total'),
      visas: { total: extra(visas[0], 'total'), allocated: extra(visas[0], 'allocated') },
      upcomingFlights,
      recentActivity,
      agentAccounts,
      collected,
    }
  }

  /**
   * What agents owe in total and how much of it is overdue. Same rule as an agent's account:
   * payments clear the oldest charges first, so overdue is past-due charges less net paid.
   */
  private async agentAccounts() {
    const rows = await CandidatePayment.query()
      .whereNotNull('agent_uuid')
      .select('agent_uuid')
      .select(
        db.raw(
          `
          coalesce(sum(amount) filter (where kind = 'charge'), 0) as charged,
          coalesce(sum(amount) filter (where kind = 'payment'), 0)
            - coalesce(sum(amount) filter (where kind = 'refund'), 0) as net_paid,
          coalesce(sum(amount) filter (where kind = 'charge' and due_on < ?), 0) as past_due
        `,
          [DateTime.now().toSQLDate()]
        )
      )
      .groupBy('agent_uuid')

    const totals = { balance: 0, overdue: 0, overdueAgents: 0 }
    for (const row of rows) {
      const balance = extra(row, 'charged') - extra(row, 'net_paid')
      const overdue = Math.max(0, extra(row, 'past_due') - Math.max(0, extra(row, 'net_paid')))
      if (balance > 0) totals.balance += balance
      totals.overdue += overdue
      if (overdue > 0) totals.overdueAgents += 1
    }
    return totals
  }
}
