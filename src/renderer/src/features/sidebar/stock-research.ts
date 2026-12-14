import { createContext } from 'react'
import { create } from 'zustand'
import { readJson, writeJson } from '@renderer/lib/storage'
const primaryKey = 'kettu.stock.primarySessions'
const modeKey = 'kettu.stock.historyMode'
const saved = readJson<Record<string, string>>(primaryKey, {})
export const useResearch = create<{ primary: Record<string, string>; review: boolean }>(() => ({
  primary: saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {},
  review: readJson<boolean>(modeKey, false) === true,
}))
export function togglePrimary(path: string, id: string) {
  const primary = { ...useResearch.getState().primary }
  if (primary[path] === id) delete primary[path]
  else primary[path] = id
  writeJson(primaryKey, primary)
  useResearch.setState({ primary })
}
export const StockLayout = createContext<'folder' | 'review' | null>(null)

export function setReview(review: boolean) {
  writeJson(modeKey, review)
  useResearch.setState({ review })
}
