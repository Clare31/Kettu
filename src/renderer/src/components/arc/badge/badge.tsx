// Source: https://uiarc.dev/r/badge.json
import type { HTMLAttributes } from 'react'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { HTMLMotionProps, Transition } from 'motion/react'
import { motionTokens } from '../lib/motion-tokens'
import styles from './badge.module.css'

type BadgeTone = 'neutral' | 'success' | 'info' | 'warning' | 'danger'
type BadgeSize = 'sm' | 'md' | 'lg'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  size?: BadgeSize
  pill?: boolean
}

const enter: Transition = {
  duration: motionTokens.duration.standard,
  ease: motionTokens.ease.enter,
}
const exit: Transition = { duration: motionTokens.duration.fast, ease: motionTokens.ease.standard }
const fade: Transition = { duration: motionTokens.duration.instant }

function Swap(props: HTMLMotionProps<'span'>) {
  const present = useIsPresent()
  return <motion.span {...props} aria-hidden={!present || undefined} />
}

export function Badge({
  tone = 'neutral',
  size = 'md',
  pill = false,
  className,
  children,
  ...props
}: BadgeProps) {
  const reduce = useReducedMotion()
  const text =
    typeof children === 'string' || typeof children === 'number' ? String(children) : null
  const classes = [styles.badge, styles[tone], styles[size], pill && styles.pill, className]
    .filter(Boolean)
    .join(' ')

  return (
    <span {...props} className={classes}>
      {text === null ? (
        children
      ) : (
        <span className={styles.label}>
          <AnimatePresence initial={false}>
            <Swap
              key={text}
              className={styles.text}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: '0.3em' }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={
                reduce
                  ? { opacity: 0, transition: fade }
                  : { opacity: 0, y: '-0.3em', transition: exit }
              }
              transition={reduce ? fade : enter}
            >
              {text}
            </Swap>
          </AnimatePresence>
        </span>
      )}
    </span>
  )
}
