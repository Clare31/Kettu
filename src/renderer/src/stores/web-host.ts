import { create } from 'zustand'
import type { Platform } from '@shared/platform'

interface WebHostStore {
  host: {
    id: string
    name: string
    platform: Platform | null
    version: string | null
    device: { id: string | null }
  } | null
  info: null
}
export const useWebHostStore = create<WebHostStore>()(() => ({ host: null, info: null }))
