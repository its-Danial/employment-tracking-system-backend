import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import CandidateActivity from '#models/candidate_activity'
import { CANDIDATE_ACTIVITY, CANDIDATE_MEDICAL_STATUS, CANDIDATE_STAGE } from '#shared/candidate'
import { createTenant, createToken, createUser } from '#tests/helpers'

test.group('Candidates', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('lists only the current tenant’s candidates, filtered by stage', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    await CandidateFactory.merge({ tenantUuid: tenant.uuid, name: 'Ali Raza' }).create()
    await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      name: 'Bilal Khan',
      stage: CANDIDATE_STAGE.visa,
    }).create()
    await CandidateFactory.merge({
      tenantUuid: other.tenant.uuid,
      name: 'Other Visa',
      stage: CANDIDATE_STAGE.visa,
    }).create()
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client
      .get('/candidates')
      .qs({ page: 1, perPage: 10, stage: CANDIDATE_STAGE.visa })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    response.assertStatus(200)
    assert.deepEqual(
      response.body().data.map((candidate: { name: string }) => candidate.name),
      ['Bilal Khan']
    )
  })

  test('shows a candidate with their history, but not another tenant’s', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const user = await createUser(tenant, roles.viewer)
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const otherCandidate = await CandidateFactory.merge({ tenantUuid: other.tenant.uuid }).create()
    await CandidateActivity.create({
      tenantUuid: tenant.uuid,
      candidateUuid: candidate.uuid,
      performedByUuid: user.uuid,
      activityType: CANDIDATE_ACTIVITY.created,
    })
    const token = await createToken(user)

    const own = await client
      .get(`/candidates/${candidate.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const foreign = await client
      .get(`/candidates/${otherCandidate.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    own.assertStatus(200)
    assert.equal(own.body().data.activities[0].performedBy.uuid, user.uuid)
    foreign.assertStatus(422)
  })

  test('dashboard counts only the current tenant', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      stage: CANDIDATE_STAGE.medical,
    }).createMany(2)
    await CandidateFactory.merge({ tenantUuid: other.tenant.uuid }).createMany(3)
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client.get('/dashboard').header('X-Tenant', 'acme').bearerToken(token)

    response.assertStatus(200)
    assert.equal(response.body().data.totalCandidates, 2)
    assert.equal(response.body().data.stageCounts.medical, 2)
    assert.equal(response.body().data.stageCounts.registered, 0)
  })

  test('filters candidates who need attention', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    await CandidateFactory.merge({ tenantUuid: tenant.uuid, name: 'Fine' }).create()
    await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      name: 'Unfit',
      medicalStatus: CANDIDATE_MEDICAL_STATUS.unfit,
    }).create()
    const token = await createToken(await createUser(tenant, roles.viewer))

    const response = await client
      .get('/candidates')
      .qs({ needsAttention: true })
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    assert.deepEqual(
      response.body().data.map((candidate: { name: string }) => candidate.name),
      ['Unfit']
    )
  })

  test('filters and counts candidates with an expired or expiring passport', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const now = DateTime.now()
    const base = { tenantUuid: tenant.uuid, passportExpiryDate: now.plus({ years: 3 }) }
    await CandidateFactory.merge({ ...base, name: 'Fine' }).create()
    await CandidateFactory.merge({
      ...base,
      name: 'Passport soon',
      passportExpiryDate: now.plus({ months: 2 }),
    }).create()
    await CandidateFactory.merge({
      ...base,
      name: 'Old medical',
      stage: CANDIDATE_STAGE.medical,
      medicalStatus: CANDIDATE_MEDICAL_STATUS.fit,
      medicalDate: now.minus({ days: 85 }),
    }).create()
    // Unfit, so the medical has nothing left to expire
    await CandidateFactory.merge({
      ...base,
      name: 'Old unfit medical',
      stage: CANDIDATE_STAGE.medical,
      medicalStatus: CANDIDATE_MEDICAL_STATUS.unfit,
      medicalDate: now.minus({ days: 85 }),
    }).create()
    await CandidateFactory.merge({
      ...base,
      name: 'Departed',
      stage: CANDIDATE_STAGE.departed,
      passportExpiryDate: now.minus({ days: 1 }),
    }).create()
    await CandidateFactory.merge({
      tenantUuid: other.tenant.uuid,
      passportExpiryDate: now.minus({ days: 1 }),
    }).create()
    const token = await createToken(await createUser(tenant, roles.viewer))

    const list = await client
      .get('/candidates')
      .qs({ expiring: true, sortBy: 'name', sortOrder: 'asc' })
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const dashboard = await client.get('/dashboard').header('X-Tenant', 'acme').bearerToken(token)

    list.assertStatus(200)
    assert.deepEqual(
      list.body().data.map((candidate: { name: string }) => candidate.name),
      // Medical warnings are off for now (DOCUMENT_VALIDITY.medicalWarnings)
      ['Passport soon']
    )
    assert.deepEqual(
      list
        .body()
        .data.map((candidate: { expiryWarnings: { type: string }[] }) =>
          candidate.expiryWarnings.map((warning) => warning.type)
        ),
      [['passport_expiring']]
    )
    assert.equal(dashboard.body().data.expiringCount, 1)
  })

  test('viewers without the permission cannot list agents', async ({ client }) => {
    const { tenant } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, null))

    const response = await client.get('/agents').header('X-Tenant', 'acme').bearerToken(token)

    response.assertStatus(403)
  })
})
