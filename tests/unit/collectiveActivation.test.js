import { describe, it, expect } from 'vitest'
import { isCollectiveActive } from '@/lib/collectiveActivation'

const response = (status) => ({ profile: {}, collectives: [{ collective_id: 'mine', status }] })

describe('isCollectiveActive', () => {
  it('reads the collectives next to the profile', () => {
    expect(isCollectiveActive(response('active'), 'mine')).toBe(true)
  })
  it('refuses unpaid, foreign and missing collectives', () => {
    expect(isCollectiveActive(response('pending_payment'), 'mine')).toBe(false)
    expect(isCollectiveActive(response('active'), 'someone-else')).toBe(false)
    expect(isCollectiveActive(null, 'mine')).toBe(false)
  })
})
