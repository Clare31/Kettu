import { create } from 'zustand'
import type { Platform } from '@shared/platform'
export interface OtherHost {
  id: string
  name: string
  platform: Platform
  version?: string
  connection: { state: 'online' | 'connecting' | 'offline' | 'stopped'; terminal?: boolean }
  lastOnlineAt: number | null
}
interface HostsStore {
  status: {
    self: { name: string; systemName: string; platform: Platform; version: string }
    hosts: OtherHost[]
  } | null
  kept: OtherHost[]
}
const EMPTY_HOSTS: OtherHost[] = []
export const useHostsStore = create<HostsStore>()(() => ({ status: null, kept: EMPTY_HOSTS }))
export const otherHosts: (_state: HostsStore) => OtherHost[] = () => EMPTY_HOSTS
export const useOtherHosts = (): OtherHost[] => EMPTY_HOSTS
export const useOtherHost: (_hostId: string | null) => OtherHost | null = () => null
export const isAway: (_connection: OtherHost['connection'] | null) => boolean = () => false
export const isHostOnline: (_connection: OtherHost['connection']) => boolean = () => true
export const awayHosts = (): string[] => []
export const sidebarHosts = (): (string | null)[] | null => null
export const shownHosts: (
  _hosts: readonly OtherHost[],
  _filter: string | null,
  _order?: readonly string[],
) => (string | null)[] = () => [null]
export const allowsTerminal: (_hostId: string | null) => boolean = () => true
export const useTerminalAllowed: (_projectPath: string) => boolean = () => true
export const useLocalHostLabel = (fallback: string): string => fallback
