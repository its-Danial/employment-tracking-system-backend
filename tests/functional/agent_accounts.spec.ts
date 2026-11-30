import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { AgentFactory } from '#database/factories/agent_factory'
import { CandidateFactory } from '#database/factories/candidate_factory'
import { RoleFactory } from '#database/factories/role_factory'
import type Agent from '#models/agent'
import type Tenant from '#models/tenant'
import { BILLED_TO } from '#shared/candidate'
import { PERMISSIONS } from '#shared/permissions'
import { createTenant, createToken, createUser } from '#tests/helpers'

const newCandidate = (overrides = {}) => ({
  name: 'Usman Akhtar',
  fatherName: 'Nadeem Akhtar',
  dateOfBirth: '1995-04-12',
  passportNumber: 'ab1234567',
  passportExpiryDate: '2031-04-11',
  cnicNumber: '35202-1234567-1',
  ...overrides,
})

const day = (daysAgo = 0) => DateTime.now().minus({ days: daysAgo }).toISODate()

async function agentWithCandidates(tenant: Tenant, count = 2) {
  const agent = await AgentFactory.merge({
    tenantUuid: tenant.uuid,
    candidateFee: 200_000,
    paymentTermsDays: 30,
  }).create()
  const candidates = await CandidateFactory.merge({
    tenantUuid: tenant.uuid,
    agentUuid: agent.uuid,
    billedTo: BILLED_TO.agent,
  }).createMany(count)
  return { agent, candidates }
}

test.group('Agent accounts', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('charges for an agent’s candidates go on the agent, who pays in instalments', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent, candidates } = await agentWithCandidates(tenant)
    const token = await createToken(await createUser(tenant, roles.manager))
    const api = (method: 'get' | 'post', url: string, body?: object) =>
      client[method](url)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json(body ?? {})

    // Charged 70 days ago, due 40 days ago
    await api('post', `/candidates/${candidates[0].uuid}/payments`, {
      kind: 'charge',
      amount: 200_000,
      description: 'Service fee',
      paidOn: day(70),
    })
    // Charged today, due in 30 days
    await api('post', `/candidates/${candidates[1].uuid}/payments`, {
      kind: 'charge',
      amount: 200_000,
      description: 'Service fee',
      paidOn: day(),
    })
    await api('post', `/agents/${agent.uuid}/payments`, {
      kind: 'payment',
      amount: 30_000,
      method: 'cash',
      paidOn: day(20),
    })
    const last = await api('post', `/agents/${agent.uuid}/payments`, {
      kind: 'payment',
      amount: 50_000,
      method: 'bank_transfer',
      paidOn: day(5),
    })

    last.assertStatus(201)
    const { summary, entries, contracts, candidates: owing } = last.body().data
    // Neither candidate is placed on a visa yet, so both share the group without a contract
    assert.lengthOf(contracts, 1)
    assert.isNull(contracts[0].contract)
    assert.include(contracts[0], { candidatesCount: 2, charged: 400_000, paid: 80_000 })
    assert.equal(contracts[0].status, 'overdue')
    assert.equal(summary.balance, 320_000)
    // The old charge is only partly covered by the 80,000 paid
    assert.equal(summary.overdue, 120_000)
    assert.deepEqual(summary.aging, {
      notDue: 200_000,
      days1To30: 0,
      days31To60: 120_000,
      over60: 0,
    })
    assert.deepEqual(summary.lastPayment, { amount: 50_000, paidOn: day(5) })
    assert.equal(entries[0].balanceAfter, 320_000)
    const payment = entries.find((entry: { kind: string }) => entry.kind === 'payment')
    assert.equal(payment.agent.uuid, agent.uuid)
    assert.isNull(payment.candidate)
    assert.equal(payment.balanceAfter, 120_000)
    assert.deepEqual(
      owing.map((row: { status: string; paid: number }) => [row.status, row.paid]),
      [
        ['overdue', 80_000],
        ['not_due', 0],
      ]
    )

    const ledger = await api('get', `/candidates/${candidates[0].uuid}/payments`)
    assert.equal(ledger.body().data.billing.status, 'overdue')
    assert.equal(ledger.body().data.totals.outstanding, 120_000)
  })

  test('a candidate billed to their agent can’t pay directly', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const { candidates } = await agentWithCandidates(tenant, 1)
    const token = await createToken(await createUser(tenant, roles.manager))

    const response = await client
      .post(`/candidates/${candidates[0].uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ kind: 'payment', amount: 1000, paidOn: day() })

    response.assertStatus(422)
    response.assertBodyContains({ errors: [{ field: 'kind', rule: 'paidByAgent' }] })
  })

  test('a new candidate can put the agent’s fee on their account straight away', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const token = await createToken(await createUser(tenant, roles.dataEntry))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({
        name: 'Usman Akhtar',
        fatherName: 'Nadeem Akhtar',
        dateOfBirth: '1995-04-12',
        passportNumber: 'ab1234567',
        passportExpiryDate: '2031-04-11',
        cnicNumber: '35202-1234567-1',
        agentUuid: agent.uuid,
        agentCharge: { amount: 200_000, description: 'Service fee' },
      })

    response.assertStatus(201)
    assert.equal(response.body().data.billedTo, 'agent')
    const account = await client
      .get(`/agents/${agent.uuid}/account`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const [charge] = account.body().data.entries
    assert.equal(charge.amount, 200_000)
    assert.equal(charge.dueOn, DateTime.now().plus({ days: 30 }).toISODate())
  })

  test('billing an agent needs an agent', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.dataEntry))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({
        name: 'Usman Akhtar',
        fatherName: 'Nadeem Akhtar',
        dateOfBirth: '1995-04-12',
        passportNumber: 'ab1234567',
        passportExpiryDate: '2031-04-11',
        cnicNumber: '35202-1234567-1',
        billedTo: 'agent',
      })

    response.assertStatus(422)
    response.assertBodyContains({ errors: [{ field: 'billedTo' }] })
  })

  test('agents are listed with what they owe, the most overdue first', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const late = await agentWithCandidates(tenant, 1)
    const onTime = await agentWithCandidates(tenant, 1)
    const token = await createToken(await createUser(tenant, roles.manager))
    const charge = (candidateUuid: string, daysAgo: number) =>
      client
        .post(`/candidates/${candidateUuid}/payments`)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json({ kind: 'charge', amount: 100_000, description: 'Fee', paidOn: day(daysAgo) })
    await charge(late.candidates[0].uuid, 45)
    await charge(onTime.candidates[0].uuid, 1)

    const response = await client
      .get('/agents')
      .qs({ sortBy: 'overdue', sortOrder: 'desc' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(200)
    const [first, second] = response.body().data
    assert.equal(first.uuid, late.agent.uuid)
    assert.equal(first.account.overdue, 100_000)
    assert.equal(second.account.balance, 100_000)
    assert.equal(second.account.overdue, 0)
  })

  test('viewers see agents but not their money', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const token = await createToken(await createUser(tenant, roles.viewer))

    const list = await client.get('/agents').header('X-Tenant', 'acme').bearerToken(token)
    const account = await client
      .get(`/agents/${agent.uuid}/account`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const dashboard = await client.get('/dashboard').header('X-Tenant', 'acme').bearerToken(token)

    list.assertStatus(200)
    assert.isNull(list.body().data[0].account)
    assert.isNull(list.body().data[0].candidateFee)
    account.assertStatus(403)
    assert.isNull(dashboard.body().data.agentAccounts)
  })

  test('another company’s agent account can’t be read or paid into', async ({ client }) => {
    await createTenant('acme')
    const other = await createTenant('other')
    const { agent } = await agentWithCandidates(other.tenant, 0)
    const { tenant, roles } = await createTenant('third')
    const token = await createToken(await createUser(tenant, roles.admin))

    const read = await client
      .get(`/agents/${agent.uuid}/account`)
      .header('X-Tenant', 'third')
      .bearerToken(token)
    const pay = await client
      .post(`/agents/${agent.uuid}/payments`)
      .header('X-Tenant', 'third')
      .bearerToken(token)
      .json({ kind: 'payment', amount: 1000, paidOn: day() })

    read.assertStatus(422)
    pay.assertStatus(422)
  })

  test('an agent with money on their account can’t be deleted', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const agent: Agent = await AgentFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.admin))
    await client
      .post(`/agents/${agent.uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ kind: 'payment', amount: 5000, method: 'cash', paidOn: day() })

    const response = await client
      .delete(`/agents/${agent.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(409)
  })

  test('adding a candidate can only charge the agent with permission to record money', async ({
    client,
    assert,
  }) => {
    const { tenant } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const role = await RoleFactory.merge({
      tenantUuid: tenant.uuid,
      permissions: [PERMISSIONS.candidates.create, PERMISSIONS.candidates.view],
    }).create()
    const token = await createToken(await createUser(tenant, role))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(
        newCandidate({
          agentUuid: agent.uuid,
          agentCharge: { amount: 10_000_000, description: 'x' },
        })
      )

    response.assertStatus(403)
    const charges = await agent.related('payments').query()
    assert.lengthOf(charges, 0)
  })

  test('the first agent charge needs the candidate billed to the agent', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const token = await createToken(await createUser(tenant, roles.manager))

    const response = await client
      .post('/candidates')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json(
        newCandidate({
          agentUuid: agent.uuid,
          billedTo: 'candidate',
          agentCharge: { amount: 100_000, description: 'Service fee' },
        })
      )

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [{ field: 'agentCharge', rule: 'agentChargeNeedsAgent' }],
    })
  })

  test('an agent can’t be charged for a candidate who pays directly', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const direct = await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      agentUuid: agent.uuid,
      billedTo: BILLED_TO.candidate,
    }).create()
    const token = await createToken(await createUser(tenant, roles.manager))

    const response = await client
      .post(`/agents/${agent.uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({
        kind: 'charge',
        amount: 1000,
        description: 'Fee',
        paidOn: day(),
        candidateUuid: direct.uuid,
      })

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [{ field: 'candidateUuid', rule: 'candidatePaysDirectly' }],
    })
  })

  test('an agent account needs permission to see agents as well as money', async ({ client }) => {
    const { tenant } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const role = await RoleFactory.merge({
      tenantUuid: tenant.uuid,
      permissions: [PERMISSIONS.payments.view],
    }).create()
    const token = await createToken(await createUser(tenant, role))

    const response = await client
      .get(`/agents/${agent.uuid}/account`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(403)
  })

  test('editing an agent without sending the fee keeps it', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent } = await agentWithCandidates(tenant, 0)
    const token = await createToken(await createUser(tenant, roles.manager))

    const response = await client
      .put(`/agents/${agent.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ name: 'Renamed Agent', isActive: true })

    response.assertStatus(200)
    assert.equal(response.body().data.candidateFee, 200_000)
  })
})
