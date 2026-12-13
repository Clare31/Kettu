import { useRef, useState } from 'react'
import { ClipboardIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { useTranslation } from 'react-i18next'
import { create } from 'zustand'
import type { StockProjectKind } from '@shared/ashare-stocks'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@renderer/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@renderer/components/ui/dropdown-menu'
import { Input } from '@renderer/components/ui/input'
import { Textarea } from '@renderer/components/ui/textarea'
import { toast } from '@renderer/components/ui/toast'
import { Glyph } from '@renderer/features/shell/glyph'

const storageKey = 'kettu:ashare-prompt-templates:v1'
const titleLimit = 80
const promptLimit = 4_000
const templateIds = {
  stock: ['intraday', 'candles', 'sectorRole', 'tradePlan', 'stockReview'],
  market: ['marketReview', 'auction', 'rotation'],
} as const

interface PromptTemplate {
  id: string
  title: string
  prompt: string
}

type TemplatesByKind = Partial<Record<StockProjectKind, PromptTemplate[]>>

function validTemplate(value: unknown): value is PromptTemplate {
  if (typeof value !== 'object' || value === null) return false
  const { id, title, prompt } = value as Partial<PromptTemplate>
  return (
    typeof id === 'string' &&
    Boolean(id) &&
    typeof title === 'string' &&
    Boolean(title.trim()) &&
    title.length <= titleLimit &&
    typeof prompt === 'string' &&
    Boolean(prompt.trim()) &&
    prompt.length <= promptLimit
  )
}

function readTemplates(): TemplatesByKind {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (!data || typeof data !== 'object') return {}
    const templates: TemplatesByKind = {}
    for (const kind of ['stock', 'market'] as const) {
      const entries: unknown = (data as Record<string, unknown>)[kind]
      if (
        Array.isArray(entries) &&
        entries.every(validTemplate) &&
        new Set(entries.map(({ id }) => id)).size === entries.length
      )
        templates[kind] = entries
    }
    return templates
  } catch {
    return {}
  }
}

const useTemplateStore = create<TemplatesByKind>(readTemplates)

export function StockPromptTemplates({
  kind,
  onInsert,
}: {
  kind: StockProjectKind
  onInsert(prompt: string): void
}) {
  const { t } = useTranslation('composer')
  const custom = useTemplateStore((state) => state[kind])
  const [managing, setManaging] = useState(false)
  const transferredFocus = useRef(false)
  const defaults = templateIds[kind].map((id) => ({
    id,
    title: t(`stockTemplates.items.${id}.title`),
    prompt: t(`stockTemplates.items.${id}.prompt`),
  }))
  const templates = custom ?? defaults
  const label = t('stockTemplates.trigger')

  return (
    <>
      <DropdownMenu
        modal={false}
        onOpenChange={(open) => {
          if (open) transferredFocus.current = false
        }}
      >
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="xs" aria-label={label} title={label} />}
        >
          <Glyph icon={ClipboardIcon} size={12} />
          <span className="hidden sm:inline">{label}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" finalFocus={() => !transferredFocus.current}>
          {templates.map((template) => (
            <DropdownMenuItem
              key={template.id}
              onClick={() => {
                transferredFocus.current = true
                onInsert(template.prompt)
              }}
            >
              <span className="max-w-64 truncate">{template.title}</span>
            </DropdownMenuItem>
          ))}
          {templates.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem
            onClick={() => {
              transferredFocus.current = true
              setManaging(true)
            }}
          >
            {t('stockTemplates.manage')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={managing} onOpenChange={setManaging}>
        {managing && (
          <TemplateForm
            key={kind}
            kind={kind}
            templates={templates}
            defaults={defaults}
            close={() => setManaging(false)}
          />
        )}
      </Dialog>
    </>
  )
}

function TemplateForm({
  kind,
  templates,
  defaults,
  close,
}: {
  kind: StockProjectKind
  templates: PromptTemplate[]
  defaults: PromptTemplate[]
  close(): void
}) {
  const { t } = useTranslation(['composer', 'common'])
  const [draft, setDraft] = useState(templates)
  const [selectedId, setSelectedId] = useState(templates[0]?.id)
  const [restored, setRestored] = useState(false)
  const selected = draft.find(({ id }) => id === selectedId)

  function edit(patch: Partial<Pick<PromptTemplate, 'title' | 'prompt'>>) {
    setRestored(false)
    setDraft((current) =>
      current.map((item) => (item.id === selectedId ? { ...item, ...patch } : item)),
    )
  }

  function save() {
    if (!draft.every(validTemplate)) return
    const next = { ...useTemplateStore.getState() }
    if (restored) delete next[kind]
    else
      next[kind] = draft.map(({ id, title, prompt }) => ({
        id,
        title: title.trim(),
        prompt: prompt.trim(),
      }))
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      useTemplateStore.setState(next, true)
      close()
    } catch {
      toast(t('stockTemplates.saveFailed'), undefined, { tone: 'warning' })
    }
  }

  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-128">
      <DialogHeader>
        <DialogTitle>{t('stockTemplates.manageTitle')}</DialogTitle>
        <DialogDescription>{t(`stockTemplates.scope.${kind}`)}</DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229))
            event.preventDefault()
        }}
      >
        <div className="flex flex-wrap gap-1">
          {draft.map((item) => (
            <Button
              key={item.id}
              type="button"
              variant={item.id === selectedId ? 'secondary' : 'ghost'}
              size="xs"
              className="min-w-0 max-w-full"
              aria-pressed={item.id === selectedId}
              onClick={() => setSelectedId(item.id)}
            >
              <span className="truncate">{item.title || t('stockTemplates.untitled')}</span>
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              const item = { id: crypto.randomUUID(), title: '', prompt: '' }
              setDraft([...draft, item])
              setSelectedId(item.id)
              setRestored(false)
            }}
          >
            <Glyph icon={PlusSignIcon} size={12} />
            {t('stockTemplates.add')}
          </Button>
        </div>
        {selected && (
          <>
            <label className="grid gap-1 text-small">
              {t('stockTemplates.titleField')}
              <Input
                required
                maxLength={titleLimit}
                value={selected.title}
                onChange={(event) => edit({ title: event.target.value })}
              />
            </label>
            <label className="grid gap-1 text-small">
              {t('stockTemplates.promptField')}
              <Textarea
                required
                rows={4}
                maxLength={promptLimit}
                value={selected.prompt}
                onChange={(event) => edit({ prompt: event.target.value })}
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="justify-self-start text-(--danger)"
              onClick={() => {
                const remaining = draft.filter(({ id }) => id !== selectedId)
                setDraft(remaining)
                setSelectedId(remaining[0]?.id)
                setRestored(false)
              }}
            >
              {t('stockTemplates.remove')}
            </Button>
          </>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            className="sm:mr-auto"
            onClick={() => {
              setDraft(defaults)
              setSelectedId(defaults[0]?.id)
              setRestored(true)
            }}
          >
            {t('stockTemplates.reset')}
          </Button>
          <Button type="button" variant="ghost" onClick={close}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" disabled={!draft.every(validTemplate)}>
            {t('stockTemplates.save')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
