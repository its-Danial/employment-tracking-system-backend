import { DateTime } from 'luxon'
import Candidate from '#models/candidate'
import CandidateActivity from '#models/candidate_activity'
import ContractVisa from '#models/contract_visa'
import {
  CANDIDATE_MEDICAL_STATUS,
  CANDIDATE_STAGE,
  CANDIDATE_STAGE_ORDER,
  CANDIDATE_VISA_STATUS,
  type CandidateStage,
} from '#shared/candidate'

const extra = (row: { $extras: Record<string, unknown> } | undefined, key: string) =>
  Number(row?.$extras[key] ?? 0)

/**
 * Numbers and short lists for the dashboard. Every query is tenant scoped (see BaseTenantModel).
 * Aggregates read `$extras` from model rows on purpose: `.pojo()` skips the fetch hooks, so it
 * would also skip the tenant condition and count every company's data.
 */
export class DashboardService {
  async getDashboard() {
    const [stageRows, departed, blocked, expiring, visas, upcomingFlights, recentActivity] =
      await Promise.all([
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
    }
  }
}
