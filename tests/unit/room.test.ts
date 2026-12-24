import { test, expect, vi } from 'vitest'
import { createRoom } from '../../examples/realtime-room/starter/room.js'
import { loopAdvice } from '../../src/traceability/history.js'
test('real limits with virtual samples, interrupted activity, reentry and teardown', async () => {
  vi.useFakeTimers()
  const notify = vi.fn()
  const room = createRoom(notify)
  let members = ['quiet', 'quiet']
  const timer = setInterval(() => room.sample(members), 1000)
  try {
    await vi.advanceTimersByTimeAsync(309000)
    expect(notify).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(notify).toHaveBeenCalledTimes(1)
    members = ['active', 'quiet']
    await vi.advanceTimersByTimeAsync(1000)
    expect(room.sample(members).elapsed).toBe(0)
    members = ['quiet', 'quiet']
    await vi.advanceTimersByTimeAsync(301000)
    expect(notify).toHaveBeenCalledTimes(2)
    expect(createRoom(notify).sample(members).waiting).toBe(true)
  } finally {
    clearInterval(timer)
    vi.useRealTimers()
  }
})
test('even with progress there is no fourth automatic repair', () => {
  const runs = [0, 1, 2, 3].map((repair) => ({
    repair,
    deliveryStatus: 'BLOCKED',
    at: '',
    fixed: ['AC' + repair],
    problems: ['AC4'],
  }))
  expect(loopAdvice(runs.slice(0, 3))).toBe('review')
  expect(loopAdvice(runs)).toBe('limit')
  expect(
    loopAdvice([
      ...runs,
      { ...runs[3], deliveryStatus: 'READY_WITH_WARNINGS' },
    ]),
  ).toBe('done')
})
