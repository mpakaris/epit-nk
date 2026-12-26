import { describe, it, expect } from 'vitest'
import { planLabel } from '@/lib/planLabel'

const later = new Date(Date.now() + 86_400_000).toISOString()
const earlier = new Date(Date.now() - 86_400_000).toISOString()

describe('planLabel', () => {
  it('names a running trial', () => {
    expect(planLabel({ subscription_tier: 'trial', trial_ends_at: later })).toBe('trial')
  })
  it('does not call an expired trial Premium', () => {
    expect(planLabel({ subscription_tier: 'trial', trial_ends_at: earlier })).toBe('free')
  })
  it('names paid plans, even with trial time left', () => {
    expect(planLabel({ subscription_tier: 'premium', trial_ends_at: later })).toBe('premium')
    expect(planLabel({ subscription_tier: 'basic' })).toBe('basic')
    expect(planLabel(null)).toBe('free')
  })
})
