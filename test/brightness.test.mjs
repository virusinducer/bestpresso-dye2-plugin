import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { keepSettings } from '../assets/skin/keepSettings.ts'

// A Storage whose methods live on its prototype, like the browser's.
class FakeStorage {
  data = new Map()
  get length() { return this.data.size }
  key(i) { return [...this.data.keys()][i] ?? null }
  getItem(k) { return this.data.get(k) ?? null }
  setItem(k, v) { this.data.set(k, String(v)) }
  removeItem(k) { this.data.delete(k) }
}
const storage = () => new (class extends FakeStorage {})()
const PREFS = 'bestpresso.preferences.v1'
const LEVEL = 'bestpresso:display-brightness'

function store() {
  const state = { value: undefined, down: 0, posts: 0 }
  state.fetch = async (_url, init) => {
    if (state.down > 0) { state.down--; throw new Error('down') }
    if (init.method === 'POST') { state.posts++; state.value = JSON.parse(init.body); return { ok: true, status: 200 } }
    return state.value === undefined ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => state.value }
  }
  return state
}
const settle = () => new Promise((r) => setTimeout(r, 400))
const noPause = async () => {}

test('settings survive a move to a new, empty address', async () => {
  const kept = store()
  const first = storage()
  await keepSettings('api', first, kept.fetch, noPause)
  first.setItem(PREFS, '{"screensaverBrightness":99}')
  first.setItem(LEVEL, '99')
  first.setItem('bestpressoGateway', 'elsewhere')
  await settle()
  const second = storage()
  await keepSettings('api', second, kept.fetch, noPause)
  assert.equal(second.getItem(PREFS), '{"screensaverBrightness":99}')
  assert.equal(second.getItem(LEVEL), '99')
  assert.equal(second.getItem('bestpressoGateway'), null)
})

test('a slow Decaid never gets the good copy overwritten by an empty address', async () => {
  const kept = store()
  kept.value = { [LEVEL]: '99' }
  kept.down = 2
  const fresh = storage()
  await keepSettings('api', fresh, kept.fetch, noPause)
  assert.equal(fresh.getItem(LEVEL), '99')
  assert.equal(kept.posts, 0)
})

test('an existing address seeds an empty store', async () => {
  const kept = store()
  const local = storage()
  local.setItem(LEVEL, '80')
  await keepSettings('api', local, kept.fetch, noPause)
  assert.equal(kept.value[LEVEL], '80')
})
