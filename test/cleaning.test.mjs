import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleaningCards } from '../assets/skin/cleaningCards.ts'

test('cleaning menu: exact copies once, same names told apart by their steps', () => {
  const p = (id, name, ...profileSteps) => ({ id, name, profileSteps })
  const cards = cleaningCards([p('a', 'Forward flush', 1, 2), p('b', 'Forward Flush x5', 1, 2, 3), p('c', 'Forward flush', 1, 2), p('d', 'Weber', 9), p('e', 'Forward Flush x5', 1, 2)])
  assert.deepEqual(cards.map((c) => [c.profile.id, c.detail]), [['a', null], ['b', '3 steps'], ['d', null], ['e', '2 steps']])
})
