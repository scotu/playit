import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useMediaElement } from '../media/useMediaElement'
import { useMediaSession } from '../media/useMediaSession'
import { describeTrack } from '../media/trackInfo'
import { useIdleChrome } from './useIdleChrome'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'
import ControlBar from './ControlBar'
import type { QueueControls } from './ControlBar'
import AudioStage from './AudioStage'
import ErrorStage from './ErrorStage'
import LoadingOverlay from './LoadingOverlay'
import type { ResolvedMedia } from '../sources/types'
import styles from './Player.module.css'

/** Drive gives us no cover art, so the app icon stands in on the lock screen. */
const APP_ARTWORK: MediaImage[] = [
  { src: `${import.meta.env.BASE_URL}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
]

export interface PlayerProps {
  media: ResolvedMedia
  startAt?: number
  /** 'fullscreen' fills the viewport; 'paned' fills its grid cell (sidebar layout). */
  layout?: 'fullscreen' | 'paned'
  /** Called when the track finishes — used to advance a playlist. */
  onEnded?: () => void
  /** When set, the control bar shows a download control for this file. */
  downloadUrl?: string
  /** When set, the control bar shows a button that opens the playlist (mobile). */
  onTogglePlaylist?: () => void
  /** When set, the control bar shows previous/next track controls. */
  queue?: QueueControls
  /**
   * Layered over the picture but not over the controls — the mobile playlist
   * sheet, which must never bury the transport it was opened from.
   */
  overlay?: ReactNode
}

export default function Player({
  media,
  startAt,
  layout = 'fullscreen',
  onEnded,
  downloadUrl,
  onTogglePlaylist,
  queue,
  overlay,
}: PlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const [pipAvailable] = useState(() => document.pictureInPictureEnabled === true)

  const { state, actions } = useMediaElement(videoRef, {
    src: media.streamUrl,
    startAt,
    adapterId: media.adapterId,
    onEnded,
  })

  const isAudio = state.kind === 'audio'

  // Hiding the controls only makes sense over a picture. Music has nothing to
  // uncover, so its chrome stays put.
  const chromeActive = state.playing && state.status !== 'error' && !isAudio
  const { visible, notifyActivity } = useIdleChrome(chromeActive)

  const onFullscreen = useCallback(() => {
    const shell = shellRef.current
    if (shell === null) return
    if (document.fullscreenElement === null) {
      void shell.requestFullscreen?.().catch(() => {})
    } else {
      void document.exitFullscreen?.().catch(() => {})
    }
  }, [])

  const onPictureInPicture = useCallback(() => {
    const element = videoRef.current
    if (element === null) return
    if (document.pictureInPictureElement === null) {
      void element.requestPictureInPicture?.().catch(() => {})
    } else {
      void document.exitPictureInPicture?.().catch(() => {})
    }
  }, [])

  const track = useMemo(() => describeTrack(media.title), [media.title])
  const artwork = useMemo(
    () => (media.poster === undefined ? APP_ARTWORK : [{ src: media.poster }]),
    [media.poster],
  )

  useMediaSession({
    title: track.title,
    artist: track.artist,
    artwork,
    playing: state.playing,
    position: state.currentTime,
    duration: state.duration,
    rate: state.rate,
    hasPrev: queue?.hasPrev ?? false,
    hasNext: queue?.hasNext ?? false,
    handlers: {
      play: actions.play,
      pause: actions.pause,
      seekTo: actions.seekTo,
      seekBy: actions.seekBy,
      onPrev: queue?.onPrev,
      onNext: queue?.onNext,
    },
  })

  useKeyboardShortcuts({
    actions,
    duration: state.duration,
    volume: state.volume,
    onFullscreen,
    onActivity: notifyActivity,
  })

  const failed = state.status === 'error' && state.problem !== null

  return (
    <div
      ref={shellRef}
      className={`${styles.shell} ${layout === 'paned' ? styles.paned : ''} ${visible ? '' : styles.idle}`}
      onPointerMove={notifyActivity}
      onPointerDown={notifyActivity}
      data-testid="player"
      data-idle={visible ? undefined : 'true'}
    >
      {/*
        A single element serves both audio and video: the anonymous adapter
        cannot tell us which we are getting, so we let the element decide.
        No crossorigin attribute — it would force a preflight Drive fails.
      */}
      <video
        ref={videoRef}
        className={`${styles.video} ${isAudio || failed ? styles.hidden : ''}`}
        src={media.streamUrl}
        poster={media.poster}
        preload="metadata"
        autoPlay
        playsInline
        data-testid="media-element"
        onClick={actions.toggle}
      />

      {isAudio && !failed && (
        <div className={styles.stage}>
          <AudioStage
            title={track.title}
            artist={track.artist}
            fileName={media.title}
            playing={state.playing}
          />
        </div>
      )}

      {!failed && state.status === 'loading' && <LoadingOverlay />}

      {overlay !== undefined && <div className={styles.overlay}>{overlay}</div>}

      {failed && state.problem !== null && (
        <div className={styles.stage}>
          <ErrorStage problem={state.problem} sourceUrl={media.sourceUrl} onRetry={actions.retry} />
        </div>
      )}

      {!failed && (
        <div className={styles.chrome}>
          <ControlBar
            state={state}
            actions={actions}
            onFullscreen={onFullscreen}
            onPictureInPicture={onPictureInPicture}
            canPictureInPicture={pipAvailable && !isAudio}
            downloadUrl={downloadUrl}
            onTogglePlaylist={onTogglePlaylist}
            queue={queue}
          />
        </div>
      )}
    </div>
  )
}
