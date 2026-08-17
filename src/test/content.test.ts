import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const projectRoot = path.resolve(process.cwd())
const seed = JSON.parse(readFileSync(path.join(projectRoot, '.generated', 'supabase-seed.json'), 'utf8'))

describe('generated knowledge seed', () => {
  it('contains balanced knowledge and question coverage', () => {
    expect(seed.knowledge_points.length).toBeGreaterThanOrEqual(90)
    expect(seed.questions.filter((question: { kind: string }) => question.kind === 'choice')).toHaveLength(72)
    expect(seed.questions.filter((question: { kind: string }) => question.kind === 'interview').length).toBeGreaterThanOrEqual(60)
    for (const trackId of ['agent', 'rag', 'harness']) {
      expect(seed.questions.filter((question: { kind: string; track_id: string }) => question.kind === 'choice' && question.track_id === trackId).length).toBeGreaterThanOrEqual(20)
      expect(seed.questions.filter((question: { kind: string; track_id: string }) => question.kind === 'interview' && question.track_id === trackId).length).toBeGreaterThanOrEqual(20)
    }
  })

  it('excludes generic network and Python interview sections', () => {
    const prompts = seed.questions.map((question: { prompt: string }) => question.prompt).join('\n')
    expect(prompts).not.toContain('TCP/IP 五层模型')
    expect(prompts).not.toContain('Python 中的 GIL')
  })

  it('has unique IDs, valid related points and copied local images', () => {
    const ids = seed.knowledge_points.map((point: { id: string }) => point.id)
    expect(new Set(ids).size).toBe(ids.length)
    const idSet = new Set(ids)
    for (const point of seed.knowledge_points as Array<{ related_ids: string[]; article_markdown: string }>) {
      expect(point.related_ids.every((id) => idSet.has(id))).toBe(true)
      const images = [...point.article_markdown.matchAll(/!\[[^\]]*\]\((\.\/content\/[^)]+)\)/g)]
      for (const image of images) {
        const relativePath = image[1].replace('./content/', 'public/content/')
        expect(existsSync(path.join(projectRoot, relativePath))).toBe(true)
      }
    }
  })
})
