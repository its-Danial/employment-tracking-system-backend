import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import { createTenant, createToken, createUser } from '#tests/helpers'

const today = DateTime.now().toISODate()

test.group('Payments', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('records charges, payments and refunds and works out what is still owed', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const user = await createUser(tenant, roles.dataEntry)
    const token = await createToken(user)
    const record = (body: object) =>
      client
        .post(`/candidates/${candidate.uuid}/payments`)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json({ paidOn: today, ...body })

    await record({ kind: 'charge', amount: 250000, description: 'Service fee' })
    await record({ kind: 'payment', amount: 100000, method: 'cash', reference: 'R-1001' })
    const last = await record({ kind: 'refund', amount: 5000, method: 'bank_transfer' })

    last.assertStatus(201)
    const { entries, totals } = last.body().data
    assert.deepEqual(totals, {
      charged: 250000,
      received: 100000,
      refunded: 5000,
      outstanding: 155000,
    })
    assert.lengthOf(entries, 3)
    assert.equal(entries[0].recordedBy.uuid, user.uuid)
  })

  test('a charge needs a description, amounts are whole positive rupees', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.manager))
    const record = (body: object) =>
      client
        .post(`/candidates/${candidate.uuid}/payments`)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json({ paidOn: today, ...body })

    const noDescription = await record({ kind: 'charge', amount: 1000 })
    const negative = await record({ kind: 'payment', amount: -500 })
    const fraction = await record({ kind: 'payment', amount: 10.5 })

    noDescription.assertStatus(422)
    negative.assertStatus(422)
    fraction.assertStatus(422)
  })

  test('viewers never see money, data entry can’t delete it', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const viewer = await createToken(await createUser(tenant, roles.viewer))
    const dataEntry = await createToken(await createUser(tenant, roles.dataEntry))
    const created = await client
      .post(`/candidates/${candidate.uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(dataEntry)
      .json({ kind: 'payment', amount: 1000, paidOn: today })
    const paymentUuid = created.body().data.entries[0].uuid

    const viewerLedger = await client
      .get(`/candidates/${candidate.uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(viewer)
    const viewerList = await client.get('/payments').header('X-Tenant', 'acme').bearerToken(viewer)
    const dataEntryDelete = await client
      .delete(`/candidates/${candidate.uuid}/payments/${paymentUuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(dataEntry)

    viewerLedger.assertStatus(403)
    viewerList.assertStatus(403)
    dataEntryDelete.assertStatus(403)
  })

  test('the payments list and totals only include the current company', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const own = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const foreign = await CandidateFactory.merge({ tenantUuid: other.tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.admin))
    const otherToken = await createToken(await createUser(other.tenant, other.roles.admin))
    await client
      .post(`/candidates/${own.uuid}/payments`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ kind: 'payment', amount: 1000, paidOn: today })
    await client
      .post(`/candidates/${foreign.uuid}/payments`)
      .header('X-Tenant', 'other')
      .bearerToken(otherToken)
      .json({ kind: 'payment', amount: 9000, paidOn: today })

    const list = await client
      .get('/payments')
      .qs({ page: 1, perPage: 10 })
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const totals = await client
      .get('/payments/totals')
      .qs({ kind: 'payment' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    assert.lengthOf(list.body().data, 1)
    assert.equal(totals.body().data.received, 1000)
  })
})
