import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { AgentFactory } from '#database/factories/agent_factory'
import { CandidateFactory } from '#database/factories/candidate_factory'
import type Tenant from '#models/tenant'
import { BILLED_TO } from '#shared/candidate'
import { createTenant, createToken, createUser } from '#tests/helpers'

const monthStart = (monthsAgo: number) =>
  DateTime.now().minus({ months: monthsAgo }).startOf('month')

async function agentWithCandidate(tenant: Tenant, name = 'Ali Aslam') {
  const agent = await AgentFactory.merge({
    tenantUuid: tenant.uuid,
    name,
    candidateFee: 100_000,
    paymentTermsDays: 30,
  }).create()
  const candidate = await CandidateFactory.merge({
    tenantUuid: tenant.uuid,
    agentUuid: agent.uuid,
    billedTo: BILLED_TO.agent,
  }).create()
  return { agent, candidate }
}

test.group('Money over time', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('collected per month and what agents owed past due at each month end', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent, candidate } = await agentWithCandidate(tenant)
    const token = await createToken(await createUser(tenant, roles.manager))
    const api = (url: string, body?: object) =>
      body
        ? client.post(url).header('X-Tenant', 'acme').bearerToken(token).json(body)
        : client.get(url).header('X-Tenant', 'acme').bearerToken(token)

    // Charged on the 1st three months ago, due 30 days later
    await api(`/candidates/${candidate.uuid}/payments`, {
      kind: 'charge',
      amount: 100_000,
      description: 'Service fee',
      paidOn: monthStart(3).toISODate(),
    })
    await api(`/agents/${agent.uuid}/payments`, {
      kind: 'payment',
      amount: 40_000,
      method: 'cash',
      paidOn: monthStart(1).plus({ days: 4 }).toISODate(),
    })
    await api(`/agents/${agent.uuid}/payments`, {
      kind: 'refund',
      amount: 5_000,
      method: 'cash',
      paidOn: monthStart(1).plus({ days: 9 }).toISODate(),
    })

    const response = await api(`/payments/trends?agentUuid=${agent.uuid}`)

    response.assertStatus(200)
    const months = response.body().data as { month: string; collected: number; overdue: number }[]
    assert.lengthOf(months, 12)
    const at = (monthsAgo: number) =>
      months.find((row) => row.month === monthStart(monthsAgo).toFormat('yyyy-MM'))!
    // Not due yet at the end of the month it was charged
    assert.deepEqual(at(3), { month: at(3).month, collected: 0, overdue: 0 })
    assert.equal(at(2).overdue, 100_000)
    assert.equal(at(1).collected, 35_000)
    assert.equal(at(1).overdue, 65_000)
  })

  test('who paid in a period, candidates paying directly in one row', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const first = await agentWithCandidate(tenant, 'Ali Aslam')
    const second = await agentWithCandidate(tenant, 'Bilal Khan')
    const direct = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.manager))
    const today = DateTime.now().toISODate()
    const pay = (url: string, amount: number, paidOn = today) =>
      client
        .post(url)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json({ kind: 'payment', amount, method: 'cash', paidOn })
    await pay(`/agents/${first.agent.uuid}/payments`, 10_000)
    await pay(`/agents/${second.agent.uuid}/payments`, 30_000)
    await pay(`/candidates/${direct.uuid}/payments`, 20_000)
    // Outside the period
    await pay(`/agents/${first.agent.uuid}/payments`, 99_000, monthStart(2).toISODate())

    const response = await client
      .get('/payments/by-agent')
      .qs({ from: monthStart(0).toISODate(), to: today })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(200)
    assert.deepEqual(
      response
        .body()
        .data.map((row: { agent: { name: string } | null; collected: number }) => [
          row.agent?.name ?? null,
          row.collected,
        ]),
      [
        ['Bilal Khan', 30_000],
        [null, 20_000],
        ['Ali Aslam', 10_000],
      ]
    )
  })

  test('the dashboard and agents list show this month’s money', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const { agent } = await agentWithCandidate(tenant)
    const token = await createToken(await createUser(tenant, roles.manager))
    await client
      .post(`/agents/${agent.uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ kind: 'payment', amount: 25_000, method: 'cash', paidOn: DateTime.now().toISODate() })

    const dashboard = await client.get('/dashboard').header('X-Tenant', 'acme').bearerToken(token)
    const agents = await client.get('/agents').header('X-Tenant', 'acme').bearerToken(token)

    assert.equal(dashboard.body().data.collected.thisMonth, 25_000)
    assert.equal(dashboard.body().data.collected.thisYear >= 25_000, true)
    assert.equal(agents.body().data[0].account.paidThisMonth, 25_000)
  })

  test('viewers can’t see money over time, other companies’ money isn’t counted', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const { agent } = await agentWithCandidate(other.tenant)
    const otherToken = await createToken(await createUser(other.tenant, other.roles.manager))
    await client
      .post(`/agents/${agent.uuid}/payments`)
      .header('X-Tenant', 'other')
      .bearerToken(otherToken)
      .json({ kind: 'payment', amount: 50_000, method: 'cash', paidOn: DateTime.now().toISODate() })
    const viewer = await createToken(await createUser(tenant, roles.viewer))
    const manager = await createToken(await createUser(tenant, roles.manager))

    const viewerTrends = await client
      .get('/payments/trends')
      .header('X-Tenant', 'acme')
      .bearerToken(viewer)
    const viewerRanking = await client
      .get('/payments/by-agent')
      .header('X-Tenant', 'acme')
      .bearerToken(viewer)
    const trends = await client
      .get('/payments/trends')
      .header('X-Tenant', 'acme')
      .bearerToken(manager)
    const ranking = await client
      .get('/payments/by-agent')
      .header('X-Tenant', 'acme')
      .bearerToken(manager)

    viewerTrends.assertStatus(403)
    viewerRanking.assertStatus(403)
    assert.isTrue(trends.body().data.every((row: { collected: number }) => row.collected === 0))
    assert.lengthOf(ranking.body().data, 0)
  })
})
