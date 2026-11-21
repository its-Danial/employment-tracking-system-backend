import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { DirectoryService } from '#services/directory_service'
import { CompanyTransformer } from '#transformers/directory_transformer'
import { listCompaniesValidator } from '#validators/directory_validator'

@inject()
export default class CompaniesController {
  constructor(protected directoryService: DirectoryService) {}

  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 20,
      ...filters
    } = await request.validateUsing(listCompaniesValidator)
    const records = await this.directoryService.paginateCompanies(filters, page, perPage)
    return serialize(CompanyTransformer.paginate(records.all(), records.getMeta()))
  }
}
