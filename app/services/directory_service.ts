import db from '@adonisjs/lucid/services/db'
import { type Infer } from '@vinejs/vine/types'
import Agent from '#models/agent'
import Company from '#models/company'
import Contract from '#models/contract'
import { CANDIDATE_STAGE } from '#shared/candidate'
import { CONTRACT_STATUS } from '#shared/contract'
import {
  type listAgentsValidator,
  type listCompaniesValidator,
  type listContractsValidator,
} from '#validators/directory_validator'

type CompanyFilters = Omit<Infer<typeof listCompaniesValidator>, 'page' | 'perPage'>
type ContractFilters = Omit<Infer<typeof listContractsValidator>, 'page' | 'perPage'>
type AgentFilters = Omit<Infer<typeof listAgentsValidator>, 'page' | 'perPage'>

/**
 * Employers, their contracts and the agents. All queries are tenant scoped (see BaseTenantModel).
 */
export class DirectoryService {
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

  async paginateContracts(
    { search, status, sortBy = 'startDate', sortOrder = 'desc' }: ContractFilters,
    page: number,
    perPage: number
  ) {
    const query = Contract.query()
      .preload('company')
      .preload('visas', (visas) => visas.preload('trade').orderBy('total_visas', 'desc'))
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')

    if (status) query.where('status', status)
    if (search) {
      query.where((q) =>
        q
          .whereILike('contract_number', `%${search}%`)
          .orWhereILike('title', `%${search}%`)
          .orWhereHas('company', (company) => company.whereILike('name', `%${search}%`))
      )
    }
    return query.paginate(page, perPage)
  }

  async paginateAgents(
    { search, sortBy = 'name', sortOrder = 'asc' }: AgentFilters,
    page: number,
    perPage: number
  ) {
    const query = Agent.query()
      .withCount('candidates')
      .withCount('candidates', (candidates) =>
        candidates.where('stage', CANDIDATE_STAGE.departed).as('departed_count')
      )
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')

    if (search) {
      query.where((q) =>
        q
          .whereILike('name', `%${search}%`)
          .orWhereILike('contact_phone', `%${search}%`)
          .orWhereILike('contact_email', `%${search}%`)
      )
    }
    return query.paginate(page, perPage)
  }
}
