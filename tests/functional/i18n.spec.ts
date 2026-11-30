import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import { createTenant } from '#tests/helpers'

test.group('Translations', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('error messages follow the Accept-Language header', async ({ client }) => {
    await createTenant('acme')
    const login = (language: string) =>
      client
        .post('/auth/login')
        .header('X-Tenant', 'acme')
        .header('Accept-Language', language)
        .json({ email: 'nobody@acme.test', password: 'wrong-password' })

    const english = await login('en')
    const urdu = await login('ur')

    english.assertBodyContains({ message: 'Invalid email or password' })
    urdu.assertBodyContains({ message: 'ای میل یا پاس ورڈ غلط ہے' })
  })

  test('validation messages are translated, including field names', async ({ client }) => {
    await createTenant('acme')

    const response = await client
      .post('/auth/login')
      .header('X-Tenant', 'acme')
      .header('Accept-Language', 'ur')
      .json({ email: 'not-an-email', password: 'Password@123' })

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [{ field: 'email', message: 'ای میل درست ای میل ایڈریس ہونا چاہیے' }],
    })
  })
})
