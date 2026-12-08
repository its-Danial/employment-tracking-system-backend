import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { type Infer } from '@vinejs/vine/types'
import Contract from '#models/contract'
import ContractVisa from '#models/contract_visa'
import { conflictError, fieldError } from '#utils/errors'
import { type contractValidator, type listContractsValidator } from '#validators/contract_validator'

type ContractFilters = Omit<Infer<typeof listContractsValidator>, 'page' | 'perPage'>
type ContractData = Infer<typeof contractValidator>

const toDay = (date: Date | null | undefined) => (date ? DateTime.fromJSDate(date) : null)

/**
 * Contracts with their visas. Queries are tenant scoped (see BaseTenantModel).
 */
export class ContractService {
  async paginateContracts(
    { search, status, sortBy = 'startDate', sortOrder = 'desc' }: ContractFilters,
    page: number,
    perPage: number
  ) {
    const query = Contract.query()
      .preload('company')
      .preload('visas', (visas) =>
        visas.preload('trade').orderBy('total_visas', 'desc').orderBy('uuid')
      )
      .orderBy(sortBy, sortOrder)
      .orderBy('uuid')

    if (status) query.where('status', status)
    if (search) {
      query.where((q) =>
        q
          .whereILike('contract_number', `%${search}%`)
          .orWhereILike('permission_number', `%${search}%`)
          .orWhereILike('title', `%${search}%`)
          .orWhereHas('company', (company) => company.whereILike('name', `%${search}%`))
      )
    }
    return query.paginate(page, perPage)
  }
  async getContract(contractUuid: Contract['uuid']) {
    return Contract.query()
      .where('uuid', contractUuid)
      .preload('company')
      .preload('visas', (visas) =>
        // Visas added together share a timestamp, the uuid keeps their order stable
        visas.preload('trade').orderBy('created_at').orderBy('uuid')
      )
      .firstOrFail()
  }

  async createContract({ visas, ...data }: ContractData) {
    const contract = await db.transaction(async (trx) => {
      const created = await Contract.create(this.contractFields(data), { client: trx })
      for (const visa of visas) {
        await ContractVisa.create(
          { ...this.visaFields(visa), contractUuid: created.uuid, allocatedVisas: 0 },
          { client: trx }
        )
      }
      return created
    })
    return this.getContract(contract.uuid)
  }

  /**
   * Visas in `visas` with a uuid are updated, new ones created, missing ones removed. A visa
   * with candidates on it can't be removed or shrunk below its candidates.
   */
  async updateContract(contractUuid: Contract['uuid'], data: ContractData) {
    const { visas, ...details } = data
    await db.transaction(async (trx) => {
      const contract = await Contract.query({ client: trx })
        .where('uuid', contractUuid)
        .forUpdate()
        .firstOrFail()
      contract.merge(this.contractFields(details))
      await contract.save()

      const existing = await ContractVisa.query({ client: trx })
        .where('contract_uuid', contract.uuid)
        .forUpdate()
      const kept = new Set(visas.map((visa) => visa.uuid).filter(Boolean))

      for (const visa of existing.filter((current) => !kept.has(current.uuid))) {
        if (visa.allocatedVisas > 0) {
          throw fieldError(`visas`, 'visaHasCandidates')
        }
        await visa.delete()
      }
      const updates = visas.flatMap((visa, index) => {
        const current = visa.uuid ? existing.find(({ uuid }) => uuid === visa.uuid) : undefined
        return current ? [{ visa, index, current }] : []
      })
      for (const { visa, index, current } of updates) {
        if (visa.totalVisas < current.allocatedVisas) {
          throw fieldError(`visas.${index}.totalVisas`, 'visaBelowPlaced', {
            placed: current.allocatedVisas,
          })
        }
      }

      // Visa numbers are unique per contract, so renamed visas first get a temporary number.
      // Otherwise swapping two numbers, or a new visa taking a renamed one's number, would
      // clash with the row that still has it.
      const renamed = updates.filter(({ visa, current }) => visa.visaNumber !== current.visaNumber)
      for (const { current } of renamed) {
        current.visaNumber = `~${current.uuid}`
        await current.save()
      }
      for (const { visa, current } of updates) {
        current.merge(this.visaFields(visa))
        await current.save()
      }
      // New visas (visas with an unknown uuid aren't this contract's and are ignored)
      for (const visa of visas.filter(({ uuid }) => !uuid)) {
        await ContractVisa.create(
          { ...this.visaFields(visa), contractUuid: contract.uuid, allocatedVisas: 0 },
          { client: trx }
        )
      }
    })
    return this.getContract(contractUuid)
  }

  /**
   * Only when nobody is placed on its visas; its visas are deleted with it. The visas are
   * locked first, so a candidate can't be placed on one while it's being deleted.
   */
  async deleteContract(contractUuid: Contract['uuid']) {
    await db.transaction(async (trx) => {
      const contract = await Contract.query({ client: trx })
        .where('uuid', contractUuid)
        .forUpdate()
        .firstOrFail()
      const visas = await ContractVisa.query({ client: trx })
        .where('contract_uuid', contract.uuid)
        .forUpdate()
      if (visas.some((visa) => visa.allocatedVisas > 0)) {
        throw conflictError('E_CONTRACT_IN_USE')
      }
      await contract.delete()
    })
  }

  /**
   * Saving is a full replace: a demand field left out is cleared, the same as the dates.
   */
  private contractFields({
    startDate,
    endDate,
    demandLetterDate,
    permissionNumber,
    permissionDate,
    ...data
  }: Omit<ContractData, 'visas'>) {
    if (permissionDate && !permissionNumber) {
      throw fieldError('permissionNumber', 'permissionNumberRequired')
    }
    return {
      ...data,
      startDate: toDay(startDate),
      endDate: toDay(endDate),
      demandLetterDate: toDay(demandLetterDate),
      permissionNumber: permissionNumber ?? null,
      permissionDate: toDay(permissionDate),
    }
  }

  private visaFields({ tradeUuid, visaNumber, totalVisas, note }: ContractData['visas'][number]) {
    return { tradeUuid, visaNumber, totalVisas, note: note ?? null }
  }
}
