import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import { CompanyFactory } from '#database/factories/company_factory'
import { ContractFactory } from '#database/factories/contract_factory'
import { ContractVisaFactory } from '#database/factories/contract_visa_factory'
import ContractVisa from '#models/contract_visa'
import type Tenant from '#models/tenant'
import Trade from '#models/trade'
import { CANDIDATE_STAGE } from '#shared/candidate'
import { CONTRACT_STATUS } from '#shared/contract'
import { createTenant, createToken, createUser } from '#tests/helpers'

const today = DateTime.now().toISODate()

async function createVisa(tenant: Tenant, totalVisas = 5) {
  const trade = await Trade.create({ tenantUuid: tenant.uuid, name: 'Welder' })
  const company = await CompanyFactory.merge({ tenantUuid: tenant.uuid }).create()
  const contract = await ContractFactory.merge({
    tenantUuid: tenant.uuid,
    companyUuid: company.uuid,
    status: CONTRACT_STATUS.active,
  }).create()
  return ContractVisaFactory.merge({
    tenantUuid: tenant.uuid,
    contractUuid: contract.uuid,
    tradeUuid: trade.uuid,
    totalVisas,
  }).create()
}

const newCandidate = (overrides = {}) => ({
  name: 'Usman Akhtar',
  fatherName: 'Nadeem Akhtar',
  dateOfBirth: '1995-04-12',
  passportNumber: 'ab1234567',
  passportExpiryDate: '2031-04-11',
  cnicNumber: '35202-1234567-1',
  phoneNumber: '+92 300 1234567',
  ...overrides,
})

test.group('Candidate forms', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('creates a candidate placed on a visa and uses one of its places', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const visa = await createVisa(tenant)
    const token = await createToken(await createUser(tenant, roles.dataEntry))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate({ contractVisaUuid: visa.uuid }))

    response.assertStatus(201)
    const { data } = response.body()
    assert.equal(data.passportNumber, 'AB1234567')
    assert.equal(data.trade.name, 'Welder')
    assert.equal(data.nextStep, 'medical')
    assert.equal(data.activities[0].activityType, 'created')
    await visa.refresh()
    assert.equal(visa.allocatedVisas, 1)
  })

  test('refuses a full visa and a passport already in use', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const visa = await createVisa(tenant, 1)
    visa.allocatedVisas = 1
    await visa.save()
    await CandidateFactory.merge({ tenantUuid: tenant.uuid, passportNumber: 'AB1234567' }).create()
    const token = await createToken(await createUser(tenant, roles.admin))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate({ contractVisaUuid: visa.uuid }))
    const fields = response.body().errors.map((error: { field: string }) => error.field)

    response.assertStatus(422)
    assert.include(fields, 'passportNumber')
  })

  test('a full visa is refused on its own', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const visa = await createVisa(tenant, 1)
    visa.allocatedVisas = 1
    await visa.save()
    const token = await createToken(await createUser(tenant, roles.admin))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate({ contractVisaUuid: visa.uuid }))

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'contractVisaUuid')
  })

  test('cannot place a candidate on another company’s visa', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const otherVisa = await createVisa(other.tenant)
    const token = await createToken(await createUser(tenant, roles.admin))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate({ contractVisaUuid: otherVisa.uuid }))

    response.assertStatus(422)
  })

  test('moving to another visa frees the old place', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const first = await createVisa(tenant)
    const second = await ContractVisaFactory.merge({
      tenantUuid: tenant.uuid,
      contractUuid: first.contractUuid,
      tradeUuid: first.tradeUuid,
    }).create()
    const token = await createToken(await createUser(tenant, roles.admin))
    const created = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate({ contractVisaUuid: first.uuid }))

    await client
      .put(`/candidates/${created.body().data.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate({ contractVisaUuid: second.uuid }))

    const [firstAfter, secondAfter] = await Promise.all([
      ContractVisa.findOrFail(first.uuid),
      ContractVisa.findOrFail(second.uuid),
    ])
    assert.equal(firstAfter.allocatedVisas, 0)
    assert.equal(secondAfter.allocatedVisas, 1)
  })

  test('records each step in order until departure', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const visa = await createVisa(tenant)
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.manager))
    const record = (body: object) =>
      client
        .post(`/candidates/${candidate.uuid}/steps`)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json(body)

    const steps = [
      { step: 'medical', medicalDate: today, medicalStatus: 'fit' },
      { step: 'e_number_application', eNumberApplicationDate: today },
      { step: 'e_number_issue', eNumber: 'E-12345678' },
      { step: 'dropbox', dropboxSubmissionDate: today },
      { step: 'visa', visaStatus: 'issued', visaIssuedDate: today, contractVisaUuid: visa.uuid },
      {
        step: 'protector',
        protectorDate: today,
        protectorRegistrationNumber: 'PE-1234567',
        insurancePolicyNumber: 'SLIC-12345678',
      },
      { step: 'flight', flightDate: today, flightNumber: 'pk761' },
      { step: 'departure', fileDeliveredDate: today },
    ]
    let last
    for (const step of steps) {
      last = await record(step)
      last.assertStatus(200)
    }

    const { data } = last!.body()
    assert.equal(data.stage, CANDIDATE_STAGE.departed)
    assert.isNull(data.nextStep)
    assert.equal(data.flightNumber, 'PK761')
    assert.equal(data.protectorRegistrationNumber, 'PE-1234567')
    assert.lengthOf(data.activities, steps.length)
  })

  test('refuses a step the candidate isn’t due for', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.manager))

    const response = await client
      .post(`/candidates/${candidate.uuid}/steps`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ step: 'flight', flightDate: today, flightNumber: 'PK761' })

    response.assertStatus(422)
    assert.equal(response.body().errors[0].field, 'step')
  })

  test('viewers cannot create candidates', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(newCandidate())

    response.assertStatus(403)
  })
})
