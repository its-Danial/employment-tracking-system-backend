import { HttpContext } from '@adonisjs/core/http'
import { BaseSerializer } from '@adonisjs/core/transformers'
import type { PaginatedResponseMeta } from '#shared/api'

/**
 * Turns transformer output into the API response shape:
 * - one record / a list: `{ data }`
 * - a paginated list:   `{ data, metadata }`
 */
class ApiSerializer extends BaseSerializer<{
  Wrap: 'data'
  PaginationMetaData: PaginatedResponseMeta
}> {
  wrap = 'data' as const

  definePaginationMetaData(metaData: unknown): PaginatedResponseMeta {
    if (!this.isLucidPaginatorMetaData(metaData)) {
      throw new Error('Pagination metadata must come from a Lucid paginator (paginator.getMeta())')
    }
    return metaData as unknown as PaginatedResponseMeta
  }
}

const serializer = new ApiSerializer()

declare module '@adonisjs/core/http' {
  interface HttpContext {
    /**
     * @example return serialize(TradeTransformer.transform(trade)) // { data: Trade }
     */
    serialize: ApiSerializer['serialize']
  }
}

export default class ApiProvider {
  async boot() {
    HttpContext.getter(
      'serialize',
      function (this: HttpContext) {
        return ((data: unknown) =>
          serializer.serialize(data, this.containerResolver)) as ApiSerializer['serialize']
      },
      true
    )
  }
}
