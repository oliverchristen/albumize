import { describe, expect, it } from 'vitest'
import { versionId } from './build/version'
import { newerVersion } from './newVersion'

// Real commits of this repository: 64 digits. Other repositories have 40.
const own = 'c8cab646aec72b6abd3ef30338ffb5cd2c4700760e4a7d09420497ec515ecf27'
const other = '487e11e70367a51985fc82932c47bbff970912c14e0db72874acfef58228d4eb'
/** What the build writes into version.txt. */
const file = (build: string) => versionId(build) + '\n'

describe.each([['64 digits', own, other], ['40 digits', own.slice(0, 40), other.slice(0, 40)]])('newerVersion, commits with %s', (_name, own, other) => {
  it('finds another version', () => expect(newerVersion(file(other), own)).toBe(versionId(other)))
  it('ignores the version that runs', () => expect(newerVersion(file(own), own)).toBeNull())
  it('ignores an answer that is not a commit', () => {
    expect(newerVersion('<!doctype html><title>Not found</title>', own)).toBeNull()
    expect(newerVersion('', own)).toBeNull()
    expect(newerVersion('dev', own)).toBeNull()
  })
})
