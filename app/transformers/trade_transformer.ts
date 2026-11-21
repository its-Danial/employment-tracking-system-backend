import { BaseTransformer } from '@adonisjs/core/transformers'
import type TradeModel from '#models/trade'
import type { Trade } from '#shared/entities'

/**
 * The return type is the shared `Trade`, so if this output and the frontend's type ever
 * drift apart the backend stops compiling until `shared/` is updated.
 */
export default class TradeTransformer extends BaseTransformer<TradeModel> {
  toObject(): Trade {
    return {
      uuid: this.resource.uuid,
      name: this.resource.name,
      description: this.resource.description,
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}
