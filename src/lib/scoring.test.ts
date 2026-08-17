import { describe, expect, it } from 'vitest'
import type { ChoiceQuestion, InterviewQuestion } from '../types'
import { normalizeAnswer, scoreChoice, scoreInterview } from './scoring'

const base = {
  id: 'q-1',
  trackId: 'agent' as const,
  prompt: '测试题',
  difficulty: 'beginner' as const,
  knowledgePointIds: ['p-1'],
  sourceRef: { documentId: 'd', documentTitle: '文档', section: '章节', sourcePath: 'doc.md' },
}

describe('answer scoring', () => {
  it('normalizes Chinese and Latin punctuation consistently', () => {
    expect(normalizeAnswer('ReAct（推理 + 行动）')).toBe('react推理行动')
  })

  it('scores multiple choice only when the full set matches', () => {
    const question: ChoiceQuestion = {
      ...base,
      kind: 'choice',
      questionType: 'multiple',
      options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }],
      correctOptionIds: ['a', 'b'],
      explanation: '解析',
    }
    expect(scoreChoice(question, ['b', 'a'])).toEqual({ correct: true, score: 100 })
    expect(scoreChoice(question, ['a'])).toEqual({ correct: false, score: 0 })
  })

  it('matches interview synonyms and returns missing concepts', () => {
    const question: InterviewQuestion = {
      ...base,
      kind: 'interview',
      referenceAnswer: '参考答案',
      keyPointGroups: [
        { label: '记忆系统', terms: ['记忆', 'Memory'], weight: 1 },
        { label: '工具调用', terms: ['工具调用', 'Tool Calling'], weight: 1 },
        { label: '规划模块', terms: ['规划', 'Planning'], weight: 1 },
      ],
    }
    const result = scoreInterview(question, 'Agent 需要 Memory 和 tool-calling，也要考虑错误恢复。')
    expect(result.score).toBe(67)
    expect(result.matched.map((group) => group.label)).toEqual(['记忆系统', '工具调用'])
    expect(result.missing.map((group) => group.label)).toEqual(['规划模块'])
    expect(result.level).toBe('review')
  })
})
