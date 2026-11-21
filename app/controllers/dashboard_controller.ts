import { inject } from '@adonisjs/core'
import { DashboardService } from '#services/dashboard_service'
import type { SuccessResponse } from '#shared/api'
import type { Dashboard } from '#shared/entities'
import {
  CandidateActivityTransformer,
  CandidateSummaryTransformer,
} from '#transformers/candidate_transformer'

@inject()
export default class DashboardController {
  constructor(protected dashboardService: DashboardService) {}

  async show(): Promise<SuccessResponse<Dashboard>> {
    const { upcomingFlights, recentActivity, ...counts } =
      await this.dashboardService.getDashboard()
    return {
      data: {
        ...counts,
        upcomingFlights: upcomingFlights.map((candidate) =>
          new CandidateSummaryTransformer(candidate).toObject()
        ),
        recentActivity: recentActivity.map((activity) => ({
          ...new CandidateActivityTransformer(activity).toObject(),
          candidate: { uuid: activity.candidate.uuid, name: activity.candidate.name },
        })),
      },
    }
  }
}
