import { vi } from 'vitest'

export interface FakeMediaSession {
  metadata: FakeMetadata | null
  playbackState: string
  setActionHandler: (action: string, handler: MediaSessionActionHandler | null) => void
  setPositionState: ReturnType<typeof vi.fn>
  /** Every handler registered so far, so tests can fire an OS action. */
  handlers: Map<string, MediaSessionActionHandler | null>
}

export class FakeMetadata {
  title?: string
  artist?: string
  artwork?: MediaImage[]
  constructor(init: { title?: string; artist?: string; artwork?: MediaImage[] }) {
    Object.assign(this, init)
  }
}

/**
 * jsdom implements no Media Session API. Installs an observable stand-in on
 * `navigator` for the duration of a test; pair with `vi.unstubAllGlobals()`.
 */
export function installMediaSession(): FakeMediaSession {
  const handlers = new Map<string, MediaSessionActionHandler | null>()
  const fake: FakeMediaSession = {
    metadata: null,
    playbackState: 'none',
    setActionHandler: (action, handler) => handlers.set(action, handler),
    setPositionState: vi.fn(),
    handlers,
  }
  Object.defineProperty(navigator, 'mediaSession', { value: fake, configurable: true })
  vi.stubGlobal('MediaMetadata', FakeMetadata)
  return fake
}

export function uninstallMediaSession() {
  Reflect.deleteProperty(navigator, 'mediaSession')
}
