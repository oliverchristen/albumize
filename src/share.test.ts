import { describe, expect, it } from 'vitest'
import { claimShared, takeShared } from './share'

describe('takeShared', () => {
  it('gives the shared photos to one start page only', async () => {
    expect(await takeShared()).toEqual([])
    expect(claimShared()).toBe(true)
    expect(claimShared()).toBe(false)
  })
})
