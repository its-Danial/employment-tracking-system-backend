import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type Candidate from '#models/candidate'
import { MoneyTrendsService } from '#services/money_trends_service'
import { PaymentService } from '#services/payment_service'
import type { SuccessResponse } from '#shared/api'
import type {
  CandidateLedger,
  CollectedByAgent,
  MonthlyMoney,
  PaymentTotals,
} from '#shared/entities'
import PaymentTransformer from '#transformers/payment_transformer'
import {
  candidatePaymentsValidator,
  collectedByAgentValidator,
  createPaymentValidator,
  deletePaymentValidator,
  listPaymentsValidator,
  moneyTrendsValidator,
  paymentTotalsValidator,
} from '#validators/payment_validator'

@inject()
export default class PaymentsController {
  constructor(
    protected paymentService: PaymentService,
    protected moneyTrends: MoneyTrendsService
  ) {}

  /** Collected per month and overdue at each month end, for the company or one agent */
  async trends({ request }: HttpContext): Promise<SuccessResponse<MonthlyMoney[]>> {
    return {
      data: await this.moneyTrends.monthly(await request.validateUsing(moneyTrendsValidator)),
    }
  }

  /** Who paid in a period, most first */
  async collectedByAgent({ request }: HttpContext): Promise<SuccessResponse<CollectedByAgent[]>> {
    const range = await request.validateUsing(collectedByAgentValidator)
    return { data: await this.moneyTrends.collectedByAgent(range) }
  }

  /** Every entry of the company, filtered and paginated */
  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 20,
      ...filters
    } = await request.validateUsing(listPaymentsValidator)
    const payments = await this.paymentService.paginate(filters, page, perPage)
    return serialize(PaymentTransformer.paginate(payments.all(), payments.getMeta()))
  }

  /** Totals for the same filters as `index`, across all pages */
  async totals({ request }: HttpContext): Promise<SuccessResponse<PaymentTotals>> {
    const filters = await request.validateUsing(paymentTotalsValidator)
    return { data: await this.paymentService.filteredTotals(filters) }
  }

  async candidateLedger({ request }: HttpContext) {
    const { params } = await request.validateUsing(candidatePaymentsValidator)
    return this.ledger(params.uuid)
  }

  async store({ request, response }: HttpContext) {
    const payload = await request.validateUsing(createPaymentValidator)
    await this.paymentService.record(payload)
    response.status(201)
    return this.ledger(payload.params.uuid)
  }

  async destroy({ request }: HttpContext) {
    const { params } = await request.validateUsing(deletePaymentValidator)
    await this.paymentService.delete(params.uuid, params.paymentUuid)
    return this.ledger(params.uuid)
  }

  private async ledger(
    candidateUuid: Candidate['uuid']
  ): Promise<SuccessResponse<CandidateLedger>> {
    const { entries, totals, billing } = await this.paymentService.getCandidateLedger(candidateUuid)
    return {
      data: {
        entries: entries.map((entry) => new PaymentTransformer(entry).toObject()),
        totals,
        billing,
      },
    }
  }
}
