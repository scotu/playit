import styles from './AudioStage.module.css'

export interface AudioStageProps {
  /** Cleaned track title, as published to the lock screen. */
  title: string
  artist?: string
  /** The raw file name, shown underneath only when cleaning changed it. */
  fileName?: string
  playing: boolean
}

export default function AudioStage({ title, artist, fileName, playing }: AudioStageProps) {
  const showFileName = fileName !== undefined && fileName !== title

  return (
    <div className={styles.stage} data-testid="audio-stage">
      <div className={`${styles.art} ${playing ? styles.pulsing : ''}`} aria-hidden="true">
        <div className={styles.disc} />
      </div>
      <div className={styles.meta}>
        <p className={styles.title}>{title}</p>
        {artist !== undefined && <p className={styles.artist}>{artist}</p>}
        {showFileName && <p className={styles.fileName}>{fileName}</p>}
      </div>
    </div>
  )
}
