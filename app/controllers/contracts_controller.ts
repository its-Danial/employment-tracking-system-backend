import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DirectoryService } from '#services/directory_service'
import { ContractTransformer } from '#transformers/directory_transformer'
import { listContractsValidator } from '#validators/directory_validator'

@inject()
export default class ContractsController {
  constructor(protected directoryService: DirectoryService) {}

  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 20,
      ...filters
    } = await request.validateUsing(listContractsValidator)
    const records = await this.directoryService.paginateContracts(filters, page, perPage)
    return serialize(ContractTransformer.paginate(records.all(), records.getMeta()))
  }
}
