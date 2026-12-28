import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readHomeCards, saveHomeCards } from '../assets/skin/homeCards.ts'
import { isKept } from '../assets/skin/keepSettings.ts'

const memory = () => { const map = new Map(); return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) } }
const cards = { profiles: [{ id: 'a', name: 'Soup' }, { id: 'b', name: 'Rao' }], activeProfileId: 'a' }

test('home cards: the last cards return, on the profile that was selected last', () => {
  const s = memory()
  saveHomeCards(cards, s)
  assert.deepEqual(readHomeCards(null, s), cards)
  assert.equal(readHomeCards('b', s).activeProfileId, 'b')
  assert.equal(readHomeCards('gone', s).activeProfileId, 'a')
  assert.ok(![...s.map.keys()].some(isKept), 'not part of the settings kept in Decaid')
})

test('home cards: nothing or nonsense in storage means the sample cards', () => {
  for (const value of [null, '', '{', 'null', '{"profiles":[]}', '{"profiles":[{"id":1}],"activeProfileId":"a"}']) {
    assert.equal(readHomeCards('a', { getItem: () => value }), null)
  }
})
