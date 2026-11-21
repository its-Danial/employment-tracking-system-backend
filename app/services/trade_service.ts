import { type Infer } from '@vinejs/vine/types'
import Trade from '#models/trade'
import {
  type createTradeValidator,
  type listTradesValidator,
  type updateTradeValidator,
} from '#validators/trade_validator'

type TradeFilters = Omit<Infer<typeof listTradesValidator>, 'page' | 'perPage'>

/**
 * All queries are scoped to the current tenant automatically (see BaseTenantModel)
 */
export class TradeService {
  async createTrade(payload: Infer<typeof createTradeValidator>) {
    return Trade.create(payload)
  }

  /**
   * Every matching trade, for dropdowns
   */
  async listTrades(filters: TradeFilters) {
    return this.buildListQuery(filters).exec()
  }

  /**
   * One page of matching trades, for tables
   */
  async paginateTrades(filters: TradeFilters, page: number, perPage: number) {
    return this.buildListQuery(filters).paginate(page, perPage)
  }

  private buildListQuery({ search, sortBy = 'createdAt', sortOrder = 'asc' }: TradeFilters) {
    // uuid breaks ties (e.g. trades created in the same second) so rows don't jump between pages
    const query = Trade.query().orderBy(sortBy, sortOrder).orderBy('uuid')

    // Grouped in a sub-where so the OR can't escape the automatic tenant condition
    if (search) {
      query.where((q) =>
        q.whereILike('name', `%${search}%`).orWhereILike('description', `%${search}%`)
      )
    }
    return query
  }

  async getTradeByUuid(tradeUuid: Trade['uuid']) {
    return Trade.findOrFail(tradeUuid)
  }

  async updateTrade({ params, ...data }: Infer<typeof updateTradeValidator>) {
    const trade = await Trade.findOrFail(params.uuid)
    trade.merge(data)
    await trade.save()
    return trade
  }

  async deleteTrade(tradeUuid: Trade['uuid']) {
    const trade = await Trade.findOrFail(tradeUuid)
    await trade.delete()
  }
}
