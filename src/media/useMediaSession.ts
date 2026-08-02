import { useEffect, useRef } from 'react'

/** Handlers the OS surfaces can invoke. Kept in a ref, so identity may change. */
export interface MediaSessionHandlers {
  play(): void
  pause(): void
  seekTo(seconds: number): void
  seekBy(delta: number): void
  onPrev?: () => void
  onNext?: () => void
}

export interface MediaSessionOptions {
  /** File name as we received it; parsed into title/artist by the caller. */
  title: string
  artist?: string
  /** Cover art for the lock screen. Stable identity — it is an effect dep. */
  artwork?: MediaImage[]
  playing: boolean
  position: number
  duration: number
  rate: number
  /** False when there is nothing to skip to, so the OS greys the control out. */
  hasPrev: boolean
  hasNext: boolean
  handlers: MediaSessionHandlers
}

const SEEK_STEP = 10

/** The Media Session API is absent in older Safari and in jsdom. */
function session(): MediaSession | null {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return null
  return navigator.mediaSession
}

/** Registering an action the browser does not implement throws; ignore those. */
function setHandler(
  target: MediaSession,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null,
) {
  try {
    target.setActionHandler(action, handler)
  } catch {
    // Unsupported action — the OS simply will not offer that control.
  }
}

/**
 * Publishes the current track to the OS: lock screen, notification shade,
 * headphone buttons and the macOS Now Playing widget. Everything here is
 * best-effort — an unsupported browser just keeps the in-page controls.
 */
export function useMediaSession(options: MediaSessionOptions) {
  const { title, artist, artwork, playing, position, duration, rate, hasPrev, hasNext } = options

  // The handlers outlive any single render, so they are read through a ref and
  // registered once rather than re-registered whenever the caller re-renders.
  const handlersRef = useRef(options.handlers)
  useEffect(() => {
    handlersRef.current = options.handlers
  }, [options.handlers])

  useEffect(() => {
    const target = session()
    if (target === null || typeof MediaMetadata === 'undefined') return

    target.metadata = new MediaMetadata({ title, artist, artwork: artwork ?? [] })

    return () => {
      target.metadata = null
    }
  }, [title, artist, artwork])

  useEffect(() => {
    const target = session()
    if (target === null) return

    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => handlersRef.current.play()],
      ['pause', () => handlersRef.current.pause()],
      ['seekbackward', (details) => handlersRef.current.seekBy(-(details.seekOffset ?? SEEK_STEP))],
      ['seekforward', (details) => handlersRef.current.seekBy(details.seekOffset ?? SEEK_STEP)],
      [
        'seekto',
        (details) => {
          if (details.seekTime !== undefined && details.seekTime !== null) {
            handlersRef.current.seekTo(details.seekTime)
          }
        },
      ],
    ]

    for (const [action, handler] of actions) setHandler(target, action, handler)
    return () => {
      for (const [action] of actions) setHandler(target, action, null)
    }
  }, [])

  // Skip handlers are cleared at the ends of the queue: a null handler is what
  // tells the OS to grey the button out instead of leaving it dead.
  useEffect(() => {
    const target = session()
    if (target === null) return

    setHandler(target, 'previoustrack', hasPrev ? () => handlersRef.current.onPrev?.() : null)
    setHandler(target, 'nexttrack', hasNext ? () => handlersRef.current.onNext?.() : null)

    return () => {
      setHandler(target, 'previoustrack', null)
      setHandler(target, 'nexttrack', null)
    }
  }, [hasPrev, hasNext])

  useEffect(() => {
    const target = session()
    if (target === null) return
    target.playbackState = playing ? 'playing' : 'paused'
    return () => {
      target.playbackState = 'none'
    }
  }, [playing])

  // Feeds the lock-screen scrubber. It rejects a position past the duration, so
  // report nothing until the duration is known.
  useEffect(() => {
    const target = session()
    if (target === null || typeof target.setPositionState !== 'function') return
    if (!Number.isFinite(duration) || duration <= 0) return

    try {
      target.setPositionState({
        duration,
        playbackRate: rate > 0 ? rate : 1,
        position: Math.min(Math.max(0, position), duration),
      })
    } catch {
      // Some browsers reject transient states mid-seek; the next tick recovers.
    }
  }, [position, duration, rate])
}
