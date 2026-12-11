import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { CheckmarkBadge01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { displayTitle, type CatalogServer, type CatalogSkill } from '@shared/marketplace'
import { nativePluginLocaleText, type NativePluginRecord } from '@shared/native-plugins'
import type { WireWorkflowEntry } from '@shared/workflow'
import { Icon } from '@renderer/components/affect/app-shell'
import { Button } from '@renderer/components/affect/button'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { toast } from '@renderer/components/ui/toast'
import { errorMessage } from '@renderer/lib/host'
import { currentLocale } from '@renderer/lib/i18n'
import { useHostScope } from '@renderer/stores/host-scope'
import { busyKey } from '@renderer/stores/marketplace'
import { openMarketplace, type MarketplaceTab } from '@renderer/stores/view'
import { installServer, installSkill } from './actions'
import { entryDescription, type DiscoverEntry } from './discover-model'
import { useBusy, useConnectFlow, useInstalling, useKeptSkill, useMatchedServer } from './hooks'
import { McpInstallDialog } from './install-dialogs'
import { requestQuickAgents } from './quick-agents'
import { asksFirst, itemKey, keptItemKey, oauthFlow } from './model'
import { NativePluginIcon } from './native-plugin-icon'
import { nativePluginItemKey } from './native-plugin-hooks'
import { serverSubject, skillSubject, workflowSubject } from './tile-art'
import { ItemTile } from './tiles'
import { kettuPublisher, workflowName } from './workflow-model'

/** Blue verified badge shown beside a verified publisher's item name. */
export function VerifiedBadge() {
  const { t } = useTranslation('marketplace')
  const label = t('listing.verified')
  return (
    <span className="mx-ok" title={label} aria-label={label}>
      <Icon icon={CheckmarkBadge01Icon} size={14} />
    </span>
  )
}

/** Muted installed indicator rendered in place of Install once an item is installed. */
export function CardInstalled() {
  const { t } = useTranslation('marketplace')
  return (
    <span className="mx-done">
      <Icon icon={Tick02Icon} size={14} />
      {t('listing.installed')}
    </span>
  )
}

/** Shared 3-column card shell. */
export function MarketCardFrame({
  tile,
  name,
  verified,
  publisher,
  kindLabel,
  description,
  action,
  onOpen,
}: {
  tile: ReactNode
  name: string
  verified: boolean
  publisher: string | null
  /** Omitted inside a kind-filtered list per design. */
  kindLabel: string | null
  description: string | null
  action: ReactNode
  onOpen: () => void
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen()
    }
  }

  return (
    <article className="mx-card" tabIndex={0} role="link" onClick={onOpen} onKeyDown={onKeyDown}>
      <div className="mx-card__top">
        {tile}
        <div className="mx-id">
          <span className="mx-id__name">
            <span title={name}>{name}</span>
            {verified && <VerifiedBadge />}
          </span>
          <span className="mx-id__by">
            {publisher && <span title={publisher}>{publisher}</span>}
            {kindLabel && <span>{kindLabel}</span>}
          </span>
        </div>
        <div
          className="mx-card__act"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {action}
        </div>
      </div>
      {description && <p className="mx-card__desc">{description}</p>}
    </article>
  )
}

export function MarketCardSkeleton() {
  return (
    <div className="mx-card mx-card--skeleton" aria-hidden="true">
      <div className="mx-card__top">
        <Skeleton className="k-mkt-skeleton__tile" />
        <div className="mx-id mx-card--skeleton__lines">
          <Skeleton className="k-mkt-skeleton__name" />
          <Skeleton className="k-mkt-skeleton__line" />
        </div>
      </div>
      <div className="mx-card--skeleton__lines">
        <Skeleton className="k-mkt-skeleton__line" />
      </div>
    </div>
  )
}

/** Renders the unified card for any DiscoverEntry. */
export function DiscoverCard({
  entry,
  tab,
  hideKind = false,
}: {
  entry: DiscoverEntry
  tab: MarketplaceTab
  hideKind?: boolean
}) {
  switch (entry.kind) {
    case 'mcp':
      return <McpDiscoverCard server={entry.server} tab={tab} hideKind={hideKind} />
    case 'skill':
      return <SkillDiscoverCard skill={entry.skill} tab={tab} hideKind={hideKind} />
    case 'workflow':
      return <WorkflowDiscoverCard entry={entry.workflow} tab={tab} hideKind={hideKind} />
    case 'native':
      return <NativePluginDiscoverCard plugin={entry.plugin} tab={tab} hideKind={hideKind} />
  }
}

export function McpDiscoverCard({
  server,
  tab,
  hideKind = false,
}: {
  server: CatalogServer
  tab: MarketplaceTab
  hideKind?: boolean
}) {
  const { t } = useTranslation('marketplace')
  const scope = useHostScope()
  const matched = useMatchedServer(server.id, server.spec)
  const busy = useInstalling(server.id)
  const flow = useConnectFlow(server.id)
  const [dialogOpen, setDialogOpen] = useState(false)

  const installed = Boolean(matched && !flow?.fresh)
  const needsDialog = Boolean(oauthFlow(server.spec) || asksFirst(server.spec))

  const open = () => {
    if (matched && matched.id !== server.id) {
      openMarketplace({ item: keptItemKey('mcp', matched.id), tab })
    } else {
      openMarketplace({ item: itemKey({ kind: 'mcp', id: server.id }), tab })
    }
  }

  const handleInstall = () => {
    if (needsDialog) {
      setDialogOpen(true)
      return
    }
    void installServer(
      scope,
      server,
      'all',
      {},
      {
        changeAgents: () =>
          requestQuickAgents({ kind: 'mcp', id: server.id, hostId: scope.hostId }),
      },
    )
  }

  return (
    <>
      <MarketCardFrame
        tile={<ItemTile subject={serverSubject(server)} />}
        name={server.title}
        verified={server.official}
        publisher={server.publisher || null}
        kindLabel={hideKind ? null : t('kind.mcp')}
        description={server.description || null}
        onOpen={open}
        action={
          installed ? (
            <CardInstalled />
          ) : (
            <Button
              size="sm"
              variant="secondary"
              loading={busy || Boolean(flow && flow.phase !== 'failed')}
              aria-label={t('row.action', { action: t('row.install'), name: server.title })}
              onClick={handleInstall}
            >
              {t('row.install')}
            </Button>
          )
        }
      />
      {needsDialog && (
        <McpInstallDialog server={server} open={dialogOpen} onOpenChange={setDialogOpen} />
      )}
    </>
  )
}

export function SkillDiscoverCard({
  skill,
  tab,
  hideKind = false,
}: {
  skill: CatalogSkill
  tab: MarketplaceTab
  hideKind?: boolean
}) {
  const { t } = useTranslation('marketplace')
  const scope = useHostScope()
  const kept = useKeptSkill(skill.id)
  const busy = useBusy(busyKey('skill', skill.id))
  const sameName = scope.useSettingsStore((s) =>
    s.settings.marketplace.skills.some((x) => x.name === skill.name && x.id !== skill.id),
  )

  const title = displayTitle(skill.name)
  const verified = skill.official || skill.trust === 'official' || skill.trust === 'verified'
  const open = () => openMarketplace({ item: itemKey({ kind: 'skill', id: skill.id }), tab })

  const handleInstall = () => {
    if (sameName) {
      open()
      return
    }
    void installSkill(scope, { kind: 'catalog', id: skill.id }, 'all', skill.id, {
      changeAgents: (installedId) =>
        requestQuickAgents({ kind: 'skill', id: installedId, hostId: scope.hostId }),
    })
  }

  return (
    <MarketCardFrame
      tile={<ItemTile subject={skillSubject(skill.name)} />}
      name={title}
      verified={verified}
      publisher={skill.publisher}
      kindLabel={hideKind ? null : t('kind.skill')}
      description={skill.description || null}
      onOpen={open}
      action={
        kept ? (
          <CardInstalled />
        ) : (
          <Button
            size="sm"
            variant="secondary"
            loading={busy}
            aria-label={t('row.action', { action: t('row.install'), name: title })}
            onClick={handleInstall}
          >
            {t('row.install')}
          </Button>
        )
      }
    />
  )
}

function WorkflowDiscoverCard({
  entry,
  tab,
  hideKind = false,
}: {
  entry: WireWorkflowEntry
  tab: MarketplaceTab
  hideKind?: boolean
}) {
  const { t, i18n } = useTranslation('marketplace')
  const name = workflowName(entry, i18n.language)
  const kettu = kettuPublisher(entry)
  const publisher = kettu ? 'Kettu' : t('workflow.by.you')
  const open = () => openMarketplace({ item: itemKey({ kind: 'workflow', id: entry.id }), tab })

  return (
    <MarketCardFrame
      tile={<ItemTile subject={workflowSubject(entry)} />}
      name={name}
      verified={kettu !== null}
      publisher={publisher}
      kindLabel={hideKind ? null : t('kind.workflow')}
      description={entryDescription({
        kind: 'workflow',
        key: entry.id,
        title: name,
        subject: workflowSubject(entry),
        workflow: entry,
      })}
      onOpen={open}
      action={<CardInstalled />}
    />
  )
}

function NativePluginDiscoverCard({
  plugin,
  tab,
  hideKind = false,
}: {
  plugin: NativePluginRecord
  tab: MarketplaceTab
  hideKind?: boolean
}) {
  const { t } = useTranslation('marketplace')
  const locale = currentLocale()
  const [busy, setBusy] = useState(false)
  const text = nativePluginLocaleText(plugin.manifest, locale)
  const open = () => openMarketplace({ item: nativePluginItemKey(plugin.id), tab, hostId: null })
  const installed = plugin.installState === 'installed'
  const installing =
    busy || plugin.installState === 'downloading' || plugin.installState === 'verifying'

  const install = async () => {
    setBusy(true)
    try {
      await window.kettu.nativePlugins.install(plugin.id)
      toast(t('nativePlugins.toast.installed', { name: text.title }), undefined, {
        tone: 'success',
      })
    } catch (err) {
      toast(t('nativePlugins.toast.failed', { error: errorMessage(err) }), undefined, {
        tone: 'warning',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <MarketCardFrame
      tile={<NativePluginIcon id={plugin.id} size="row" />}
      name={text.title}
      verified={plugin.manifest.official}
      publisher={plugin.manifest.official ? 'Kettu' : plugin.manifest.publisher}
      kindLabel={hideKind ? null : t('kind.plugin')}
      description={text.summary ?? text.description ?? null}
      onOpen={open}
      action={
        installed ? (
          <CardInstalled />
        ) : (
          <Button
            size="sm"
            variant="secondary"
            loading={installing}
            aria-label={t('row.action', { action: t('row.install'), name: text.title })}
            onClick={() => void install()}
          >
            {t('row.install')}
          </Button>
        )
      }
    />
  )
}
