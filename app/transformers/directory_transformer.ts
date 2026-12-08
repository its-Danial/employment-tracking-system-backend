import { BaseTransformer } from '@adonisjs/core/transformers'
import type AgentModel from '#models/agent'
import type CompanyModel from '#models/company'
import type ContractModel from '#models/contract'
import { accountSummaryOf } from '#services/agent_account_service'
import type { Agent, Company, Contract } from '#shared/entities'
import { canSeeMoney } from '#utils/money_access'

const extra = (model: { $extras: Record<string, unknown> }, key: string) =>
  Number(model.$extras[key] ?? 0)

/**
 * Needs the contract counts and visa sums selected (see CompanyService.paginateCompanies)
 */
export class CompanyTransformer extends BaseTransformer<CompanyModel> {
  toObject(): Company {
    return {
      uuid: this.resource.uuid,
      name: this.resource.name,
      arabicName: this.resource.arabicName,
      companyWebsite: this.resource.companyWebsite,
      contactInfo: this.resource.contactInfo,
      country: this.resource.country,
      contractsCount: extra(this.resource, 'contracts_count'),
      activeContractsCount: extra(this.resource, 'active_contracts_count'),
      totalVisas: extra(this.resource, 'total_visas'),
      allocatedVisas: extra(this.resource, 'allocated_visas'),
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}

/**
 * Needs `company` and `visas.trade` loaded
 */
export class ContractTransformer extends BaseTransformer<ContractModel> {
  toObject(): Contract {
    const { company } = this.resource
    return {
      uuid: this.resource.uuid,
      contractNumber: this.resource.contractNumber,
      title: this.resource.title,
      status: this.resource.status,
      startDate: this.resource.startDate?.toISODate() ?? null,
      endDate: this.resource.endDate?.toISODate() ?? null,
      note: this.resource.note,
      demandLetterDate: this.resource.demandLetterDate?.toISODate() ?? null,
      permissionNumber: this.resource.permissionNumber,
      permissionDate: this.resource.permissionDate?.toISODate() ?? null,
      company: { uuid: company.uuid, name: company.name, country: company.country },
      visas: this.resource.visas.map((visa) => ({
        uuid: visa.uuid,
        visaNumber: visa.visaNumber,
        totalVisas: visa.totalVisas,
        allocatedVisas: visa.allocatedVisas,
        note: visa.note,
        trade: { uuid: visa.trade.uuid, name: visa.trade.name },
      })),
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}

/**
 * Needs the candidate counts and account selected (see AgentService.paginateAgents)
 */
export class AgentTransformer extends BaseTransformer<AgentModel> {
  toObject(): Agent {
    const money = canSeeMoney()
    return {
      uuid: this.resource.uuid,
      name: this.resource.name,
      contactPhone: this.resource.contactPhone,
      contactEmail: this.resource.contactEmail,
      hireDate: this.resource.hireDate?.toISODate() ?? null,
      notes: this.resource.notes,
      isActive: this.resource.isActive,
      candidateFee: money ? this.resource.candidateFee : null,
      paymentTermsDays: this.resource.paymentTermsDays,
      candidatesCount: extra(this.resource, 'candidates_count'),
      departedCount: extra(this.resource, 'departed_count'),
      account: money ? accountSummaryOf(this.resource) : null,
      createdAt: this.resource.createdAt.toISO()!,
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }
}
