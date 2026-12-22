import { describe, expect, it } from 'vitest'
import { nearestStop, stepTarget, targetStops } from './stepTarget'

const up = (v: number) => stepTarget(v, 1, 10000)
const down = (v: number) => stepTarget(v, -1, 10000)

describe('stepTarget', () => {
  it('snaps to the next round number', () => {
    expect(up(24)).toBe(25)
    expect(down(24)).toBe(20)
    expect(up(25)).toBe(30)
    expect(down(25)).toBe(20)
  })
  it('uses larger steps for larger albums', () => {
    expect(up(95)).toBe(100)
    expect(up(100)).toBe(110)
    expect(down(110)).toBe(100)
    expect(down(100)).toBe(95)
    expect(up(297)).toBe(300)
    expect(up(300)).toBe(350)
    expect(down(350)).toBe(300)
    expect(down(300)).toBe(290)
    expect(down(305)).toBe(300)
    expect(up(305)).toBe(350)
  })
  it('stays within 1 and the maximum', () => {
    expect(down(3)).toBe(1)
    expect(down(5)).toBe(1)
    expect(stepTarget(220, 1, 223)).toBe(223)
    expect(stepTarget(223, -1, 223)).toBe(220)
  })
})

describe('targetStops', () => {
  it('runs from 1 to the maximum over the round numbers', () => {
    expect(targetStops(1)).toEqual([1])
    expect(targetStops(12)).toEqual([1, 5, 10, 12])
    const stops = targetStops(412)
    expect(stops).toContain(90)
    expect(stops.slice(-3)).toEqual([350, 400, 412])
  })
  it('starts at the smallest possible size', () => {
    expect(targetStops(20, 7)).toEqual([7, 10, 15, 20])
    expect(targetStops(0, 0)).toEqual([0])
    expect(stepTarget(10, -1, 20, 7)).toBe(7)
  })
  it('finds the closest stop for a typed number', () => {
    const stops = targetStops(412)
    expect(stops[nearestStop(stops, 92)]).toBe(90)
    expect(stops[nearestStop(stops, 412)]).toBe(412)
    expect(stops[nearestStop(stops, 1)]).toBe(1)
  })
})
