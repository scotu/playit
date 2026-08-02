import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act } from '@testing-library/react'
import { useMediaSession } from './useMediaSession'
import type { MediaSessionOptions } from './useMediaSession'
import { installMediaSession, uninstallMediaSession } from '../test/mediaSession'
import type { FakeMediaSession } from '../test/mediaSession'

let fake: FakeMediaSession

beforeEach(() => {
  vi.clearAllMocks()
  fake = installMediaSession()
})

afterEach(() => {
  vi.unstubAllGlobals()
  uninstallMediaSession()
})

const BASE: MediaSessionOptions = {
  title: 'Roygbiv',
  artist: 'Boards of Canada',
  playing: true,
  position: 30,
  duration: 200,
  rate: 1,
  hasPrev: true,
  hasNext: true,
  handlers: { play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), seekBy: vi.fn() },
}

function Harness(props: Partial<MediaSessionOptions>) {
  useMediaSession({ ...BASE, ...props })
  return null
}

function metadata() {
  return fake.metadata!
}

describe('useMediaSession', () => {
  it('publishes title and artist to the OS', () => {
    render(<Harness />)
    expect(metadata().title).toBe('Roygbiv')
    expect(metadata().artist).toBe('Boards of Canada')
  })

  it('publishes artwork when given', () => {
    render(<Harness artwork={[{ src: '/icons/icon-512.png', sizes: '512x512' }]} />)
    expect(metadata().artwork).toEqual([{ src: '/icons/icon-512.png', sizes: '512x512' }])
  })

  it('mirrors the playing state', () => {
    const { rerender } = render(<Harness playing />)
    expect(fake.playbackState).toBe('playing')

    rerender(<Harness playing={false} />)
    expect(fake.playbackState).toBe('paused')
  })

  it('routes the OS play, pause and seek actions to the player', () => {
    render(<Harness />)

    act(() => {
      fake.handlers.get('play')?.({ action: 'play' })
      fake.handlers.get('pause')?.({ action: 'pause' })
      fake.handlers.get('seekto')?.({ action: 'seekto', seekTime: 42 })
      fake.handlers.get('seekforward')?.({ action: 'seekforward' })
    })

    expect(BASE.handlers.play).toHaveBeenCalledOnce()
    expect(BASE.handlers.pause).toHaveBeenCalledOnce()
    expect(BASE.handlers.seekTo).toHaveBeenCalledWith(42)
    expect(BASE.handlers.seekBy).toHaveBeenCalledWith(10)
  })

  it('routes the OS skip actions to the queue', () => {
    const onPrev = vi.fn()
    const onNext = vi.fn()
    render(<Harness handlers={{ ...BASE.handlers, onPrev, onNext }} />)

    act(() => {
      fake.handlers.get('previoustrack')?.({ action: 'previoustrack' })
      fake.handlers.get('nexttrack')?.({ action: 'nexttrack' })
    })

    expect(onPrev).toHaveBeenCalledOnce()
    expect(onNext).toHaveBeenCalledOnce()
  })

  it('clears the skip handlers at the ends of the queue, greying the OS controls', () => {
    render(<Harness hasPrev={false} hasNext />)
    expect(fake.handlers.get('previoustrack')).toBeNull()
    expect(fake.handlers.get('nexttrack')).not.toBeNull()
  })

  it('reports position for the lock-screen scrubber', () => {
    render(<Harness position={30} duration={200} rate={1.5} />)
    expect(fake.setPositionState).toHaveBeenCalledWith({
      duration: 200,
      playbackRate: 1.5,
      position: 30,
    })
  })

  it('reports no position until the duration is known', () => {
    render(<Harness duration={Number.NaN} />)
    expect(fake.setPositionState).not.toHaveBeenCalled()
  })

  it('does nothing when the browser has no media session', () => {
    Reflect.deleteProperty(navigator, 'mediaSession')
    expect(() => render(<Harness />)).not.toThrow()
  })
})
