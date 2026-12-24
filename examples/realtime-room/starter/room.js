// Samples and role messages come from a local simulator.
export const grace = 10_000
export const limit = 300_000
export function createRoom(notify, now = Date.now) {
  const joined = now()
  let since = null
  let owner = true
  let sequence = 0
  let alerted = false
  function role(message) {
    if (message.sequence <= sequence) return
    sequence = message.sequence
    owner = message.owner
    if (!owner) reset()
  }
  function reset() {
    since = null
    alerted = false
  }
  function sample(members) {
    const time = now()
    const waiting = time - joined < grace
    const valid =
      members.length > 0 &&
      members.every((x) => x === 'quiet' || x === 'active')
    if (waiting || !owner || !valid || members.includes('active')) reset()
    else since ??= time
    const elapsed = since === null ? 0 : time - since
    if (!alerted && elapsed >= limit) {
      alerted = true
      notify()
    }
    return { elapsed, alerted, owner, waiting, valid }
  }
  return { role, sample }
}
