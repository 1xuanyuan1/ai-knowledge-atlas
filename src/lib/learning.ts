import type { AssessmentAttempt, ChoiceQuestion, KnowledgePoint, LearningStage, TrackId, UserProgress } from '../types'

export function completedPointIds(progress: UserProgress[]): Set<string> {
  return new Set(progress.filter((item) => Boolean(item.completedAt)).map((item) => item.knowledgePointId))
}

export function bestAssessmentScore(
  attempts: AssessmentAttempt[],
  scope: 'stage' | 'track',
  id: string,
): number {
  const matching = attempts.filter((attempt) =>
    attempt.scope === scope && (scope === 'stage' ? attempt.stageId === id : attempt.trackId === id),
  )
  return matching.length ? Math.max(...matching.map((attempt) => attempt.score)) : 0
}

export function hasPassedAssessment(attempts: AssessmentAttempt[], scope: 'stage' | 'track', id: string): boolean {
  return attempts.some((attempt) =>
    attempt.scope === scope && attempt.passed && (scope === 'stage' ? attempt.stageId === id : attempt.trackId === id),
  )
}

export function assessmentPassed(score: number, threshold: number): boolean {
  return score >= threshold
}

export function orderedStages(stages: LearningStage[], trackId?: TrackId): LearningStage[] {
  return stages
    .filter((stage) => !trackId || stage.trackId === trackId)
    .sort((left, right) => left.order - right.order)
}

export function orderedPoints(points: KnowledgePoint[], trackId?: TrackId): KnowledgePoint[] {
  const trackOrder: Record<TrackId, number> = { agent: 1, rag: 2, harness: 3 }
  return points
    .filter((point) => !trackId || point.trackId === trackId)
    .sort((left, right) => trackOrder[left.trackId] - trackOrder[right.trackId] || left.orderIndex - right.orderIndex)
}

export function isStageUnlocked(stage: LearningStage, stages: LearningStage[], attempts: AssessmentAttempt[]): boolean {
  const siblings = orderedStages(stages, stage.trackId)
  const index = siblings.findIndex((candidate) => candidate.id === stage.id)
  return index <= 0 || hasPassedAssessment(attempts, 'stage', siblings[index - 1].id)
}

export function isKnowledgeUnlocked(
  point: KnowledgePoint,
  points: KnowledgePoint[],
  stages: LearningStage[],
  progress: UserProgress[],
  attempts: AssessmentAttempt[],
): boolean {
  const stage = stages.find((candidate) => candidate.id === point.stageId)
  if (!stage || !isStageUnlocked(stage, stages, attempts)) return false
  const completed = completedPointIds(progress)
  return point.prerequisiteIds.every((id) => completed.has(id))
}

export function isStageQuizUnlocked(stageId: string, points: KnowledgePoint[], progress: UserProgress[]): boolean {
  const stagePoints = points.filter((point) => point.stageId === stageId)
  const completed = completedPointIds(progress)
  return stagePoints.length > 0 && stagePoints.every((point) => completed.has(point.id))
}

export function isTrackExamUnlocked(
  trackId: TrackId,
  stages: LearningStage[],
  attempts: AssessmentAttempt[],
): boolean {
  const trackStages = orderedStages(stages, trackId)
  return trackStages.length > 0 && trackStages.every((stage) => hasPassedAssessment(attempts, 'stage', stage.id))
}

export function getTrackCompletion(trackId: TrackId, points: KnowledgePoint[], progress: UserProgress[]) {
  const trackPoints = points.filter((point) => point.trackId === trackId)
  const completed = completedPointIds(progress)
  const completedCount = trackPoints.filter((point) => completed.has(point.id)).length
  return {
    completedCount,
    totalCount: trackPoints.length,
    percentage: trackPoints.length ? Math.round((completedCount / trackPoints.length) * 100) : 0,
  }
}

export function nextLearningPoint(
  trackId: TrackId,
  points: KnowledgePoint[],
  stages: LearningStage[],
  progress: UserProgress[],
  attempts: AssessmentAttempt[],
): KnowledgePoint | null {
  return orderedPoints(points, trackId).find((point) =>
    !completedPointIds(progress).has(point.id) && isKnowledgeUnlocked(point, points, stages, progress, attempts),
  ) ?? null
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

export function selectStageQuestions(
  questions: ChoiceQuestion[],
  points: KnowledgePoint[],
  stageId: string,
  count = 3,
  random: () => number = Math.random,
): ChoiceQuestion[] {
  const pointIds = new Set(points.filter((point) => point.stageId === stageId).map((point) => point.id))
  const eligible = questions.filter((question) => question.knowledgePointIds.some((id) => pointIds.has(id)))
  return shuffled(eligible, random).slice(0, count)
}

export function selectTrackQuestions(
  questions: ChoiceQuestion[],
  points: KnowledgePoint[],
  stages: LearningStage[],
  trackId: TrackId,
  perStage = 3,
  random: () => number = Math.random,
): ChoiceQuestion[] {
  const used = new Set<string>()
  return orderedStages(stages, trackId).flatMap((stage) => {
    const selected = selectStageQuestions(
      questions.filter((question) => !used.has(question.id)),
      points,
      stage.id,
      perStage,
      random,
    )
    selected.forEach((question) => used.add(question.id))
    return selected
  })
}
