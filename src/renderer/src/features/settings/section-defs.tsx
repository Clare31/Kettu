import { useEffect, useState } from 'react'
import {
  AiBrain01Icon,
  Archive01Icon,
  BubbleChatIcon,
  ComputerTerminal01Icon,
  Globe02Icon,
  InformationCircleIcon,
  Notification01Icon,
  PackageIcon,
  PaintBoardIcon,
  PieChartIcon,
  Settings02Icon,
  StackStarIcon,
} from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import type { AgentStatus } from '@shared/agent-host'
import type { ArtifactConsentRow } from '@shared/artifact-capabilities'
import { originLabel } from '@shared/browser'
import { USER_FONT_ROLES } from '@shared/settings'
import type { AgentId, HarnessId } from '@shared/thread'
import { useFormattedShortcut } from '@renderer/lib/shortcuts'
import { programHere } from '@renderer/features/agents/harness-problem'
import { basename } from '@renderer/lib/format'
import { errorMessage } from '@renderer/lib/host'
import { useHostContext, useHostHas } from '@renderer/lib/host-features'
import { useHostPlatform } from '@renderer/lib/host-platform'
import { formatShortcut, isMac, isWeb, isWindows, platform } from '@renderer/lib/platform'
import { useAppInfo } from '@renderer/lib/use-app-info'
import { agentName, awaitsPackage, harnessStatuses, usableAgents } from '@renderer/stores/agents'
import {
  BrowserDefaultEngine,
  BrowserExternalConnectionRow,
  BrowserIdleDetach,
  BrowserIsolateTabs,
} from './browser-engine-rows'
import { BrowserProxyRow } from './browser-proxy-row'
import { findProjectForPath, useProjectsStore } from '@renderer/stores/projects'
import { useSettingsStore } from '@renderer/stores/settings'
import { useHostScope } from '@renderer/stores/host-scope'
import { useUpdatesStore } from '@renderer/stores/updates'
import { openAgentSettings, openHarnessSettings, useViewStore } from '@renderer/stores/view'
import { canCustomizeToolbarPin, toolbarRow } from '@renderer/features/shell/toolbar-model'
import { pageRow } from '@renderer/features/sidebar/sidebar-pages'
import {
  AboutHero,
  AutomaticUpdates,
  ContactEmailText,
  CopyContactEmail,
  DownloadSource,
  FollowOnX,
  JoinWeChat,
  NewIssue,
  NoUpdates,
  UpdateRow,
} from './about-section'
import { AppIconTiles } from './app-icon-section'
import { TrayIconSection } from './tray-icon-section'
import { useIdleSessionRows } from './idle-sessions'
import { IslandManageRow } from './island-row'
import { NotificationSoundRow } from './notification-sound-row'
import { usePluginChannelRows } from './plugin-channels'
import { useIslandDescription } from './island-state'
import { useStartedSessionRows } from './started-sessions'
import { useUserCommandsRolesRows } from './user-commands-roles'
import { useWorkflowRows } from './workflow-settings'
import { useBotSettingsRows } from './bot-settings'
import {
  AgentListItem,
  AgentPage,
  AgentsFooter,
  AgentsGroupActions,
  NoAgents,
} from './agents-section'
import {
  HarnessesFooter,
  HarnessGroupActions,
  HarnessListItem,
  HarnessPage,
} from './harness-section'
import { ArchivedSection } from './archived-section'
import { FontFamily, FontsCard } from './font-family'
import { ConsentRow, ConsentsState } from './artifacts-section'
import { GroupNote } from './rows'
import { BROUGHT_SHOWN, useBroughtSites } from './brought-sites'
import { BringSignInsRow, BroughtMoreRow, BroughtSiteRow } from './sign-ins-rows'
import { useLoginItemStatus } from './use-login-item'
import { environmentText } from './environment-text'
import { sendKeyDescription } from './send-key-text'
import type { GroupDef, RowDef, SectionDef } from './model'
import {
  AllowedSiteRow,
  AllowedSitesState,
  AlwaysOnTop,
  AutoCollapseAfterTurn,
  AutoExpandDepthChoice,
  AutoExpandToolsChoice,
  BoardPlacement,
  ClearBrowsingData,
  CloseSidePanelWithLastTab,
  CodeBlockExpand,
  CodeBlockWrap,
  CodeSize,
  ColorMode,
  ConfirmLinks,
  ConversationWidth,
  DefaultAgent,
  EffortControl,
  FontSize,
  GeneralSwitch,
  GuidedQuestions,
  LightModelChoice,
  SessionTitleConstraintsField,
  ThinkingTranslationModelChoice,
  Language,
  NewSessionBoard,
  NewSessionListChoice,
  NotificationPreview,
  NotificationSwitch,
  OpenAtLogin,
  OpenLinksIn,
  OutlineSummaries,
  PromptCacheDropNotice,
  ReduceMotion,
  RememberedSitesList,
  RunningSend,
  SendKey,
  ShellPicker,
  SidebarHover,
  TerminalCtrlCopyPaste,
  WebLinkPreviews,
  TextSize,
  ThoughtExpandChoice,
  Zoom,
} from './sections'
import { useAllowedSites } from './allowed-sites'
import { SidebarCard } from './sidebar-pages'
import { ToolbarCard } from './toolbar-settings'
import { ThemeTiles } from './theme-section'
import {
  ClearRecord,
  FromComputer,
  LogRow,
  SidebarEnd,
  SyncLogs,
  TokenUnitChoice,
} from './usage-section'

// The sections of the Settings page as data, so search and the match counts read the same rows
// the page draws.

function group(id: string, label: string, extra?: Omit<GroupDef, 'id' | 'label'>): GroupDef {
  return { id, label, ...extra }
}

export function useGeneralSection(): SectionDef {
  const { t } = useTranslation('settings')
  const input = group('input', t('general.groups.input'))
  const sendKey = useSettingsStore((s) => s.settings.general.sendKey)
  const sessions = group('sessions', t('general.groups.sessions'))
  const thread = group('thread', t('general.groups.thread'))
  const autoExpandTools = useSettingsStore((s) => s.settings.thread.autoExpandTools)
  const startup = group('startup', t('general.groups.startup'))
  const tray = group(
    'tray',
    t(
      isMac
        ? 'general.groups.menuBar'
        : isWindows
          ? 'general.groups.notificationArea'
          : 'general.groups.systemTray',
    ),
  )
  const trayIconLabel = t(
    isMac
      ? 'general.trayIcon.nameMac'
      : isWindows
        ? 'general.trayIcon.nameWindows'
        : 'general.trayIcon.nameLinux',
  )
  const loginItem = useLoginItemStatus()
  const openAtLoginDescription = loginItem
    ? !loginItem.available
      ? t('general.openAtLogin.unavailable')
      : loginItem.requiresApproval
        ? t('general.openAtLogin.approval')
        : t('general.openAtLogin.description')
    : t('general.openAtLogin.description')
  return {
    id: 'general',
    title: t('sections.general'),
    description: t('pages.general'),
    icon: Settings02Icon,
    rows: [
      {
        id: 'language',
        setting: 'general.language',
        group: input,
        render: () => <Language />,
      },
      {
        id: 'send-key',
        setting: 'general.send-key',
        description: sendKeyDescription(t, sendKey),
        group: input,
        render: () => <SendKey />,
      },
      {
        id: 'running-send',
        setting: 'general.running-send',
        group: input,
        render: () => <RunningSend />,
      },
      {
        id: 'new-session-list',
        setting: 'general.new-session-list',
        group: sessions,
        render: () => <NewSessionListChoice />,
      },
      {
        id: 'restore',
        setting: 'general.restore',
        group: sessions,
        render: () => (
          <GeneralSwitch field="restoreLastSession" label={t('general.restore.name')} />
        ),
      },
      {
        id: 'confirm-quit',
        setting: 'general.confirm-quit',
        group: sessions,
        render: () => (
          <GeneralSwitch field="confirmQuitWhileRunning" label={t('general.confirmQuit.name')} />
        ),
      },
      {
        id: 'background',
        setting: 'general.background',
        group: sessions,
        render: () => <GeneralSwitch field="background" label={t('general.background.name')} />,
      },
      {
        id: 'outline-summaries',
        setting: 'general.outline-summaries',
        group: thread,
        render: () => <OutlineSummaries label={t('general.outlineSummaries.name')} />,
      },
      {
        id: 'prompt-cache-drop-notice',
        setting: 'general.prompt-cache-drop-notice',
        group: thread,
        render: () => <PromptCacheDropNotice label={t('general.promptCacheDropNotice.name')} />,
      },
      {
        id: 'thought-expand',
        setting: 'general.thought-expand',
        group: thread,
        render: () => <ThoughtExpandChoice label={t('general.thoughtExpand.name')} />,
      },
      {
        id: 'auto-expand-tools',
        setting: 'general.auto-expand-tools',
        group: thread,
        render: () => <AutoExpandToolsChoice label={t('general.autoExpandTools.name')} />,
      },
      {
        id: 'auto-expand-depth',
        setting: 'general.auto-expand-depth',
        description:
          autoExpandTools === 'none' ? t('general.autoExpandDepth.descriptionDisabled') : undefined,
        group: thread,
        render: () => <AutoExpandDepthChoice label={t('general.autoExpandDepth.name')} />,
      },
      {
        id: 'auto-collapse-after-turn',
        setting: 'general.auto-collapse-after-turn',
        group: thread,
        render: () => <AutoCollapseAfterTurn label={t('general.autoCollapseAfterTurn.name')} />,
      },
      {
        id: 'web-link-previews',
        setting: 'general.web-link-previews',
        group: thread,
        render: () => <WebLinkPreviews label={t('general.webLinkPreviews.name')} />,
      },
      {
        id: 'open-at-login',
        setting: 'general.open-at-login',
        description: openAtLoginDescription,
        group: startup,
        render: () => (
          <OpenAtLogin label={t('general.openAtLogin.name')} disabled={!loginItem?.available} />
        ),
      },
      {
        id: 'tray-icon',
        setting: 'general.tray-icon',
        group: tray,
        render: () => <GeneralSwitch field="trayIcon" label={trayIconLabel} />,
      },
    ],
  }
}

export function useConversationSection(): SectionDef {
  const { t } = useTranslation('settings')
  const board = group('board', t('conversation.groups.board'))
  return {
    id: 'conversation',
    title: t('sections.conversation'),
    description: t('pages.conversation'),
    icon: BubbleChatIcon,
    rows: [
      {
        id: 'board-placement',
        setting: 'conversation.board-placement',
        group: board,
        render: () => <BoardPlacement />,
      },
      {
        id: 'new-session-board',
        setting: 'conversation.new-session-board',
        group: board,
        render: () => <NewSessionBoard />,
      },
      {
        id: 'guided-questions',
        setting: 'conversation.guided-questions',
        group: group('question', t('conversation.groups.question')),
        render: () => <GuidedQuestions label={t('conversation.guidedQuestions.name')} />,
      },
    ],
  }
}

export function useAppearanceSection(): SectionDef {
  const { t } = useTranslation('settings')
  const scale = group('scale', t('appearance.groups.scale'))
  const fonts = group('fonts', t('appearance.groups.fonts'), {
    card: () => <FontsCard />,
  })
  const conversation = group('conversation', t('appearance.groups.conversation'))
  const windowGroup = group('window', t('appearance.groups.window'))
  const toolbar = group('toolbar', t('appearance.groups.toolbar'), {
    description: t(
      isMac && !isWeb ? 'appearance.toolbar.description' : 'appearance.toolbar.descriptionBand',
    ),
    card: (rows) => <ToolbarCard rows={rows} />,
  })
  const sidebar = group('sidebar', t('appearance.groups.sidebar'), {
    card: (rows) => <SidebarCard rows={rows} />,
  })
  const sidebarOrder = useHostScope().useSettingsStore((s) => s.settings.appearance.sidebarOrder)
  const toolbarLeft = useHostScope().useSettingsStore((s) => s.settings.appearance.toolbarLeft)
  const toolbarRight = useHostScope().useSettingsStore((s) => s.settings.appearance.toolbarRight)
  const appIconDescription = t(
    isMac
      ? 'appearance.appIcon.description'
      : isWindows
        ? 'appearance.appIcon.descriptionWindows'
        : 'appearance.appIcon.descriptionLinux',
  )
  const trayIconGroupLabel = t(
    isMac
      ? 'appearance.groups.trayIconMac'
      : isWindows
        ? 'appearance.groups.trayIconWindows'
        : 'appearance.groups.trayIconLinux',
  )
  const trayIconDescription = t(
    isMac
      ? 'appearance.trayIcon.descriptionMac'
      : isWindows
        ? 'appearance.trayIcon.descriptionWindows'
        : 'appearance.trayIcon.descriptionLinux',
  )
  const zoomKeys = [formatShortcut('Mod+='), formatShortcut('Mod+-')] as const
  const zoomDescription = t('appearance.zoom.description', {
    zoomIn: zoomKeys[0],
    zoomOut: zoomKeys[1],
  })
  const alwaysOnTopShortcut = useFormattedShortcut('toggleAlwaysOnTop')
  const alwaysOnTopDescription = t('appearance.alwaysOnTop.description', {
    shortcut: alwaysOnTopShortcut,
  })
  return {
    id: 'appearance',
    title: t('sections.appearance'),
    description: t('pages.appearance'),
    icon: PaintBoardIcon,
    rows: [
      {
        id: 'theme',
        setting: 'appearance.theme',
        group: group('theme', t('appearance.groups.theme'), {
          actions: <ColorMode />,
          plain: true,
        }),
        layout: 'custom',
        render: () => <ThemeTiles />,
      },
      {
        id: 'color-mode',
        setting: 'appearance.color-mode',
        searchOnly: true,
        render: () => null,
      },
      {
        id: 'app-icon',
        setting: 'appearance.app-icon',
        group: group('app-icon', t('appearance.groups.appIcon'), {
          description: appIconDescription,
          plain: true,
        }),
        layout: 'custom',
        render: () => <AppIconTiles />,
      },
      {
        id: 'tray-icon-style',
        setting: 'appearance.tray-icon-style',
        group: group('tray-icon', trayIconGroupLabel, {
          description: trayIconDescription,
          plain: true,
        }),
        layout: 'custom',
        render: () => <TrayIconSection />,
      },
      {
        id: 'tray-icon-color',
        setting: 'appearance.tray-icon-color',
        searchOnly: true,
        render: () => null,
      },
      {
        id: 'zoom',
        setting: 'appearance.zoom',
        description: zoomDescription,
        group: scale,
        render: () => <Zoom />,
      },
      {
        id: 'text-size',
        setting: 'appearance.text-size',
        group: scale,
        layout: 'bare',
        render: (text) => <TextSize label={text} />,
      },
      {
        id: 'code-size',
        setting: 'appearance.code-size',
        group: scale,
        layout: 'bare',
        render: (text) => <CodeSize label={text} />,
      },
      ...USER_FONT_ROLES.flatMap<RowDef>((role) => [
        {
          id: `font-${role}`,
          setting: `appearance.font-${role}` as const,
          group: fonts,
          render: () => null,
        },
        {
          id: `font-${role}-cjk`,
          setting: `appearance.font-${role}-cjk` as const,
          group: fonts,
          render: () => null,
        },
      ]),
      {
        id: 'conversation-width',
        setting: 'appearance.conversation-width',
        group: conversation,
        render: () => <ConversationWidth />,
      },
      {
        id: 'code-block-wrap',
        setting: 'appearance.code-block-wrap',
        group: conversation,
        render: () => <CodeBlockWrap label={t('appearance.codeBlockWrap.name')} />,
      },
      {
        id: 'code-block-expand',
        setting: 'appearance.code-block-expand',
        group: conversation,
        render: () => <CodeBlockExpand label={t('appearance.codeBlockExpand.name')} />,
      },
      {
        id: 'always-on-top',
        setting: 'appearance.always-on-top',
        description: alwaysOnTopDescription,
        group: windowGroup,
        render: () => <AlwaysOnTop label={t('appearance.alwaysOnTop.name')} />,
      },
      // Drawn by the Toolbar card, which splits them into Left and Right sections.
      {
        id: toolbarRow('toggle'),
        setting: 'appearance.toolbar-toggle',
        group: toolbar,
        render: () => null,
      },
      {
        id: toolbarRow('history'),
        setting: 'appearance.toolbar-history',
        group: toolbar,
        render: () => null,
      },
      ...[...toolbarLeft, ...toolbarRight]
        .filter((item) => canCustomizeToolbarPin || item !== 'pin')
        .map((item) => ({
          id: toolbarRow(item),
          setting: `appearance.toolbar-${item}` as const,
          group: toolbar,
          render: () => null,
        })),
      {
        id: 'sidebar-hover',
        setting: 'appearance.sidebar-hover',
        group: sidebar,
        render: () => <SidebarHover label={t('appearance.sidebarHover.name')} />,
      },
      {
        id: 'close-side-panel-with-last-tab',
        setting: 'appearance.close-side-panel-with-last-tab',
        group: sidebar,
        render: () => (
          <CloseSidePanelWithLastTab label={t('appearance.closeSidePanelWithLastTab.name')} />
        ),
      },
      // Drawn by the group's card, which puts them in the sidebar's order.
      ...sidebarOrder.map((page) => ({
        id: pageRow(page),
        setting: `appearance.sidebar-${page}` as const,
        group: sidebar,
        render: () => null,
      })),
      {
        id: 'effort-control',
        setting: 'appearance.effort-control',
        group: group('model-menu', t('appearance.groups.modelMenu')),
        render: () => <EffortControl />,
      },
      {
        id: 'reduce-motion',
        setting: 'appearance.reduce-motion',
        group: group('motion', t('appearance.groups.motion')),
        render: () => <ReduceMotion />,
      },
    ],
  }
}

export function useNotificationsSection(): SectionDef {
  const { t } = useTranslation('settings')
  const onHost = useHostContext()
  const when = group('when', t('notifications.groups.when'))
  const how = group('how', t('notifications.groups.how'))
  const islandDescription = useIslandDescription()
  const channelRows = usePluginChannelRows()
  const rows: RowDef[] = [
    {
      id: 'preview',
      setting: 'notifications.preview',
      // The preview stands on the page with its test button, as a notification would.
      group: group('preview', t('notifications.groups.preview'), {
        unlabeled: true,
        plain: true,
        note: (
          <>
            <GroupNote>{t(isWeb ? 'notifications.footerWeb' : 'notifications.footer')}</GroupNote>
          </>
        ),
      }),
      layout: 'custom',
      render: () => <NotificationPreview />,
    },
    {
      id: 'permission',
      setting: 'notifications.permission',
      group: when,
      render: () => (
        <NotificationSwitch field="permission" label={t('notifications.permission.name')} />
      ),
    },
    {
      id: 'turn-ended',
      setting: 'notifications.turn-ended',
      group: when,
      render: () => (
        <NotificationSwitch field="turnEnded" label={t('notifications.turnEnded.name')} />
      ),
    },
    {
      id: 'routines',
      setting: 'notifications.routines',
      group: when,
      render: () => (
        <NotificationSwitch field="routines" label={t('notifications.routines.name')} />
      ),
    },
    {
      id: 'error',
      setting: 'notifications.error',
      group: when,
      render: () => <NotificationSwitch field="error" label={t('notifications.error.name')} />,
    },
    // Kettu's own update and the agents' plan limits are the desktop app's to say.
    ...(isWeb
      ? []
      : [
          {
            id: 'updates',
            setting: 'notifications.updates' as const,
            group: when,
            render: () => (
              <NotificationSwitch field="updates" label={t('notifications.updates.name')} />
            ),
          },
          {
            id: 'plan-limits',
            setting: 'notifications.plan-limits' as const,
            group: when,
            render: () => (
              <NotificationSwitch field="planLimits" label={t('notifications.planLimits.name')} />
            ),
          },
        ]),
    {
      id: 'sound',
      setting: 'notifications.sound',
      group: how,
      layout: 'block',
      render: (text) => <NotificationSoundRow text={text} />,
    },
  ]
  // 灵动岛仅在 macOS 桌面端显示，统一收口为指向 Marketplace 单一家园的克制状态行。
  if (isMac && !isWeb) {
    rows.push({
      id: 'island',
      setting: 'notifications.island',
      group: how,
      description: islandDescription,
      layout: 'custom',
      render: () => <IslandManageRow />,
    })
  }
  // Linux desktops differ in how they show a count, so the row is left out there.
  if (platform !== 'linux') {
    const name = isMac ? t('notifications.badge.nameDock') : t('notifications.badge.nameTaskbar')
    rows.push({
      id: 'badge',
      setting: 'notifications.badge',
      group: how,
      render: () => <NotificationSwitch field="badge" label={name} />,
    })
  }
  rows.push(...channelRows)
  return {
    id: 'notifications',
    title: t('sections.notifications'),
    description: t('pages.notifications', onHost),
    icon: Notification01Icon,
    rows,
  }
}

export function useUsageSection(): SectionDef {
  const { t } = useTranslation('usage')
  const onHost = useHostContext()
  const { hostId, useSettingsStore, useUsageStore } = useHostScope()
  const fromComputer = useSettingsStore((s) => s.settings.usage.fromComputer)
  // Strings only: the status is a new object at every step of a scan.
  const logIds = useUsageStore(useShallow((s) => (s.status?.logs ?? []).map((log) => log.agentId)))
  const logPlaces = useUsageStore(
    useShallow((s) => (s.status?.logs ?? []).map((log) => log.locations.join(' '))),
  )
  const sources = group('sources', t('settings.groups.sources'))
  const rows: RowDef[] = [
    {
      id: 'from-computer',
      setting: 'usage.from-computer',
      params: onHost,
      group: sources,
      render: () => <FromComputer />,
    },
  ]
  if (fromComputer) {
    const logGroup = group('logs', t('settings.groups.logs'), {
      count: logIds.length,
      actions: <SyncLogs />,
    })
    rows.push(
      ...logIds.map((agentId, i): RowDef => ({
        id: `logs-${agentId}`,
        setting: 'usage.logs',
        item: { name: agentName(agentId, hostId), description: logPlaces[i] ?? '' },
        group: logGroup,
        layout: 'custom',
        render: () => <LogRow agentId={agentId} />,
      })),
    )
  }
  const display = group('display', t('settings.groups.display'))
  rows.push(
    {
      id: 'sidebar',
      setting: 'usage.sidebar',
      group: display,
      render: () => <SidebarEnd />,
    },
    {
      id: 'token-unit',
      setting: 'usage.token-unit',
      group: display,
      render: () => <TokenUnitChoice />,
    },
    {
      id: 'clear-record',
      setting: 'usage.clear-record',
      group: group('danger', t('settings.groups.danger')),
      render: () => <ClearRecord />,
    },
  )
  return {
    id: 'usage',
    title: t('settings.title'),
    description: t('settings.description'),
    icon: PieChartIcon,
    rows,
  }
}

export function useAgentsSection(): SectionDef {
  const { t } = useTranslation('settings')
  const onHost = useHostContext()
  const { useAgentsStore } = useHostScope()
  const agents = useAgentsStore(useShallow((s) => usableAgents(s.order, s.byId)))
  const sessions = group('sessions', t('agents.groups.sessions'))
  const sessionRows: RowDef[] = [
    {
      id: 'default-agent',
      setting: 'general.default-agent',
      group: sessions,
      render: () => <DefaultAgent />,
    },
    {
      id: 'session-titles',
      setting: 'general.session-titles',
      group: sessions,
      render: () => <GeneralSwitch field="sessionTitles" label={t('general.sessionTitles.name')} />,
    },
    {
      id: 'continue-after-limit',
      setting: 'general.continue-after-limit',
      group: sessions,
      render: () => (
        <GeneralSwitch field="continueAfterLimit" label={t('general.continueAfterLimit.name')} />
      ),
    },
    {
      id: 'prompt-suggestions',
      setting: 'general.prompt-suggestions',
      group: sessions,
      render: () => (
        <GeneralSwitch field="promptSuggestions" label={t('general.promptSuggestions.name')} />
      ),
    },
    {
      id: 'agent-passwords',
      setting: 'general.agent-passwords',
      group: sessions,
      render: () => (
        <GeneralSwitch field="agentPasswords" label={t('general.agentPasswords.name')} />
      ),
    },
    {
      id: 'light-model',
      setting: 'general.light-model',
      group: sessions,
      render: () => <LightModelChoice label={t('general.lightModel.name')} />,
    },
    {
      id: 'localize-upstream-titles',
      setting: 'general.localize-upstream-titles',
      group: sessions,
      render: () => (
        <GeneralSwitch
          field="localizeUpstreamTitles"
          label={t('general.localizeUpstreamTitles.name')}
        />
      ),
    },
    {
      id: 'session-title-constraints',
      setting: 'general.session-title-constraints',
      group: sessions,
      layout: 'block',
      render: (text) => (
        <SessionTitleConstraintsField
          text={text}
          label={t('general.sessionTitleConstraints.name')}
        />
      ),
    },
    {
      id: 'thinking-translation-model',
      setting: 'general.thinking-translation-model',
      group: sessions,
      render: () => (
        <ThinkingTranslationModelChoice label={t('general.thinkingTranslationModel.name')} />
      ),
    },
  ]
  const idleRows = useIdleSessionRows()
  const startedRows = useStartedSessionRows()
  const workflowRows = useWorkflowRows()
  const botRows = useBotSettingsRows()
  const userCommandsRolesRows = useUserCommandsRolesRows()
  // The footer goes under the list, so the workflow groups after it keep their own notes.
  const list: GroupDef =
    agents.length === 0
      ? {
          id: 'agents',
          label: t('agents.groups.list', onHost),
          actions: <AgentsGroupActions />,
          unlabeled: true,
          note: <AgentsFooter />,
        }
      : {
          id: 'agents',
          label: t('agents.groups.list', onHost),
          count: agents.length,
          actions: <AgentsGroupActions />,
          note: <AgentsFooter />,
        }
  const row = (status: AgentStatus): RowDef => ({
    id: status.id,
    setting: 'agents.agents',
    item: {
      name: status.name,
      ...(status.account?.label ? { description: status.account.label } : {}),
      keywords: `${status.harnessName} ${
        status.account?.kind === 'none' ? '' : (status.account?.email ?? '')
      }`,
    },
    group: list,
    layout: 'custom',
    render: () => <AgentListItem status={status} />,
    open: () => openAgentSettings(status.id),
  })
  return {
    id: 'agents',
    title: t('sections.agents'),
    description: t('pages.agents', onHost),
    icon: AiBrain01Icon,
    rows: [
      ...(agents.length === 0
        ? ([
            {
              id: 'no-agents',
              setting: 'agents.agents',
              item: { name: t('agents.empty.title'), keywords: t('agents.empty.keywords') },
              group: list,
              layout: 'custom' as const,
              render: () => <NoAgents />,
            },
          ] satisfies RowDef[])
        : ([
            ...agents.map(row),
            {
              // Search still finds it; the list's head carries the one Add agent.
              id: 'add-agent',
              setting: 'agents.add-agent',
              group: list,
              searchOnly: true,
              layout: 'custom' as const,
              render: () => null,
            },
          ] satisfies RowDef[])),
      ...sessionRows,
      ...idleRows,
      ...startedRows,
      ...workflowRows,
      ...botRows,
      ...userCommandsRolesRows,
    ],
    itemPage: (agentId) => <AgentPage agentId={agentId as AgentId} />,
  }
}

export function useHarnessesSection(): SectionDef {
  const { t } = useTranslation('settings')
  const { useAgentsStore } = useHostScope()
  const harnesses = useAgentsStore(useShallow((s) => harnessStatuses(s.order, s.byId)))
  const environment = useAgentsStore((s) => s.environment)
  // Installed: its program is on the machine, too old or waiting for Node.js included, with any
  // package Kettu adds for it.
  const installed = harnesses.filter((h) => programHere(h) && !awaitsPackage(h) && !h.uninstalled)
  const missing = harnesses.filter((h) => !installed.includes(h))
  const groups = {
    installed: {
      id: 'installed',
      label: t('harnesses.groups.installed'),
      count: installed.length,
      actions: <HarnessGroupActions />,
    },
    missing: { id: 'missing', label: t('harnesses.groups.notInstalled'), count: missing.length },
  }
  const row = (status: AgentStatus, group: GroupDef): RowDef => ({
    id: status.harnessId,
    setting: 'harnesses.installed',
    item: { name: status.harnessName },
    group,
    layout: 'custom',
    render: () => <HarnessListItem status={status} />,
    open: () => openHarnessSettings(status.harnessId),
  })
  const updates = harnesses.filter((h) => h.update || h.cli?.update)
  return {
    id: 'harnesses',
    title: t('sections.harnesses'),
    description: t('pages.harnesses'),
    icon: PackageIcon,
    rows: [
      ...installed.map((h) => row(h, groups.installed)),
      ...missing.map((h) => row(h, groups.missing)),
      {
        id: 'environment',
        setting: 'harnesses.environment',
        description: environmentText(t, environment),
        searchOnly: true,
        render: () => null,
      },
    ],
    footer: <HarnessesFooter />,
    itemPage: (harnessId) => <HarnessPage harnessId={harnessId as HarnessId} />,
    mark:
      updates.length > 0
        ? t('agents.update.mark', { names: updates.map((h) => h.harnessName).join(', ') })
        : undefined,
  }
}

export function useTerminalSection(): SectionDef {
  const { t } = useTranslation('settings')
  const hostIsWindows = useHostPlatform() === 'win32'
  const rows: RowDef[] = [
    {
      id: 'shell',
      setting: 'terminal.shell',
      description: hostIsWindows
        ? t('terminal.shell.descriptionWindows')
        : t('terminal.shell.description'),
      group: group('shell', t('terminal.groups.shell')),
      render: () => <ShellPicker />,
    },
    {
      id: 'font-family',
      setting: 'terminal.font-family',
      group: group('display', t('terminal.groups.display')),
      render: () => <FontFamily label={t('terminal.fontFamily.name')} />,
    },
    {
      id: 'font-size',
      setting: 'terminal.font-size',
      group: group('display', t('terminal.groups.display')),
      // The preview closes the group, with no line under it.
      layout: 'bare',
      render: (text) => <FontSize label={text} />,
    },
  ]
  if (!isMac) {
    rows.push({
      id: 'ctrl-copy-paste',
      setting: 'terminal.ctrl-copy-paste',
      group: group('shortcuts', t('terminal.groups.shortcuts')),
      render: () => <TerminalCtrlCopyPaste label={t('terminal.ctrlCopyPaste.name')} />,
    })
  }
  return {
    id: 'terminal',
    title: t('sections.terminal'),
    description: t('pages.terminal'),
    icon: ComputerTerminal01Icon,
    rows,
  }
}

export function useBrowserSection(): SectionDef {
  const { t } = useTranslation('settings')
  const { sites, error, remove, reload } = useAllowedSites()
  const remembered = useSettingsStore((s) => Object.keys(s.settings.thread.alwaysOpenIn).length)
  const allowed = group('allowed-sites', t('browser.groups.allowedSites'), {
    count: sites?.length,
    note: (
      <>
        {error && sites !== null && <GroupNote>{error}</GroupNote>}
        <GroupNote>{t('browser.allowedSites.note')}</GroupNote>
      </>
    ),
  })
  const links = group('links-from-agents', t('browser.groups.links'))
  const engineGroup = group('engine', t('browser.groups.engine'))
  const externalSafetyGroup = group('external-safety', t('browser.groups.externalSafety'))
  const networkGroup = group('network', t('browser.groups.network'))
  const engineRows: RowDef[] = isWeb
    ? []
    : [
        {
          id: 'default-engine',
          setting: 'browser.default-engine',
          group: engineGroup,
          render: () => <BrowserDefaultEngine label={t('browser.engine.defaultName')} />,
        },
        {
          id: 'external-connection',
          setting: 'browser.external-connection',
          group: engineGroup,
          layout: 'custom',
          render: () => <BrowserExternalConnectionRow />,
        },
        {
          id: 'isolate-tabs',
          setting: 'browser.isolate-tabs',
          group: externalSafetyGroup,
          render: () => <BrowserIsolateTabs label={t('browser.externalSafety.isolateTabs.name')} />,
        },
        {
          id: 'idle-detach',
          setting: 'browser.idle-detach',
          group: externalSafetyGroup,
          render: () => <BrowserIdleDetach label={t('browser.externalSafety.idleDetach.name')} />,
        },
        {
          id: 'proxy',
          setting: 'browser.proxy',
          description: t('browser.proxy.description'),
          group: networkGroup,
          layout: 'block',
          render: (text) => <BrowserProxyRow label={text} />,
        },
      ]
  const brought = useBroughtSites()
  const [allBrought, setAllBrought] = useState(false)
  const signIns = group('sign-ins', t('browser.groups.signIns'))
  const shownBrought = allBrought ? (brought ?? []) : (brought ?? []).slice(0, BROUGHT_SHOWN)
  // Kettu's browser, which sign-ins are brought into, runs in the desktop app alone.
  const signInRows: RowDef[] = isWeb
    ? []
    : [
        {
          id: 'bring-sign-ins',
          setting: 'browser.bring-sign-ins',
          group: signIns,
          layout: 'custom',
          render: () => <BringSignInsRow />,
        },
        ...shownBrought.map((site): RowDef => ({
          id: `brought-${site.site}`,
          setting: 'browser.brought-sites',
          item: { name: site.site },
          group: signIns,
          layout: 'custom',
          render: () => <BroughtSiteRow site={site} />,
        })),
        ...((brought?.length ?? 0) > BROUGHT_SHOWN
          ? [
              {
                id: 'brought-more',
                setting: 'browser.brought-sites',
                item: { name: t('browser.signIns.showAll', { count: brought!.length }) },
                group: signIns,
                layout: 'custom',
                render: () => (
                  <BroughtMoreRow
                    count={brought!.length}
                    all={allBrought}
                    onToggle={() => setAllBrought((all) => !all)}
                  />
                ),
              } satisfies RowDef,
            ]
          : []),
      ]
  const rows: RowDef[] = [
    ...engineRows,
    ...signInRows,
    {
      id: 'open-links-in',
      setting: 'browser.open-links-in',
      description: t('browser.openLinksIn.description', { mod: formatShortcut('Mod') }),
      group: links,
      render: () => <OpenLinksIn label={t('browser.openLinksIn.name')} />,
    },
    {
      id: 'confirm-links',
      setting: 'browser.confirm-links',
      group: links,
      render: () => <ConfirmLinks label={t('browser.confirmLinks.name')} />,
    },
    // Shown once the "Open link?" dialog has remembered a site: there is nothing to manage before.
    ...(remembered > 0
      ? [
          {
            id: 'remembered-sites',
            setting: 'browser.remembered-sites',
            group: links,
            layout: 'block',
            render: (text) => <RememberedSitesList label={text} />,
          } satisfies RowDef,
        ]
      : []),
    {
      id: 'clear-data',
      setting: 'browser.clear-data',
      group: group('site-data', t('browser.groups.siteData')),
      render: () => <ClearBrowsingData />,
    },
    {
      id: 'allowed-sites',
      setting: 'browser.allowed-sites',
      searchOnly: !!sites?.length,
      group: allowed,
      layout: 'custom',
      render: () => (
        <AllowedSitesState
          loading={sites === null && error === null}
          error={sites === null ? error : null}
          onRetry={reload}
        />
      ),
    },
    // The web client has no built-in browser, so no sites it allows.
    ...(isWeb ? [] : (sites ?? [])).map((site): RowDef => ({
      id: `site-${site.origin}`,
      setting: 'browser.allowed-sites',
      item: { name: originLabel(site.origin) },
      group: allowed,
      layout: 'custom',
      render: () => <AllowedSiteRow site={site} onRemove={() => remove(site.origin)} />,
    })),
  ]
  return {
    id: 'browser',
    title: t('sections.browser'),
    // The web client shows only the links rows: the built-in browser runs in the desktop app.
    description: isWeb ? t('pages.browserWeb') : t('pages.browser'),
    icon: Globe02Icon,
    rows,
  }
}

export function useAboutSection(): SectionDef {
  const { t } = useTranslation('settings')
  const status = useUpdatesStore((s) => s.status)
  const info = useAppInfo()
  // A host whose Kettu Settings cannot update, as the daemon's, says so in the row.
  const updatable = useHostHas('updates')
  const updates = group('updates', t('about.groups.updates'))
  const contact = group('contact', t('about.groups.contact'))
  return {
    id: 'about',
    title: t('sections.about'),
    description: t('pages.about'),
    icon: InformationCircleIcon,
    hero: <AboutHero info={info} />,
    rows: [
      {
        id: 'update',
        setting: 'about.update',
        group: updates,
        layout: 'block',
        render: () => (updatable === false ? <NoUpdates /> : <UpdateRow status={status} />),
      },
      ...(updatable === false || status?.state.kind === 'off'
        ? []
        : ([
            {
              id: 'automatic',
              setting: 'about.automatic',
              group: updates,
              render: () => <AutomaticUpdates />,
            },
            {
              id: 'source',
              setting: 'about.source',
              description: t('about.source.local'),
              group: updates,
              render: () => <DownloadSource />,
            },
          ] satisfies RowDef[])),
      { id: 'issues', setting: 'about.issues', group: contact, render: () => <NewIssue /> },
      {
        id: 'email',
        setting: 'about.email',
        rich: <ContactEmailText />,
        group: contact,
        render: () => <CopyContactEmail />,
      },
      { id: 'x', setting: 'about.x', group: contact, render: () => <FollowOnX /> },
      { id: 'wechat', setting: 'about.wechat', group: contact, render: () => <JoinWeChat /> },
      {
        id: 'github',
        setting: 'about.github',
        searchOnly: true,
        render: () => null,
      },
    ],
  }
}

export function useArchivedSection(): SectionDef {
  const { t } = useTranslation('settings')
  return {
    id: 'archived',
    title: t('sections.archived'),
    description: t('pages.archived'),
    icon: Archive01Icon,
    rows: [
      {
        id: 'archived',
        setting: 'archived.sessions',
        searchOnly: true,
        render: () => null,
      },
    ],
    footer: <ArchivedSection />,
  }
}

/** Each published artifact's title, read while there are published pages to name. */
function useConsents() {
  const { request } = useHostScope()
  const active = useViewStore((s) => s.settings.open && s.settings.section === 'artifacts')
  const [rows, setRows] = useState<ArtifactConsentRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!active) return
    let live = true
    const load = (): void => {
      request('artifacts.consents', undefined).then(
        (list) => {
          if (!live) return
          setRows(list)
          setError(null)
        },
        (reason: unknown) => {
          if (live) setError(errorMessage(reason))
        },
      )
    }
    load()
    const off = window.kettu.agents.onEvent((event) => {
      if (event.type === 'artifacts.consentsChanged') load()
    })
    return () => {
      live = false
      off()
    }
  }, [active, request, attempt])
  return { rows, error, retry: () => setAttempt((n) => n + 1) }
}

/** Settings › Artifacts: the pages the user allowed to read project files or ask the agent. */
export function useArtifactsSection(): SectionDef {
  const { t } = useTranslation('settings')
  const { rows, error, retry } = useConsents()
  const projects = useProjectsStore((s) => s.projects)
  const where = (row: ArtifactConsentRow): string =>
    findProjectForPath(projects, row.project)?.name ?? basename(row.project)
  const documents = group('documents', t('artifacts.documents.group'))
  const list = group('page-permissions', t('artifacts.group'))
  return {
    id: 'artifacts',
    title: t('sections.artifacts'),
    description: t('pages.artifacts'),
    icon: StackStarIcon,
    rows: [
      {
        id: 'document-project-files',
        setting: 'artifacts.document-project-files',
        group: documents,
        render: () => (
          <GeneralSwitch
            field="documentProjectFiles"
            label={t('artifacts.documents.projectFiles.name')}
          />
        ),
      },
      ...(rows ?? []).map((row): RowDef => ({
        id: `consent-${row.artifactId}`,
        setting: 'artifacts.page-permissions',
        item: { name: row.title, description: where(row) },
        group: list,
        layout: 'custom',
        render: () => <ConsentRow row={row} where={where(row)} />,
      })),
    ],
    footer:
      rows === null ? (
        <ConsentsState state={error ? 'failed' : 'loading'} error={error} onRetry={retry} />
      ) : (
        rows.length === 0 && <ConsentsState state="empty" />
      ),
  }
}
