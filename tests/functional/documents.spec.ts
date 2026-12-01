import { randomUUID } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'
import { CandidateFactory } from '#database/factories/candidate_factory'
import CandidateDocument from '#models/candidate_document'
import { STORAGE_QUOTA_MB } from '#services/document_service'
import { createTenant, createToken, createUser } from '#tests/helpers'

// A real 1x1 PNG, the upload checks file contents, not just the extension
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

async function pngFile() {
  const path = join(await mkdtemp(join(tmpdir(), 'ets-')), 'passport.png')
  await writeFile(path, PNG)
  return path
}

test.group('Candidate documents', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('an uploaded file is encrypted in storage and downloads as the original', async ({
    client,
    assert,
    cleanup,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.dataEntry))

    const upload = await client
      .post(`/candidates/${candidate.uuid}/documents`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .field('type', 'passport')
      .file('file', await pngFile())
    upload.assertStatus(201)

    const [document] = upload.body().data.documents
    const stored = await CandidateDocument.findOrFail(document.uuid)
    cleanup(() => drive.use().delete(stored.fileKey))
    const onDisk = Buffer.from(await drive.use().getBytes(stored.fileKey))
    assert.isFalse(onDisk.includes(PNG.subarray(0, 8)), 'file on disk must not be readable')

    const download = await client
      .get(`/candidates/${candidate.uuid}/documents/${document.uuid}/download`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
    download.assertStatus(200)
    download.assertHeader('cache-control', 'no-store')
    assert.match(download.header('content-disposition') ?? '', /^attachment/)
    assert.isTrue(Buffer.from(download.body()).equals(PNG))
    assert.equal(upload.body().data.activities[0].activityType, 'document_uploaded')
  })

  test('documents need a login and can’t be reached from another company', async ({
    client,
    cleanup,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const other = await createTenant('other')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const token = await createToken(await createUser(tenant, roles.admin))
    const otherToken = await createToken(await createUser(other.tenant, other.roles.admin))
    const upload = await client
      .post(`/candidates/${candidate.uuid}/documents`)
      .header('X-Tenant', 'acme')
      .bearerToken(token)
      .field('type', 'cnic')
      .file('file', await pngFile())
    const [document] = upload.body().data.documents
    const stored = await CandidateDocument.findOrFail(document.uuid)
    cleanup(() => drive.use().delete(stored.fileKey))
    const url = `/candidates/${candidate.uuid}/documents/${document.uuid}/download`

    const anonymous = await client.get(url).header('X-Tenant', 'acme')
    const otherCompany = await client.get(url).header('X-Tenant', 'other').bearerToken(otherToken)
    const direct = await client.get(`/uploads/${stored.fileKey}`)

    anonymous.assertStatus(401)
    otherCompany.assertStatus(422)
    direct.assertStatus(404)
  })

  test('viewers can’t upload, and only allowed file types are accepted', async ({ client }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const viewer = await createToken(await createUser(tenant, roles.viewer))
    const admin = await createToken(await createUser(tenant, roles.admin))
    const script = join(await mkdtemp(join(tmpdir(), 'ets-')), 'run.html')
    await writeFile(script, '<script>alert(1)</script>')

    const byViewer = await client
      .post(`/candidates/${candidate.uuid}/documents`)
      .header('X-Tenant', 'acme')
      .bearerToken(viewer)
      .field('type', 'passport')
      .file('file', await pngFile())
    const html = await client
      .post(`/candidates/${candidate.uuid}/documents`)
      .header('X-Tenant', 'acme')
      .bearerToken(admin)
      .field('type', 'passport')
      .file('file', script)

    byViewer.assertStatus(403)
    html.assertStatus(422)
  })
})

test.group('Sensitive fields', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('passport, CNIC and phone are unreadable in the database but searchable by exact number', async ({
    client,
    assert,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({
      tenantUuid: tenant.uuid,
      passportNumber: 'AB1234567',
      cnicNumber: '35202-1234567-1',
      phoneNumber: '+92 300 1234567',
    }).create()
    const token = await createToken(await createUser(tenant, roles.viewer))

    const row = await db.from('candidates').where('uuid', candidate.uuid).firstOrFail()
    const stored = JSON.stringify(row)
    assert.notInclude(stored, 'AB1234567')
    assert.notInclude(stored, '1234567-1')
    assert.notInclude(stored, '300 1234567')

    const search = (term: string) =>
      client.get('/candidates').qs({ search: term }).header('X-Tenant', 'acme').bearerToken(token)
    const byPassport = await search('ab1234567')
    const byCnic = await search('3520212345671')
    const partial = await search('AB1234')

    assert.equal(byPassport.body().data[0].passportNumber, 'AB1234567')
    assert.lengthOf(byCnic.body().data, 1)
    assert.lengthOf(partial.body().data, 0)
  })
  test('only roles allowed to download scans get them, and the uploader is recorded', async ({
    client,
    assert,
    cleanup,
  }) => {
    const { tenant, roles } = await createTenant('acme')
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    const dataEntry = await createUser(tenant, roles.dataEntry)
    const upload = await client
      .post(`/candidates/${candidate.uuid}/documents`)
      .header('X-Tenant', 'acme')
      .bearerToken(await createToken(dataEntry))
      .field('type', 'passport')
      .file('file', await pngFile())
    const [document] = upload.body().data.documents
    const stored = await CandidateDocument.findOrFail(document.uuid)
    cleanup(() => drive.use().delete(stored.fileKey))

    const download = (token: string) =>
      client
        .get(`/candidates/${candidate.uuid}/documents/${document.uuid}/download`)
        .header('X-Tenant', 'acme')
        .bearerToken(token)
    const viewer = await download(await createToken(await createUser(tenant, roles.viewer)))
    const manager = await download(await createToken(await createUser(tenant, roles.manager)))

    viewer.assertStatus(403)
    manager.assertStatus(200)
    assert.equal(stored.uploadedByUuid, dataEntry.uuid)
  })

  test('a full company storage refuses more uploads', async ({ client }) => {
    const { tenant, roles } = await createTenant('demo')
    tenant.isDemo = true
    await tenant.save()
    const candidate = await CandidateFactory.merge({ tenantUuid: tenant.uuid }).create()
    // A record of an earlier upload that already fills the demo quota, no file needed
    await db.table('candidate_documents').insert({
      tenant_uuid: tenant.uuid,
      candidate_uuid: candidate.uuid,
      type: 'passport',
      file_key: `test/${randomUUID()}.enc`,
      original_name: 'big.pdf',
      mime_type: 'application/pdf',
      size_bytes: STORAGE_QUOTA_MB.demo * 1024 * 1024,
      created_at: new Date(),
      updated_at: new Date(),
    })

    const upload = await client
      .post(`/candidates/${candidate.uuid}/documents`)
      .header('X-Tenant', 'demo')
      .bearerToken(await createToken(await createUser(tenant, roles.admin)))
      .field('type', 'passport')
      .file('file', await pngFile())

    upload.assertStatus(422)
    upload.assertBodyContains({ errors: [{ field: 'file', rule: 'storageFull' }] })
  })
})
