import { test } from '@japa/runner'
import { PERMISSIONS } from '#shared/permissions'
import { describeRole } from '#utils/role_description'

test.group('Role descriptions', () => {
  test('a role that only records money does not also say it cannot see money', ({ assert }) => {
    const description = describeRole([PERMISSIONS.candidates.view, PERMISSIONS.payments.create])

    assert.include(description, 'Can add and change money.')
    assert.notInclude(description, 'see money')
  })

  test('a role with no money permission says so', ({ assert }) => {
    assert.include(describeRole([PERMISSIONS.candidates.view]), 'Can’t see money.')
  })
})
