import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import Trade from '#models/trade'
import { createTenant, createToken, createUser } from '#tests/helpers'

async function setup() {
  const { tenant, roles } = await createTenant('acme')
  const token = await createToken(await createUser(tenant, roles.manager))
  const trade = await Trade.create({ tenantUuid: tenant.uuid, name: 'Welder' })
  return { tenant, token, trade }
}

test.group('Employers, contracts, agents and trades', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('creates an employer and a contract with visas, then edits the visas', async ({
    client,
    assert,
  }) => {
    const { token, trade } = await setup()
    const api = (method: 'post' | 'put', url: string, body: object) =>
      client[method](url).header('X-Tenant', 'acme').bearerToken(token).json(body)

    const employer = await api('post', '/companies', {
      name: 'Al-Noor Co.',
      country: 'Saudi Arabia',
    })
    const contract = await api('post', '/contracts', {
      companyUuid: employer.body().data.uuid,
      contractNumber: 'CN-1',
      title: 'Construction project',
      status: 'active',
      note: 'Site in Riyadh',
      demandLetterDate: '2026-10-01',
      permissionNumber: ' PE-1234/2026 ',
      permissionDate: '2026-10-12',
      visas: [
        { tradeUuid: trade.uuid, visaNumber: '1305083051', totalVisas: 10, note: 'Night shift' },
      ],
    })
    const [visa] = contract.body().data.visas
    const edited = await api('put', `/contracts/${contract.body().data.uuid}`, {
      companyUuid: employer.body().data.uuid,
      contractNumber: 'CN-1',
      title: 'Construction project',
      status: 'active',
      visas: [
        { uuid: visa.uuid, tradeUuid: trade.uuid, visaNumber: '1305083051', totalVisas: 12 },
        { tradeUuid: trade.uuid, visaNumber: '1305170502', totalVisas: 5 },
      ],
    })

    employer.assertStatus(201)
    contract.assertStatus(201)
    edited.assertStatus(200)
    assert.deepEqual(
      edited.body().data.visas.map((v: { totalVisas: number }) => v.totalVisas),
      [12, 5]
    )
    // Notes come back, so the edit form can show them and send them back unchanged
    assert.equal(contract.body().data.note, 'Site in Riyadh')
    assert.equal(visa.note, 'Night shift')
    assert.include(contract.body().data, {
      demandLetterDate: '2026-10-01',
      permissionNumber: 'PE-1234/2026',
      permissionDate: '2026-10-12',
    })
  })

  test('demand details: search, checks, and cleared when left out', async ({ client, assert }) => {
    const { token, trade } = await setup()
    const api = (method: 'get' | 'post' | 'put', url: string, body: object = {}) =>
      client[method](url).header('X-Tenant', 'acme').bearerToken(token).json(body)
    const employer = await api('post', '/companies', { name: 'Al-Noor Co.', country: 'Oman' })
    const details = {
      companyUuid: employer.body().data.uuid,
      contractNumber: 'CN-3',
      title: 'Hospital',
      status: 'active',
      visas: [{ tradeUuid: trade.uuid, visaNumber: 'V-1', totalVisas: 2 }],
    }
    const demand = {
      demandLetterDate: '2026-10-01',
      permissionNumber: 'PE-77/2026',
      permissionDate: '2026-10-12',
    }
    const contract = await api('post', '/contracts', { ...details, ...demand })
    const url = `/contracts/${contract.body().data.uuid}`

    const found = await client
      .get('/contracts')
      .qs({ search: 'PE-77' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const permissionBeforeDemand = await api('put', url, {
      ...details,
      ...demand,
      permissionDate: '2026-09-01',
    })
    const dateWithoutNumber = await api('put', url, {
      ...details,
      ...demand,
      permissionNumber: null,
    })
    const leftOut = await api('put', url, details)

    contract.assertStatus(201)
    assert.deepEqual(
      found.body().data.map((row: { uuid: string }) => row.uuid),
      [contract.body().data.uuid]
    )
    permissionBeforeDemand.assertStatus(422)
    assert.include(permissionBeforeDemand.body().errors[0], {
      field: 'permissionDate',
      message: "Permission date can't be before the demand letter date",
    })
    dateWithoutNumber.assertStatus(422)
    assert.include(dateWithoutNumber.body().errors[0], {
      field: 'permissionNumber',
      message: 'Add the permission number for this permission date',
    })
    leftOut.assertStatus(200)
    assert.include(leftOut.body().data, {
      demandLetterDate: null,
      permissionNumber: null,
      permissionDate: null,
    })
  })

  test("two visas can swap numbers, and a new visa can take a renamed one's number", async ({
    client,
    assert,
  }) => {
    const { token, trade } = await setup()
    const api = (method: 'post' | 'put', url: string, body: object) =>
      client[method](url).header('X-Tenant', 'acme').bearerToken(token).json(body)
    const employer = await api('post', '/companies', { name: 'Al-Noor Co.', country: 'Oman' })
    const details = {
      companyUuid: employer.body().data.uuid,
      contractNumber: 'CN-2',
      title: 'Hospital',
      status: 'active',
    }
    const contract = await api('post', '/contracts', {
      ...details,
      visas: [
        { tradeUuid: trade.uuid, visaNumber: 'V-AAA', totalVisas: 2 },
        { tradeUuid: trade.uuid, visaNumber: 'V-BBB', totalVisas: 3 },
      ],
    })
    const [first, second] = contract.body().data.visas
    const url = `/contracts/${contract.body().data.uuid}`

    const swapped = await api('put', url, {
      ...details,
      visas: [
        { uuid: first.uuid, tradeUuid: trade.uuid, visaNumber: 'V-BBB', totalVisas: 2 },
        { uuid: second.uuid, tradeUuid: trade.uuid, visaNumber: 'V-AAA', totalVisas: 3 },
      ],
    })
    const reused = await api('put', url, {
      ...details,
      visas: [
        { uuid: first.uuid, tradeUuid: trade.uuid, visaNumber: 'V-CCC', totalVisas: 2 },
        { uuid: second.uuid, tradeUuid: trade.uuid, visaNumber: 'V-AAA', totalVisas: 3 },
        { tradeUuid: trade.uuid, visaNumber: 'V-BBB', totalVisas: 1 },
      ],
    })

    swapped.assertStatus(200)
    reused.assertStatus(200)
    assert.sameMembers(
      reused.body().data.visas.map((visa: { visaNumber: string }) => visa.visaNumber),
      ['V-CCC', 'V-AAA', 'V-BBB']
    )
  })

  test('things in use are not deleted', async ({ client }) => {
    const { tenant, token, trade } = await setup()
    const api = (method: 'post' | 'delete', url: string, body: object = {}) =>
      client[method](url).header('X-Tenant', 'acme').bearerToken(token).json(body)

    const agent = await api('post', '/agents', { name: 'Ali Aslam', isActive: true })
    await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      agentUuid: agent.body().data.uuid,
    }).create()
    const employer = await api('post', '/companies', {
      name: 'Al-Noor Co.',
      country: 'Saudi Arabia',
    })
    const contract = await api('post', '/contracts', {
      companyUuid: employer.body().data.uuid,
      contractNumber: 'CN-1',
      title: 'Project',
      status: 'active',
      visas: [{ tradeUuid: trade.uuid, visaNumber: '1305083051', totalVisas: 3 }],
    })
    await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      contractVisaUuid: contract.body().data.visas[0].uuid,
    }).create()
    // The placed candidate uses a place on the visa
    const { default: ContractVisa } = await import('#models/contract_visa')
    const visa = await ContractVisa.findOrFail(contract.body().data.visas[0].uuid)
    visa.allocatedVisas = 1
    await visa.save()

    const deletes = await Promise.all([
      api('delete', `/agents/${agent.body().data.uuid}`),
      api('delete', `/companies/${employer.body().data.uuid}`),
      api('delete', `/trades/${trade.uuid}`),
      api('delete', `/contracts/${contract.body().data.uuid}`),
    ])
    for (const response of deletes) response.assertStatus(409)
  })

  test('a visa with candidates keeps at least their places', async ({ client }) => {
    const { tenant, token, trade } = await setup()
    const api = (method: 'post' | 'put', url: string, body: object) =>
      client[method](url).header('X-Tenant', 'acme').bearerToken(token).json(body)
    const employer = await api('post', '/companies', { name: 'Al-Noor Co.', country: 'Qatar' })
    const base = {
      companyUuid: employer.body().data.uuid,
      contractNumber: 'CN-1',
      title: 'Project',
      status: 'active',
    }
    const contract = await api('post', '/contracts', {
      ...base,
      visas: [{ tradeUuid: trade.uuid, visaNumber: '1305083051', totalVisas: 5 }],
    })
    const visaUuid = contract.body().data.visas[0].uuid
    const { default: ContractVisa } = await import('#models/contract_visa')
    const visa = await ContractVisa.findOrFail(visaUuid)
    visa.allocatedVisas = 3
    await visa.save()
    void tenant

    const shrunk = await api('put', `/contracts/${contract.body().data.uuid}`, {
      ...base,
      visas: [{ uuid: visaUuid, tradeUuid: trade.uuid, visaNumber: '1305083051', totalVisas: 2 }],
    })
    const removed = await api('put', `/contracts/${contract.body().data.uuid}`, {
      ...base,
      visas: [],
    })

    shrunk.assertStatus(422)
    removed.assertStatus(422)
  })

  test('viewers can only look', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client
      .post('/agents')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ name: 'Someone', isActive: true })

    response.assertStatus(403)
  })
})
