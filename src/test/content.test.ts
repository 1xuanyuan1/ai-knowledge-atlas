import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const projectRoot = path.resolve(process.cwd())
const seed = JSON.parse(readFileSync(path.join(projectRoot, '.generated', 'supabase-seed.json'), 'utf8'))

describe('generated knowledge seed', () => {
  it('contains balanced knowledge and question coverage', () => {
    expect(seed.knowledge_points.length).toBeGreaterThanOrEqual(90)
    expect(seed.knowledge_points).toHaveLength(100)
    expect(seed.questions.filter((question: { kind: string }) => question.kind === 'choice')).toHaveLength(100)
    expect(seed.questions.filter((question: { kind: string }) => question.kind === 'interview').length).toBeGreaterThanOrEqual(60)
    for (const trackId of ['agent', 'rag', 'harness']) {
      expect(seed.questions.filter((question: { kind: string; track_id: string }) => question.kind === 'choice' && question.track_id === trackId).length).toBeGreaterThanOrEqual(20)
      expect(seed.questions.filter((question: { kind: string; track_id: string }) => question.kind === 'interview' && question.track_id === trackId).length).toBeGreaterThanOrEqual(20)
    }
  })

  it('assigns every point exactly once and preserves the approved curriculum order', () => {
    expect(seed.learning_stages).toHaveLength(16)
    const stageIds = new Set(seed.learning_stages.map((stage: { id: string }) => stage.id))
    const assignments = seed.knowledge_points.map((point: { stage_id: string }) => point.stage_id)
    expect(assignments.every((stageId: string) => stageIds.has(stageId))).toBe(true)

    for (const trackId of ['agent', 'rag', 'harness']) {
      const points = seed.knowledge_points
        .filter((point: { track_id: string }) => point.track_id === trackId)
        .sort((left: { order_index: number }, right: { order_index: number }) => left.order_index - right.order_index)
      expect(points.map((point: { order_index: number }) => point.order_index)).toEqual(
        Array.from({ length: points.length }, (_, index) => index + 1),
      )
    }

    const rag = seed.knowledge_points
      .filter((point: { track_id: string }) => point.track_id === 'rag')
      .sort((left: { order_index: number }, right: { order_index: number }) => left.order_index - right.order_index)
    expect(rag[0].short_title).toBe('概览')
    expect(rag.slice(0, 6).map((point: { id: string }) => point.id)).toEqual([
      'rag-e1ef9eb35', 'rag-44ff3dced', 'rag-66168990c', 'rag-e7acd9ff2', 'rag-bf365335f', 'rag-0e5abc2ed',
    ])
  })

  it('has valid acyclic prerequisites and objective coverage for every stage', () => {
    const points = seed.knowledge_points as Array<{ id: string; stage_id: string; prerequisite_ids: string[] }>
    const pointIds = new Set(points.map((point) => point.id))
    const choices = seed.questions.filter((question: { kind: string }) => question.kind === 'choice')
    for (const point of points) {
      expect(point.prerequisite_ids.every((id) => pointIds.has(id))).toBe(true)
      expect(choices.some((question: { knowledge_point_ids: string[] }) => question.knowledge_point_ids.includes(point.id))).toBe(true)
    }
    for (const stage of seed.learning_stages as Array<{ id: string }>) {
      const stageIds = new Set(points.filter((point) => point.stage_id === stage.id).map((point) => point.id))
      expect(choices.filter((question: { knowledge_point_ids: string[] }) => question.knowledge_point_ids.some((id) => stageIds.has(id))).length).toBeGreaterThanOrEqual(3)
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
