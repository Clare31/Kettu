import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { isMac } from '@renderer/lib/platform'
import type { HostAgentList } from '@renderer/lib/plan-readings'
import { agentsOn, listedAgents, useAgentsStore } from './agents'
import { LOCAL_SCOPE, type HostScope } from './host-scope'
import type { OtherHost } from './hosts'
export { resolveActiveHostId } from '@renderer/lib/active-host'
export type WindowHost = { kind: 'one'; hostId: string | null } | { kind: 'all' }
const LOCAL_HOST: WindowHost = { kind: 'one', hostId: null }
const LOCAL_HOSTS: (string | null)[] = [null]
export const windowHost = (): WindowHost => LOCAL_HOST
export const useWindowHost = windowHost
export const windowHostIds: (
  _hosts: readonly OtherHost[],
  _filter: string | null,
) => (string | null)[] = () => LOCAL_HOSTS
export const windowHosts = (): (string | null)[] => LOCAL_HOSTS
export const useWindowHosts = windowHosts
const showsLocalHost = (hostId: string | null): boolean => hostId === null
export const useShowsHost = (): ((hostId: string | null) => boolean) => showsLocalHost
export const useWindowScope = (): HostScope => LOCAL_SCOPE
export const marketplaceScope: (_hostId: string | null | undefined) => HostScope = () => LOCAL_SCOPE
export const useMarketplaceScope = marketplaceScope
export const shownHostAgents = (): HostAgentList[] => [
  { hostId: null, agents: listedAgents(agentsOn(useAgentsStore.getState(), null)) },
]
export function useShownHostAgents(): HostAgentList[] {
  const agents = useAgentsStore(useShallow((s) => listedAgents(agentsOn(s, null))))
  return useMemo(() => [{ hostId: null, agents }], [agents])
}
export const useNamesHosts = (): boolean => false
export function useHostName(): (hostId: string | null) => string {
  const { t } = useTranslation('shell')
  const name = t(isMac ? 'windowHost.thisMac' : 'windowHost.thisComputer')
  return useCallback(() => name, [name])
}
export const useHostAway: (_hostId: string | null) => OtherHost | null = () => null
export const useWindowHostAway = (): OtherHost | null => null
export const activeHostId = (): string | null | undefined => null
export const useActiveHostId = activeHostId
