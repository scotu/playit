import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Player from './Player'
import { installMediaSession, uninstallMediaSession } from '../test/mediaSession'
import { MEDIA_ERROR } from '../media/mediaError'
import type { ResolvedMedia } from '../sources/types'

const MEDIA: ResolvedMedia = {
  streamUrl: 'https://drive.usercontent.google.com/download?id=abc&export=download&confirm=t',
  adapterId: 'google-drive-proxy',
  sourceUrl: 'https://drive.google.com/file/d/abc/view',
  kind: 'unknown',
}

function renderPlayer() {
  return render(
    <MemoryRouter>
      <Player media={MEDIA} />
    </MemoryRouter>,
  )
}

function video(): HTMLVideoElement {
  return screen.getByTestId('media-element') as HTMLVideoElement
}

function define(element: HTMLElement, prop: string, value: unknown) {
  Object.defineProperty(element, prop, { value, configurable: true, writable: true })
}

function emit(element: HTMLElement, type: string) {
  act(() => {
    element.dispatchEvent(new Event(type))
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  uninstallMediaSession()
})

describe('Player', () => {
  it('points the media element at the resolved stream url', () => {
    renderPlayer()
    expect(video()).toHaveAttribute('src', MEDIA.streamUrl)
  })

  it('never sets crossorigin, which the anonymous drive endpoint rejects', () => {
    renderPlayer()
    expect(video()).not.toHaveAttribute('crossorigin')
  })

  it('shows the audio stage when the stream has no video track', () => {
    renderPlayer()
    define(video(), 'readyState', 1)
    define(video(), 'videoWidth', 0)
    define(video(), 'duration', 200)
    emit(video(), 'loadedmetadata')

    expect(screen.getByTestId('audio-stage')).toBeInTheDocument()
  })

  it('does not show the audio stage for a video stream', () => {
    renderPlayer()
    define(video(), 'readyState', 1)
    define(video(), 'videoWidth', 1280)
    define(video(), 'duration', 200)
    emit(video(), 'loadedmetadata')

    expect(screen.queryByTestId('audio-stage')).not.toBeInTheDocument()
  })

  it('replaces the controls with an actionable error stage on failure', () => {
    renderPlayer()
    define(video(), 'error', { code: MEDIA_ERROR.SRC_NOT_SUPPORTED })
    emit(video(), 'error')

    expect(screen.getByTestId('error-stage')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/anyone with the link/i)
    expect(screen.getByRole('link', { name: /open in google drive/i })).toHaveAttribute(
      'href',
      MEDIA.sourceUrl,
    )
  })

  it('exposes a working play control', () => {
    renderPlayer()
    define(video(), 'paused', true)
    act(() => {
      screen.getByRole('button', { name: 'Play' }).click()
    })
    expect(video().play).toHaveBeenCalled()
  })

  it('shows a download control only when a download url is given', () => {
    const { rerender } = render(
      <MemoryRouter>
        <Player media={MEDIA} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: /download/i })).not.toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <Player media={MEDIA} downloadUrl="https://proxy.test/d/abc" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: /download/i })).toHaveAttribute(
      'href',
      'https://proxy.test/d/abc',
    )
  })

  it('shows no skip controls outside a playlist', () => {
    renderPlayer()
    expect(screen.queryByRole('button', { name: /next track/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /previous track/i })).not.toBeInTheDocument()
  })

  it('skips to the next and previous track from the control bar', () => {
    const onNext = vi.fn()
    const onPrev = vi.fn()
    render(
      <MemoryRouter>
        <Player
          media={MEDIA}
          queue={{ onNext, onPrev, hasNext: true, hasPrev: true }}
        />
      </MemoryRouter>,
    )

    act(() => {
      screen.getByRole('button', { name: /next track/i }).click()
    })
    act(() => {
      screen.getByRole('button', { name: /previous track/i }).click()
    })

    expect(onNext).toHaveBeenCalledOnce()
    expect(onPrev).toHaveBeenCalledOnce()
  })

  it('disables the skip controls at the ends of the queue', () => {
    const noop = vi.fn()
    render(
      <MemoryRouter>
        <Player
          media={MEDIA}
          queue={{ onNext: noop, onPrev: noop, hasNext: false, hasPrev: false }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('button', { name: /next track/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /previous track/i })).toBeDisabled()
  })

  it('publishes the file name to the lock screen as title and artist', () => {
    const session = installMediaSession()
    render(
      <MemoryRouter>
        <Player media={{ ...MEDIA, title: '04 - Nils Frahm - Says.mp3' }} />
      </MemoryRouter>,
    )

    expect(session.metadata?.title).toBe('Says')
    expect(session.metadata?.artist).toBe('Nils Frahm')
    // Drive has no cover art, so the app icon stands in.
    expect(session.metadata?.artwork?.[0].src).toMatch(/icon-512\.png$/)
  })

  it('lets the lock screen skip tracks when a queue is present', () => {
    const session = installMediaSession()
    const onNext = vi.fn()
    render(
      <MemoryRouter>
        <Player
          media={MEDIA}
          queue={{ onNext, onPrev: vi.fn(), hasNext: true, hasPrev: false }}
        />
      </MemoryRouter>,
    )

    act(() => {
      session.handlers.get('nexttrack')?.({ action: 'nexttrack' })
    })

    expect(onNext).toHaveBeenCalledOnce()
    expect(session.handlers.get('previoustrack')).toBeNull()
  })

  it('shows a loading indicator until the track is ready, and again while it buffers', () => {
    renderPlayer()
    // A fresh track starts loading — this is the gap after auto-advance.
    expect(screen.getByTestId('loading-overlay')).toBeInTheDocument()

    define(video(), 'readyState', 1)
    define(video(), 'duration', 200)
    emit(video(), 'loadedmetadata')
    expect(screen.queryByTestId('loading-overlay')).not.toBeInTheDocument()

    // Seeking ahead of the buffer: the wait is now visible rather than silent.
    emit(video(), 'seeking')
    expect(screen.getByTestId('loading-overlay')).toBeInTheDocument()

    emit(video(), 'seeked')
    expect(screen.queryByTestId('loading-overlay')).not.toBeInTheDocument()
  })

  it('does not show the loading indicator over the error stage', () => {
    renderPlayer()
    define(video(), 'error', { code: MEDIA_ERROR.SRC_NOT_SUPPORTED })
    emit(video(), 'error')

    expect(screen.queryByTestId('loading-overlay')).not.toBeInTheDocument()
  })

  it('keeps the controls on screen for music, however long it plays', () => {
    vi.useFakeTimers()
    try {
      renderPlayer()
      define(video(), 'readyState', 1)
      define(video(), 'videoWidth', 0)
      define(video(), 'duration', 200)
      emit(video(), 'loadedmetadata')
      emit(video(), 'play')

      act(() => {
        vi.advanceTimersByTime(10_000)
      })
      expect(screen.getByTestId('player')).not.toHaveAttribute('data-idle')
    } finally {
      vi.useRealTimers()
    }
  })

  it('still fades the controls over video', () => {
    vi.useFakeTimers()
    try {
      renderPlayer()
      define(video(), 'readyState', 1)
      define(video(), 'videoWidth', 1280)
      define(video(), 'duration', 200)
      emit(video(), 'loadedmetadata')
      emit(video(), 'play')

      act(() => {
        vi.advanceTimersByTime(10_000)
      })
      expect(screen.getByTestId('player')).toHaveAttribute('data-idle', 'true')
    } finally {
      vi.useRealTimers()
    }
  })

  it('advances via onEnded when the track finishes', () => {
    const onEnded = vi.fn()
    render(
      <MemoryRouter>
        <Player media={MEDIA} onEnded={onEnded} />
      </MemoryRouter>,
    )
    emit(video(), 'ended')
    expect(onEnded).toHaveBeenCalledOnce()
  })
})
