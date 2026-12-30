import type { CheckSheet } from '../types'

export function getRequiredSongNungLocation(needsWash: CheckSheet['needsEngineWash'], washLocation: CheckSheet['engineWashLocation']): CheckSheet['songNungLocation'] {
  if (needsWash === 'no') return 'big_lot'
  if (needsWash === 'yes' && washLocation === 'couple') return 'big_lot'
  if (needsWash === 'yes' && washLocation === 'upstairs') return 'near_dirt_lot'
  return undefined
}

export function getEngineWashAnswer(needsWash: CheckSheet['needsEngineWash'], status: CheckSheet['engineWashStatus']): 'yes' | 'no' | 'washed' | undefined {
  if (needsWash === 'no') return 'no'
  if (needsWash === 'yes') return status === 'washed' ? 'washed' : 'yes'
  return undefined
}

