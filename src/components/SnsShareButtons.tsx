interface SnsShareButtonsProps {
  url: string
  text: string
  onShare?: () => void
  shareDisabled?: boolean
  shareLabel?: string
}

/** Xでの共有アイコンリンクと一般的な共有アイコンボタンを描画する。 */
export function SnsShareButtons({
  url,
  text,
  onShare,
  shareDisabled = false,
  shareLabel = '共有',
}: SnsShareButtonsProps) {
  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`

  return (
    <>
      <a
        href={xIntentUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-sm btn-icon"
        aria-label="Xで共有"
        title="Xで共有"
      >
        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      </a>
      {onShare && (
        <button
          type="button"
          className="btn btn-sm btn-icon"
          onClick={onShare}
          disabled={shareDisabled}
          aria-label={shareLabel}
          title={shareLabel}
        >
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
        </button>
      )}
    </>
  )
}
