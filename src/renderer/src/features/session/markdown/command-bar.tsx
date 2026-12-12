import { useTranslation } from 'react-i18next'
import { CodeBlock } from 'streamdown'
import { BlockCopy } from './block-frame'
import { blockCommand, isTranscript } from './command'

export function CommandBar({
  code,
  language,
  isIncomplete,
}: {
  code: string
  language: string
  isIncomplete: boolean
}) {
  const { t } = useTranslation('session')
  const command = blockCommand(code, language)
  const transcript = isTranscript(language)

  return (
    <div data-block-frame="" className="command-bar" data-transcript={transcript || undefined}>
      <div className="command-bar-main">
        <div className="command-bar-code">
          <CodeBlock
            code={code}
            language={transcript ? 'shellsession' : language}
            isIncomplete={isIncomplete}
            lineNumbers={false}
          />
        </div>
        <div className="command-bar-actions">
          <BlockCopy text={command} label={t('block.copy')} />
        </div>
      </div>
    </div>
  )
}
