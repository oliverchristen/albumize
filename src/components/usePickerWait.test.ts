import { describe, expect, it } from 'vitest'
import { afterCancel } from './usePickerWait'

describe('afterCancel', () => {
  it('stays quiet when the user closes the picker', () => expect(afterCancel(3_000)).toBeUndefined())
  it('helps when the photos did not arrive after a long wait', () => expect(afterCancel(120_000)).toBe('help'))
})
