import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CompanyService } from '#services/company_service'
import { CompanyTransformer } from '#transformers/directory_transformer'
import {
  companyParamsValidator,
  companyValidator,
  listCompaniesValidator,
  updateCompanyValidator,
} from '#validators/company_validator'

/** Employers abroad (the `companies` table) */
@inject()
export default class CompaniesController {
  constructor(protected companyService: CompanyService) {}

  async index({ request, serialize }: HttpContext) {
    const {
      page = 1,
      perPage = 20,
      ...filters
    } = await request.validateUsing(listCompaniesValidator)
    const companies = await this.companyService.paginateCompanies(filters, page, perPage)
    return serialize(CompanyTransformer.paginate(companies.all(), companies.getMeta()))
  }

  async store({ request, response, serialize }: HttpContext) {
    const company = await this.companyService.createCompany(
      await request.validateUsing(companyValidator)
    )
    response.status(201)
    return serialize(CompanyTransformer.transform(company))
  }

  async update({ request, serialize }: HttpContext) {
    const { params, ...data } = await request.validateUsing(updateCompanyValidator)
    const company = await this.companyService.updateCompany(params.uuid, data)
    return serialize(CompanyTransformer.transform(company))
  }

  async destroy({ request, response }: HttpContext) {
    const { params } = await request.validateUsing(companyParamsValidator)
    await this.companyService.deleteCompany(params.uuid)
    return response.noContent()
  }
}
