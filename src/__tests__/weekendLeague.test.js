import { describe, it, expect } from 'vitest'
import { LEAGUE_ENTRY, LEAGUE_OPENS, qualifies, winsToGo, untilOpen, opensIn, leagueKey, leagueWindow, isLive, openFixtures, acceptsResults, cleanResult, lineFor, tableOrder, nextOpen, lastLeagueKey } from '../game/leagueRules'
import { leagueClubs } from '../game/leagueClubs'
import { cleanClub } from '../state/leagueStore'
import { leagueJoin, leagueInfo } from '../../server/lagos.js'

// An in-memory stand-in for the save store
function memSaves() {
  const m = new Map()
  return async (action, mode, key, data) => {
    const k = `${mode}|${key}`
    if (action === 'get') return m.has(k) ? { data: m.get(k) } : null
    m.set(k, data)
    return { ok: true }
  }
}

describe('Weekend League entry', () => {
  it('takes 10 wins', () => {
    expect(LEAGUE_ENTRY).toBe(10)
    expect(qualifies(9)).toBe(false)
    expect(qualifies(10)).toBe(true)
    expect(winsToGo(7)).toBe(3)
    expect(winsToGo(40)).toBe(0)
    expect(winsToGo(undefined)).toBe(10)
  })
})

describe('Weekend League club', () => {
  it('keeps a name and the look of the caps, nothing else', () => {
    const c = cleanClub({ name: '  Dru   FC  ', primary: '#C8102E', edge: '#fff', art: 'cola', numbers: { atk1: 9 }, hack: 1 })
    expect(c).toEqual({ name: 'Dru FC', primary: '#C8102E', edge: '#fff', art: 'cola' })
  })
  it('needs a name and colours', () => {
    expect(cleanClub({ name: '', primary: '#000', edge: '#fff' })).toBeNull()
    expect(cleanClub({ name: 'X' })).toBeNull()
    expect(cleanClub(null)).toBeNull()
  })
})

describe('Weekend League sign-up (server)', () => {
  it('counts each player once, and knows who has signed up', async () => {
    const saves = memSaves()
    expect(await leagueInfo(saves, 'live', 'ada')).toEqual({ ok: true, registered: 0, me: false })
    expect((await leagueJoin(saves, 'live', 'ada', { name: 'Ada FC' })).registered).toBe(1)
    expect((await leagueJoin(saves, 'live', 'ada', { name: 'Ada United' })).registered).toBe(1)
    expect((await leagueJoin(saves, 'live', 'bayo', { name: 'Bayo' })).registered).toBe(2)
    expect(await leagueInfo(saves, 'live', 'ada')).toEqual({ ok: true, registered: 2, me: true })
    expect((await leagueInfo(saves, 'test', 'ada')).registered).toBe(0)
  })
})

describe('Weekend League countdown', () => {
  it('opens Friday 27 November at 4:30pm in Lagos', () => {
    expect(new Date(LEAGUE_OPENS).toISOString()).toBe('2026-11-27T15:30:00.000Z')
  })
  it('counts down and stops at zero', () => {
    const at = LEAGUE_OPENS - ((1 * 86400 + 10 * 3600 + 32 * 60 + 5) * 1000)
    expect(untilOpen(at)).toEqual({ days: 1, hours: 10, mins: 32, secs: 5, open: false })
    expect(opensIn(at)).toBe('1d 10h')
    expect(opensIn(LEAGUE_OPENS - 90 * 60000)).toBe('1h 30m')
    expect(opensIn(LEAGUE_OPENS - 20000)).toBe('1m')
    expect(untilOpen(LEAGUE_OPENS + 5000).open).toBe(true)
    expect(opensIn(LEAGUE_OPENS + 5000)).toBe('now')
  })
})

const lagos = (day, h, m = 0) => Date.parse(`2026-11-${String(day).padStart(2, '0')}T00:00:00Z`) - 3600000 + (h * 60 + m) * 60000

describe('Weekend League weekends', () => {
  it('runs Friday 4:30pm to Sunday midnight in Lagos', () => {
    expect(leagueKey(lagos(25, 12))).toBe('2026-11-27') // Wednesday: the coming one
    expect(leagueKey(lagos(28, 12))).toBe('2026-11-27')
    expect(leagueKey(lagos(29, 23, 59))).toBe('2026-11-27')
    expect(leagueKey(lagos(30, 0, 1))).toBe('2026-12-04') // Monday: next one
    expect(isLive(lagos(27, 16, 29))).toBe(false)
    expect(isLive(lagos(27, 16, 30))).toBe(true)
    expect(isLive(lagos(29, 23, 59))).toBe(true)
    expect(isLive(lagos(30, 0, 0))).toBe(false)
    expect(lastLeagueKey(lagos(30, 9))).toBe('2026-11-27')
    expect(nextOpen(lagos(30, 9))).toBe(leagueWindow('2026-12-04').start)
  })
  it('opens five fixtures a day', () => {
    expect(openFixtures('2026-11-27', lagos(27, 16))).toBe(0)
    expect(openFixtures('2026-11-27', lagos(27, 17))).toBe(5)
    expect(openFixtures('2026-11-27', lagos(28, 0, 1))).toBe(10)
    expect(openFixtures('2026-11-27', lagos(29, 10))).toBe(15)
    expect(acceptsResults('2026-11-27', lagos(30, 1))).toBe(true)
    expect(acceptsResults('2026-11-27', lagos(30, 3))).toBe(false)
  })
})

describe('Weekend League table', () => {
  it('cleans results and adds up a line', () => {
    expect(cleanResult({ gf: 2, ga: 1 })).toEqual({ gf: 2, ga: 1 })
    expect(cleanResult({ gf: 13, ga: 0 })).toBeNull()
    expect(cleanResult({ gf: 1.5, ga: 0 })).toBeNull()
    const line = lineFor([{ gf: 2, ga: 0 }, null, { gf: 1, ga: 1 }, { gf: 0, ga: 3, left: true }])
    expect(line).toEqual({ p: 3, w: 1, d: 1, l: 1, gf: 3, ga: 4, gd: -1, pts: 4 })
  })
  it('orders by points, goal difference, goals, then who got there first', () => {
    const rows = [
      { id: 'a', pts: 6, gd: 1, gf: 3, at: 5 },
      { id: 'b', pts: 6, gd: 2, gf: 2, at: 9 },
      { id: 'c', pts: 6, gd: 2, gf: 4, at: 9 },
      { id: 'd', pts: 6, gd: 2, gf: 4, at: 1 },
      { id: 'e', pts: 7, gd: -3, gf: 0, at: 1 },
    ]
    expect(rows.sort(tableOrder).map((r) => r.id).join('')).toBe('edcba')
  })
  it('has fifteen clubs, all hard, the same for everyone, new each weekend', () => {
    const a = leagueClubs('2026-11-27')
    expect(a).toHaveLength(15)
    expect(a).toEqual(leagueClubs('2026-11-27'))
    expect(a.every((c) => c.difficulty === 'hard' && c.name)).toBe(true)
    expect(new Set(a.map((c) => c.name)).size).toBe(15)
    expect(leagueClubs('2026-12-04').map((c) => c.name)).not.toEqual(a.map((c) => c.name))
  })
})

import { leagueStart, leagueFinish, leagueTable } from '../../server/league.js'
import { handleLeagueWeb } from '../../server/leagueWeb.js'

describe('Weekend League on the server', () => {
  const FRI = lagos(27, 18)
  const SAT = lagos(28, 12)
  it('needs a sign-up, opens five a day, and lets each fixture be played once', async () => {
    const saves = memSaves()
    await expect(leagueStart(saves, 'live', 'ada', { key: '2026-11-27', index: 0 }, FRI)).rejects.toThrow('not-signed-up')
    await leagueJoin(saves, 'live', 'ada', { name: 'Ada FC' })
    await expect(leagueStart(saves, 'live', 'ada', { key: '2026-11-27', index: 5 }, FRI)).rejects.toThrow('bad-request')
    const started = await leagueStart(saves, 'live', 'ada', { key: '2026-11-27', index: 0 }, FRI)
    expect(started.me).toMatchObject({ rank: 1, p: 1, l: 1, pts: 0, gd: -3 })
    const done = await leagueFinish(saves, 'live', 'ada', { key: '2026-11-27', index: 0, gf: 2, ga: 1 }, FRI + 60000)
    expect(done.me).toMatchObject({ p: 1, w: 1, pts: 3, gd: 1 })
    await expect(leagueFinish(saves, 'live', 'ada', { key: '2026-11-27', index: 0, gf: 9, ga: 0 }, FRI + 90000)).rejects.toThrow('already-played')
    await expect(leagueStart(saves, 'live', 'ada', { key: '2026-11-27', index: 0 }, FRI + 90000)).rejects.toThrow('already-played')
    await leagueStart(saves, 'live', 'ada', { key: '2026-11-27', index: 6 }, SAT)
  })
  it('leaving early keeps the 3–0 loss', async () => {
    const saves = memSaves()
    await leagueJoin(saves, 'live', 'bayo', { name: 'Bayo' })
    await leagueStart(saves, 'live', 'bayo', { key: '2026-11-27', index: 1 }, FRI)
    const t = await leagueTable(saves, 'live', 'bayo', { key: '2026-11-27' }, FRI + 600000)
    expect(t.results[1]).toMatchObject({ gf: 0, ga: 3, left: true })
    expect(t.me).toMatchObject({ p: 1, l: 1, pts: 0 })
  })
  it('ranks players on one table, with Lagos Life and the website kept apart', async () => {
    const saves = memSaves()
    for (const [id, gf] of [['a', 1], ['b', 3], ['c', 0]]) {
      await leagueJoin(saves, 'live', id, { name: id.toUpperCase() })
      await leagueStart(saves, 'live', id, { key: '2026-11-27', index: 0 }, FRI)
      await leagueFinish(saves, 'live', id, { key: '2026-11-27', index: 0, gf, ga: 0 }, FRI + 1000)
    }
    const t = await leagueTable(saves, 'live', 'a', { key: '2026-11-27' }, FRI + 5000)
    expect(t.top.map((r) => r.name)).toEqual(['B', 'A', 'C'])
    expect(t.me.rank).toBe(2)
    expect((await leagueTable(saves, 'web', 'a', { key: '2026-11-27' }, FRI)).players).toBe(0)
  })
  it('the website version needs a signed-in account', async () => {
    const saves = memSaves()
    const check = async (t) => (t === 'good-token-123456789012' ? 'acc1' : null)
    await expect(handleLeagueWeb({ action: 'leagueInfo', token: 'nope' }, check, saves)).rejects.toThrow('signed-out')
    await expect(handleLeagueWeb({ action: 'whatever', token: 'good-token-123456789012' }, check, saves)).rejects.toThrow('bad-request')
    const r = await handleLeagueWeb({ action: 'leagueJoin', token: 'good-token-123456789012', name: 'Web FC' }, check, saves)
    expect(r.registered).toBe(1)
  })
})

describe('Weekend League club names', () => {
  it('gives all fifteen clubs their own club name', async () => {
    const { CLUB_NAMES } = await import('../game/leagueClubs')
    const names = leagueClubs('2026-11-27').map((c) => c.name)
    expect(new Set(names).size).toBe(15)
    for (const n of names) expect(Object.values(CLUB_NAMES)).toContain(n)
  })
})

describe('Weekend League stats', () => {
  it('counts sign-ups per mode for the owner, and those in the last day', async () => {
    const { leagueSummary } = await import('../../server/league.js')
    const saves = memSaves()
    const now = Date.parse('2026-11-25T20:00:00Z')
    await leagueJoin(saves, 'live', 'p1', { name: 'A' }, now - 2 * 86400000)
    await leagueJoin(saves, 'live', 'p2', { name: 'B' }, now - 3600000)
    const s = await leagueSummary(saves, now)
    expect(s.live).toMatchObject({ signedUp: 2, lastDay: 1, onTable: 0, played: 0 })
    expect(s.web).toMatchObject({ signedUp: 0, lastDay: 0 })
  })
})

describe('Weekend League on the website', () => {
  it('works with a store that only takes live and test, and never mixes with Lagos Life', async () => {
    const { leagueSummary } = await import('../../server/league.js')
    const inner = memSaves()
    // Like the real database: anything but 'live' or 'test' is refused
    const strict = (action, mode, key, data) => {
      if (!['live', 'test'].includes(mode)) throw new Error('bad mode')
      return inner(action, mode, key, data)
    }
    const check = async (t) => (t === 'good-token-123456789012' ? 'acc1' : null)
    const r = await handleLeagueWeb({ action: 'leagueJoin', token: 'good-token-123456789012', name: 'Web FC' }, check, strict)
    expect(r.registered).toBe(1)
    await leagueJoin(strict, 'live', 'lagos-player', { name: 'Eko FC' })
    const info = await handleLeagueWeb({ action: 'leagueInfo', token: 'good-token-123456789012' }, check, strict)
    expect(info).toMatchObject({ registered: 1, me: true })
    const s = await leagueSummary(strict)
    expect(s.web.signedUp).toBe(1)
    expect(s.live.signedUp).toBe(1)
  })
})

describe('Weekend League from 4 December: levels and the prize minimum', () => {
  it('builds from medium on Friday to hard on Sunday, and keeps last weekend on hard', async () => {
    const { fixtureLevel } = await import('../game/leagueRules')
    expect(Array.from({ length: 15 }, (_, i) => fixtureLevel('2026-12-04', i))).toEqual([
      'medium', 'medium', 'medium', 'medium', 'medium',
      'medium', 'medium', 'hard', 'hard', 'hard',
      'hard', 'hard', 'hard', 'hard', 'hard',
    ])
    expect(new Set(Array.from({ length: 15 }, (_, i) => fixtureLevel('2026-11-27', i)))).toEqual(new Set(['hard']))
    expect(leagueClubs('2026-12-04').map((c) => c.difficulty).slice(0, 6)).toEqual(['medium', 'medium', 'medium', 'medium', 'medium', 'medium'])
    expect(leagueClubs('2026-11-27').every((c) => c.difficulty === 'hard')).toBe(true)
  })
  it('needs 5 matches for a place prize from 4 December, not before', async () => {
    const { placePrizeEarned } = await import('../game/leagueRules')
    expect(placePrizeEarned('2026-11-27', 1)).toBe(true)
    expect(placePrizeEarned('2026-12-04', 4)).toBe(false)
    expect(placePrizeEarned('2026-12-04', 5)).toBe(true)
  })
  it('gives no Kingmaker or cabinet trophy without enough matches', async () => {
    const { useRewardsStore } = await import('../state/rewardsStore')
    const { cabinetFrom } = await import('../ui/LeagueBits')
    useRewardsStore.setState({ kingmakerUntil: 0, leagues: [], news: [] })
    useRewardsStore.getState().leagueResult({ key: '2026-12-04', rank: 1, players: 9, pts: 3, caps: [], placed: false }, new Date('2026-12-07T09:00:00Z'))
    const s = useRewardsStore.getState()
    expect(s.kingmakerUntil).toBe(0)
    expect(s.news[0].text).toMatch(/at least 5 matches/)
    expect(cabinetFrom(s.leagues).items).toEqual([])
  })
})
