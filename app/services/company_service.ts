import db from '@adonisjs/lucid/services/db'
import { type Infer } from '@vinejs/vine/types'
import Company from '#models/company'
import { CONTRACT_STATUS } from '#shared/contract'
import { conflictError } from '#utils/errors'
import { type companyValidator, type listCompaniesValidator } from '#validators/company_validator'

type CompanyFilters = Omit<Infer<typeof listCompaniesValidator>, 'page' | 'perPage'>
type CompanyData = Infer<typeof companyValidator>

/**
 * Employers abroad. Queries are tenant scoped (see BaseTenantModel).
 */
export class CompanyService {
  async paginateCompanies(
    { search, sortBy = 'name', sortOrder = 'asc' }: CompanyFilters,
    page: number,
    perPage: number
  ) {
    // Visa totals summed over every contract of the company, in one query instead of one per row
    const visaSum = (column: 'total_visas' | 'allocated_visas') =>
      db
        .from('contract_visas')
        .join('contracts', 'contracts.uuid', 'contract_visas.contract_uuid')
        .whereColumn('contracts.company_uuid', 'companies.uuid')
        .sum(`contract_visas.${column}`)
        .as(column)

    const query = Company.query()
      .select('companies.*')
      .select(visaSum('total_visas'), visaSum('allocated_visas'))
      .withCount('contracts')
      .withCount('contracts', (contracts) =>
        contracts.where('status', CONTRACT_STATUS.active).as('active_contracts_count')
      )
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')

    if (search) {
      query.where((q) =>
        q
          .whereILike('name', `%${search}%`)
          .orWhereILike('arabic_name', `%${search}%`)
          .orWhereILike('country', `%${search}%`)
      )
    }
    return query.paginate(page, perPage)
  }
  async createCompany(data: CompanyData) {
    return Company.create(data)
  }

  async updateCompany(companyUuid: Company['uuid'], data: CompanyData) {
    const company = await Company.findOrFail(companyUuid)
    company.merge(data)
    await company.save()
    return company
  }

  /** Only employers without contracts, a contract's history must keep its employer */
  async deleteCompany(companyUuid: Company['uuid']) {
    const company = await Company.query()
      .where('uuid', companyUuid)
      .withCount('contracts')
      .firstOrFail()
    if (Number(company.$extras.contracts_count) > 0) throw conflictError('E_COMPANY_IN_USE')
    await company.delete()
  }
}
