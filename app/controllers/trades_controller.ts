import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { TradeService } from '#services/trade_service'
import TradeTransformer from '#transformers/trade_transformer'
import {
  createTradeValidator,
  deleteTradeValidator,
  getTradeValidator,
  listTradesValidator,
  updateTradeValidator,
} from '#validators/trade_validator'

@inject()
export default class TradesController {
  constructor(protected tradeService: TradeService) {}

  /**
   * Paginated when `page` & `perPage` are sent (tables), otherwise every trade (dropdowns)
   */
  async index({ request, serialize }: HttpContext) {
    const { page, perPage, ...filters } = await request.validateUsing(listTradesValidator)

    if (page && perPage) {
      const trades = await this.tradeService.paginateTrades(filters, page, perPage)
      return serialize(TradeTransformer.paginate(trades.all(), trades.getMeta()))
    }

    const trades = await this.tradeService.listTrades(filters)
    return serialize(TradeTransformer.transform(trades))
  }

  async store({ request, response, serialize }: HttpContext) {
    const trade = await this.tradeService.createTrade(
      await request.validateUsing(createTradeValidator)
    )
    response.status(201)
    return serialize(TradeTransformer.transform(trade))
  }

  async show({ request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(getTradeValidator)
    const trade = await this.tradeService.getTradeByUuid(params.uuid)
    return serialize(TradeTransformer.transform(trade))
  }

  async update({ request, serialize }: HttpContext) {
    const payload = await request.validateUsing(updateTradeValidator)
    const trade = await this.tradeService.updateTrade(payload)
    return serialize(TradeTransformer.transform(trade))
  }

  async destroy({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(deleteTradeValidator)
    await this.tradeService.deleteTrade(params.uuid)
    return response.noContent()
  }
}
