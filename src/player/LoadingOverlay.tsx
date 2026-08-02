import { Loader2 } from 'lucide-react'
import styles from './LoadingOverlay.module.css'

/**
 * Shown while the element is buffering — starting a track, or seeking into a
 * stretch that has not downloaded yet. The reveal is delayed in CSS so a seek
 * that resolves quickly never flashes it.
 */
export default function LoadingOverlay() {
  return (
    <div className={styles.overlay} data-testid="loading-overlay">
      <p className={styles.pill} role="status">
        <Loader2 className={styles.spinner} aria-hidden="true" />
        Loading…
      </p>
    </div>
  )
}
