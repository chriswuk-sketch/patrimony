import test from 'node:test'
import assert from 'node:assert/strict'
import { LOCAL_AUTHORITIES, laToSlug } from '../src/lib/localAuthorities.js'

test('slugs follow the official Land Registry names', () => {
  assert.equal(laToSlug('Kensington and Chelsea'), 'kensington-and-chelsea')
  assert.equal(laToSlug('Westminster'), 'city-of-westminster')
  assert.equal(laToSlug('Durham'), 'county-durham')
})

test('every listed area has its own slug', () => {
  assert.equal(new Set(LOCAL_AUTHORITIES.map(laToSlug)).size, LOCAL_AUTHORITIES.length)
})
