import { MotionConfig } from 'motion/react'
import { ErrorBoundary } from '@renderer/components/ui/error-boundary'
import { usePrefersReducedMotion } from '@renderer/stores/settings'
import { App } from './app'

/** Every Motion animation honors the Reduce motion setting, and the OS setting under System. */
export function Root() {
  const reduceMotion = usePrefersReducedMotion()
  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <ErrorBoundary label="root" reload className="h-svh bg-(--bg-app)">
        <App />
      </ErrorBoundary>
    </MotionConfig>
  )
}
