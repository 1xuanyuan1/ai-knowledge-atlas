export function assetPath(fileName: string) {
  return `${import.meta.env.BASE_URL}assets/generated/${fileName}`
}

export const trackArt = {
  agent: assetPath('agent-card-v2.png'),
  rag: assetPath('rag-card-v2.png'),
  harness: assetPath('harness-card-v2.png'),
} as const
