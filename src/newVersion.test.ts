import { describe, expect, it } from 'vitest'
import { newerVersion } from './newVersion'

const own = 'a'.repeat(40), other = 'b'.repeat(40)

describe('newerVersion', () => {
  it('finds another version', () => expect(newerVersion(other + '\n', own)).toBe(other))
  it('ignores the version that runs', () => expect(newerVersion(own + '\n', own)).toBeNull())
  it('ignores an answer that is not a commit', () => {
    expect(newerVersion('<!doctype html><title>Not found</title>', own)).toBeNull()
    expect(newerVersion('', own)).toBeNull()
    expect(newerVersion('dev', own)).toBeNull()
  })
})
