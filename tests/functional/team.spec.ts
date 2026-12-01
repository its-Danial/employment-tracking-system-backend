import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import CandidateActivity from '#models/candidate_activity'
import { CANDIDATE_ACTIVITY } from '#shared/candidate'
import { createTenant, createToken, createUser } from '#tests/helpers'

test.group('Team (company users)', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('an admin adds a user who can then log in with the given role', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.admin))

    const created = await client.post('/users').header('X-Tenant', 'acme').bearerToken(token).json({
      fullName: 'New Clerk',
      email: 'clerk@acme.test',
      password: 'Password@123',
      roleUuid: roles.dataEntry.uuid,
    })
    const login = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .json({ email: 'clerk@acme.test', password: 'Password@123' })

    created.assertStatus(201)
    created.assertBodyContains({ data: { role: { name: 'Data Entry' }, isActive: true } })
    login.assertStatus(200)
  })

  test('refuses a role from another company and a duplicate email', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const admin = await createUser(tenant, roles.admin)
    const token = await createToken(admin)
    const add = (body: object) =>
      client
        .post('/users')
        .header('X-Tenant', 'acme')
        .bearerToken(token)
        .json({ fullName: 'Someone', password: 'Password@123', ...body })

    const foreignRole = await add({ email: 'a@acme.test', roleUuid: other.roles.admin.uuid })
    const duplicate = await add({ email: admin.email })

    foreignRole.assertStatus(422)
    duplicate.assertStatus(422)
  })

  test('the last admin and your own account stay protected', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const admin = await createUser(tenant, roles.admin)
    const token = await createToken(admin)

    const lockSelf = await client
      .put(`/users/${admin.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ isActive: false })
    const deleteSelf = await client
      .delete(`/users/${admin.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)

    lockSelf.assertStatus(409)
    deleteSelf.assertStatus(409)
  })

  test('a user with recorded work is deactivated, not deleted, and signed out', async ({
    client,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const admin = await createUser(tenant, roles.admin)
    const clerk = await createUser(tenant, roles.dataEntry)
    const clerkToken = await createToken(clerk)
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    await CandidateActivity.create({
      tenantUuid: tenant.uuid,
      candidateUuid: candidate.uuid,
      performedByUuid: clerk.uuid,
      activityType: CANDIDATE_ACTIVITY.created,
    })
    const token = await createToken(admin)

    const deleted = await client
      .delete(`/users/${clerk.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    const deactivated = await client
      .put(`/users/${clerk.uuid}`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ isActive: false })
    const clerkAfter = await client
      .get('/auth/me')
      .header('X-Tenant', 'acme')
      .bearerToken(clerkToken)

    deleted.assertStatus(409)
    deactivated.assertStatus(200)
    clerkAfter.assertStatus(401)
  })

  test('only users with the permission manage the team', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.dataEntry))

    const response = await client
      .post('/users')
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .json({ fullName: 'X', email: 'x@acme.test', password: 'Password@123' })

    response.assertStatus(403)
  })
  test('each role says what it allows, in the requested language', async ({ client, assert }) => {
    const { tenant, roles } = await createTenant('acme')
    const token = await createToken(await createUser(tenant, roles.admin))
    const fetchRoles = async (language: string) => {
      const response = await client
        .get('/users/roles')
        .header('X-Tenant', 'acme')
        .header('Accept-Language', language)
        .bearerToken(token)
      response.assertStatus(200)
      const summaries = response
        .body()
        .data.map((role: { name: string; description: string }) => [role.name, role.description])
      return Object.fromEntries(summaries)
    }

    const english = await fetchRoles('en')
    const urdu = await fetchRoles('ur')

    assert.equal(
      english['Admin'],
      'Can do everything, including adding people to the team and changing settings.'
    )
    assert.equal(
      english['Viewer'],
      'Can only look, not change anything. Can see candidates, contracts, employers, agents, and trades. Can’t see money. Can’t download passport and ID scans.'
    )
    assert.include(english['Data Entry'], 'Can add and change candidates and money.')
    assert.equal(urdu['Viewer'].split('۔')[0], 'صرف دیکھ سکتے ہیں، کچھ بدل نہیں سکتے')
  })
})
