import { describe, expect, it } from 'vitest'
import type { AssessmentAttempt, ChoiceQuestion, KnowledgePoint, LearningStage, UserProgress } from '../types'
import {
  assessmentPassed,
  bestAssessmentScore,
  isKnowledgeUnlocked,
  isStageQuizUnlocked,
  isTrackExamUnlocked,
  selectStageQuestions,
  selectTrackQuestions,
} from './learning'

const stages: LearningStage[] = [1, 2].map((order) => ({
  id: `agent-a${order}`,
  trackId: 'agent',
  title: `A${order} 阶段`,
  intro: '导语',
  description: '说明',
  objectives: [],
  order,
  quizQuestionCount: 3,
  passPercentage: 60,
  estimatedMinutes: 30,
}))

const points: KnowledgePoint[] = Array.from({ length: 6 }, (_, index) => ({
  id: `p-${index + 1}`,
  slug: `p-${index + 1}`,
  trackId: 'agent',
  title: `知识 ${index + 1}`,
  shortTitle: `知识 ${index + 1}`,
  stageId: index < 3 ? 'agent-a1' : 'agent-a2',
  orderIndex: index + 1,
  prerequisiteIds: index ? [`p-${index}`] : [],
  summary: '摘要',
  difficulty: 'beginner',
  tags: [], keyPoints: [], sourceRefs: [], relatedIds: [],
}))

const questions: ChoiceQuestion[] = points.map((point) => ({
  id: `q-${point.id}`,
  trackId: 'agent', kind: 'choice', questionType: 'single', prompt: point.title,
  difficulty: 'beginner', knowledgePointIds: [point.id], options: [{ id: 'a', text: 'A' }],
  correctOptionIds: ['a'], explanation: '解析',
  sourceRef: { documentId: 'd', documentTitle: '文档', section: '章节', sourcePath: 'd.md' },
}))

function progress(ids: string[]): UserProgress[] {
  return ids.map((id) => ({ knowledgePointId: id, status: 'mastered', viewedAt: 'now', completedAt: 'now', updatedAt: 'now' }))
}

function attempt(stageId: string, score: number, passed = true): AssessmentAttempt {
  return { id: `${stageId}-${score}`, scope: 'stage', stageId, trackId: 'agent', questionIds: [], score, passed, createdAt: 'now' }
}

describe('guided learning progression', () => {
  it('unlocks one lesson at a time and requires the previous stage assessment', () => {
    expect(isKnowledgeUnlocked(points[0], points, stages, [], [])).toBe(true)
    expect(isKnowledgeUnlocked(points[1], points, stages, [], [])).toBe(false)
    expect(isKnowledgeUnlocked(points[1], points, stages, progress(['p-1']), [])).toBe(true)
    expect(isKnowledgeUnlocked(points[3], points, stages, progress(['p-1', 'p-2', 'p-3']), [])).toBe(false)
    expect(isKnowledgeUnlocked(points[3], points, stages, progress(['p-1', 'p-2', 'p-3']), [attempt('agent-a1', 67)])).toBe(true)
  })

  it('unlocks assessments at the documented boundaries and keeps best retake score', () => {
    expect(isStageQuizUnlocked('agent-a1', points, progress(['p-1', 'p-2']))).toBe(false)
    expect(isStageQuizUnlocked('agent-a1', points, progress(['p-1', 'p-2', 'p-3']))).toBe(true)
    expect(assessmentPassed(59, 60)).toBe(false)
    expect(assessmentPassed(60, 60)).toBe(true)
    expect(assessmentPassed(79, 80)).toBe(false)
    expect(assessmentPassed(80, 80)).toBe(true)
    const attempts = [attempt('agent-a1', 67), attempt('agent-a1', 34, false), attempt('agent-a2', 100)]
    expect(bestAssessmentScore(attempts, 'stage', 'agent-a1')).toBe(67)
    expect(isTrackExamUnlocked('agent', stages, attempts)).toBe(true)
  })

  it('selects unique stage questions and three questions from every track stage', () => {
    const stageQuestions = selectStageQuestions(questions, points, 'agent-a1', 3, () => 0.5)
    expect(stageQuestions).toHaveLength(3)
    expect(new Set(stageQuestions.map((question) => question.id)).size).toBe(3)
    expect(stageQuestions.every((question) => ['p-1', 'p-2', 'p-3'].includes(question.knowledgePointIds[0]))).toBe(true)
    const trackQuestions = selectTrackQuestions(questions, points, stages, 'agent', 3, () => 0.5)
    expect(trackQuestions).toHaveLength(6)
    expect(new Set(trackQuestions.map((question) => question.id)).size).toBe(6)
    expect(stages.map((stage) => trackQuestions.filter((question) => points.find((point) => point.id === question.knowledgePointIds[0])?.stageId === stage.id).length)).toEqual([3, 3])
  })
})
