export interface UploadPostOgpParams {
  postId: string
  title: string
  description: string
  postType: 'deck' | 'sanjitsu'
  imageDataUrl?: string | null
  force?: boolean
}

export function buildPostOgpDescription(
  pairLabel: string,
  formatName: string,
  body: string
): string {
  const compactBody = body.replace(/\s+/g, ' ').trim()
  const prefix = pairLabel ? `${pairLabel}（${formatName}）` : formatName
  if (!compactBody) return prefix
  const combined = `${prefix}／${compactBody}`
  return combined.length > 160 ? `${combined.slice(0, 157)}...` : combined
}

export async function uploadPostOgp(params: UploadPostOgpParams): Promise<void> {
  try {
    await fetch('/api/ogp.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        postId: params.postId,
        title: params.title,
        description: params.description,
        postType: params.postType,
        imageDataUrl: params.imageDataUrl ?? '',
        force: Boolean(params.force),
      }),
    })
  } catch {
    // OGP保存APIが未起動の環境ではサイレントにスキップ
  }
}
