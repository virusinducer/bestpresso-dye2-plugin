import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

test('Lite mode styles only apply while Lite mode is on', () => {
  const css = readFileSync('assets/skin/lite.css', 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/@media[^{]*\{/g, '')
  const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap(([, list]) => list.split(/,(?![^(]*\))/)).map((s) => s.trim())
  assert.ok(selectors.length > 40)
  for (const selector of selectors) assert.match(selector, /^:root\[data-lite\]/)
  assert.doesNotMatch(css, /gradient|cbcb13/i)
})
