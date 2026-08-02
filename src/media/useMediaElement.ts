import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { MediaKind } from '../sources/types'
import { probeMediaKind } from './mediaKind'
import { describeMediaError } from './mediaError'
import type { PlaybackProblem } from './mediaError'

export type MediaStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface MediaState {
  kind: MediaKind
  status: MediaStatus
  playing: boolean
  currentTime: number
  duration: number
  bufferedEnd: number
  volume: number
  muted: boolean
  rate: number
  problem: PlaybackProblem | null
}

export interface MediaActions {
  toggle(): void
  play(): void
  pause(): void
  seekTo(seconds: number): void
  seekBy(delta: number): void
  setVolume(value: number): void
  toggleMute(): void
  setRate(value: number): void
  retry(): void
}

export interface UseMediaElementOptions {
  /** The current source. Changing it reloads the same element in place. */
  src: string
  /** Seconds to jump to once metadata is available. */
  startAt?: number
  /** Used to tailor error copy to the source. */
  adapterId: string
  /** Called when playback reaches the end — used to advance a playlist. */
  onEnded?: () => void
}

const INITIAL: MediaState = {
  kind: 'unknown',
  status: 'loading',
  playing: false,
  currentTime: 0,
  duration: Number.NaN,
  bufferedEnd: 0,
  volume: 1,
  muted: false,
  rate: 1,
  problem: null,
}

export function useMediaElement(
  ref: RefObject<HTMLVideoElement | null>,
  options: UseMediaElementOptions,
): { state: MediaState; actions: MediaActions } {
  const { src, startAt, adapterId } = options
  const [state, setState] = useState<MediaState>(INITIAL)
  const startAppliedRef = useRef(false)

  // Kept in a ref so the listener effect stays stable across renders while still
  // calling the latest callback.
  const onEndedRef = useRef(options.onEnded)
  useEffect(() => {
    onEndedRef.current = options.onEnded
  }, [options.onEnded])

  const patch = useCallback((next: Partial<MediaState>) => {
    setState((current) => ({ ...current, ...next }))
  }, [])

  useEffect(() => {
    const element = ref.current
    if (element === null) return

    const onLoadedMetadata = () => {
      if (!startAppliedRef.current && startAt !== undefined && startAt > 0) {
        element.currentTime = Math.min(startAt, element.duration || startAt)
        startAppliedRef.current = true
      }
      patch({
        status: 'ready',
        kind: probeMediaKind(element),
        duration: element.duration,
        problem: null,
      })
    }

    // An error outlives the events that would otherwise clear it: only an
    // explicit retry (or fresh metadata) leaves the error state.
    const setStatus = (status: MediaStatus) => {
      setState((current) => (current.status === 'error' ? current : { ...current, status }))
    }

    const onTimeUpdate = () => patch({ currentTime: element.currentTime })
    const onDurationChange = () => patch({ duration: element.duration })
    const onPlay = () => patch({ playing: true })
    const onPause = () => patch({ playing: false })
    const onEnded = () => {
      patch({ playing: false })
      onEndedRef.current?.()
    }
    const onWaiting = () => setStatus('loading')
    const onPlaying = () => {
      setStatus('ready')
      patch({ playing: true })
    }
    // A seek into an unbuffered stretch is the other common wait, and it does
    // not always raise `waiting` — treat the seek itself as loading.
    const onSeeking = () => setStatus('loading')
    const onSeeked = () => setStatus('ready')
    const onCanPlay = () => setStatus('ready')
    const onRateChange = () => patch({ rate: element.playbackRate })
    const onVolumeChange = () => patch({ volume: element.volume, muted: element.muted })

    const onProgress = () => {
      const { buffered } = element
      patch({ bufferedEnd: buffered.length > 0 ? buffered.end(buffered.length - 1) : 0 })
    }

    const onError = () => {
      patch({
        status: 'error',
        playing: false,
        problem: describeMediaError(element.error, adapterId),
      })
    }

    const listeners: [string, EventListener][] = [
      ['loadedmetadata', onLoadedMetadata],
      ['timeupdate', onTimeUpdate],
      ['durationchange', onDurationChange],
      ['play', onPlay],
      ['pause', onPause],
      ['ended', onEnded],
      ['waiting', onWaiting],
      ['playing', onPlaying],
      ['seeking', onSeeking],
      ['seeked', onSeeked],
      ['canplay', onCanPlay],
      ['ratechange', onRateChange],
      ['volumechange', onVolumeChange],
      ['progress', onProgress],
      ['error', onError],
    ]

    for (const [type, handler] of listeners) element.addEventListener(type, handler)
    return () => {
      for (const [type, handler] of listeners) element.removeEventListener(type, handler)
    }
  }, [ref, patch, startAt, adapterId])

  /*
    Track changes swap the source on the element that is already there, and ask
    it to play. The element must survive: iOS grants playback permission to an
    element rather than to the page, only a user gesture can grant it, and it is
    never granted to `autoplay` on audible media. A remounted element would
    arrive without permission and refuse to start — it would load the track and
    sit paused. Reusing the unlocked element is what lets the next track play,
    whether it was chosen from the list or reached by auto-advance.
  */
  const loadedSrcRef = useRef(src)
  useEffect(() => {
    const element = ref.current
    // On mount the element is created with this source already set.
    if (element === null || loadedSrcRef.current === src) return
    loadedSrcRef.current = src

    // Carry the listening preferences over; everything else describes the old file.
    setState((current) => ({
      ...INITIAL,
      volume: current.volume,
      muted: current.muted,
      rate: current.rate,
    }))
    void element.play().catch(() => {
      // Blocked without a gesture — the controls show a play button.
    })
  }, [src, ref])

  const seekTo = useCallback(
    (seconds: number) => {
      const element = ref.current
      if (element === null) return
      const max = Number.isFinite(element.duration) ? element.duration : seconds
      const target = Math.min(Math.max(0, seconds), max)
      element.currentTime = target
      patch({ currentTime: target })
    },
    [ref, patch],
  )

  const play = useCallback(() => {
    void ref.current?.play().catch(() => {
      // Autoplay rejection is expected before a gesture; the UI shows a play button.
    })
  }, [ref])

  const pause = useCallback(() => {
    ref.current?.pause()
  }, [ref])

  const toggle = useCallback(() => {
    const element = ref.current
    if (element === null) return
    if (element.paused) {
      void element.play().catch(() => {})
    } else {
      element.pause()
    }
  }, [ref])

  const seekBy = useCallback(
    (delta: number) => {
      const element = ref.current
      if (element === null) return
      seekTo(element.currentTime + delta)
    },
    [ref, seekTo],
  )

  const setVolume = useCallback(
    (value: number) => {
      const element = ref.current
      if (element === null) return
      const clamped = Math.min(Math.max(0, value), 1)
      element.volume = clamped
      element.muted = clamped === 0
    },
    [ref],
  )

  const toggleMute = useCallback(() => {
    const element = ref.current
    if (element === null) return
    element.muted = !element.muted
    patch({ muted: element.muted })
  }, [ref, patch])

  const setRate = useCallback(
    (value: number) => {
      const element = ref.current
      if (element === null) return
      element.playbackRate = value
    },
    [ref],
  )

  const retry = useCallback(() => {
    const element = ref.current
    if (element === null) return
    startAppliedRef.current = false
    patch({ status: 'loading', problem: null })
    element.load()
  }, [ref, patch])

  const actions: MediaActions = {
    play,
    pause,
    toggle,
    seekTo,
    seekBy,
    setVolume,
    toggleMute,
    setRate,
    retry,
  }

  return { state, actions }
}
