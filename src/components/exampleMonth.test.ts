import { expect, it } from 'vitest'
import { exampleMonth } from './exampleMonth'

it('names the latest July that is over', () => {
  expect(exampleMonth('de', new Date(2026, 11, 26))).toBe('Juli 2026')
  expect(exampleMonth('en', new Date(2026, 6, 31))).toBe('July 2025')
  expect(exampleMonth('es', new Date(2026, 7, 1))).toBe('julio 2026')
})
