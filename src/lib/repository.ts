import type {
  ChoiceQuestion,
  AssessmentAttempt,
  InterviewQuestion,
  KnowledgePoint,
  LearningStage,
  PracticeSession,
  Question,
  QuestionStat,
  SourceReference,
  Track,
  TrackId,
  UserProgress,
} from '../types'
import { ensureAnonymousUser, supabase } from './supabase'

function requireClient() {
  if (!supabase) throw new Error('Supabase 尚未配置。')
  return supabase
}

function mapTrack(row: Record<string, unknown>): Track {
  return {
    id: row.id as TrackId,
    name: String(row.name),
    englishName: String(row.english_name),
    description: String(row.description),
    color: String(row.color),
    icon: String(row.icon),
    order: Number(row.order_index),
  }
}

function mapKnowledgePoint(row: Record<string, unknown>): KnowledgePoint {
  return {
    id: String(row.id),
    slug: String(row.slug),
    trackId: row.track_id as TrackId,
    title: String(row.title),
    shortTitle: String(row.short_title ?? row.title),
    stageId: String(row.stage_id ?? ''),
    orderIndex: Number(row.order_index ?? 0),
    prerequisiteIds: (row.prerequisite_ids as string[]) ?? [],
    summary: String(row.summary),
    difficulty: row.difficulty as KnowledgePoint['difficulty'],
    tags: (row.tags as string[]) ?? [],
    keyPoints: (row.key_points as string[]) ?? [],
    sourceRefs: (row.source_refs as SourceReference[]) ?? [],
    relatedIds: (row.related_ids as string[]) ?? [],
    articleMarkdown: row.article_markdown ? String(row.article_markdown) : undefined,
  }
}

function mapLearningStage(row: Record<string, unknown>): LearningStage {
  return {
    id: String(row.id),
    trackId: row.track_id as TrackId,
    title: String(row.title),
    intro: String(row.intro),
    description: String(row.description),
    objectives: (row.objectives as string[]) ?? [],
    order: Number(row.order_index),
    quizQuestionCount: Number(row.quiz_question_count),
    passPercentage: Number(row.pass_percentage),
    estimatedMinutes: Number(row.estimated_minutes),
  }
}

function mapQuestion(row: Record<string, unknown>): Question {
  const base = {
    id: String(row.id),
    trackId: row.track_id as TrackId,
    prompt: String(row.prompt),
    difficulty: row.difficulty as Question['difficulty'],
    knowledgePointIds: (row.knowledge_point_ids as string[]) ?? [],
    sourceRef: row.source_ref as SourceReference,
  }

  if (row.kind === 'choice') {
    return {
      ...base,
      kind: 'choice',
      questionType: row.question_type as ChoiceQuestion['questionType'],
      options: (row.options as ChoiceQuestion['options']) ?? [],
      correctOptionIds: (row.correct_option_ids as string[]) ?? [],
      explanation: String(row.explanation ?? ''),
    }
  }

  return {
    ...base,
    kind: 'interview',
    referenceAnswer: String(row.reference_answer ?? ''),
    keyPointGroups: (row.key_point_groups as InterviewQuestion['keyPointGroups']) ?? [],
  }
}

export async function fetchTracks(): Promise<Track[]> {
  const client = requireClient()
  const { data, error } = await client.from('tracks').select('*').order('order_index')
  if (error) throw error
  return (data ?? []).map((row) => mapTrack(row))
}

export async function fetchKnowledgePoints(): Promise<KnowledgePoint[]> {
  const client = requireClient()
  const { data, error } = await client
    .from('knowledge_points')
    .select('id, slug, track_id, title, short_title, stage_id, order_index, prerequisite_ids, summary, difficulty, tags, key_points, source_refs, related_ids')
    .order('order_index')
  if (error) throw error
  const trackOrder: Record<TrackId, number> = { agent: 1, rag: 2, harness: 3 }
  return (data ?? []).map((row) => mapKnowledgePoint(row)).sort((left, right) =>
    trackOrder[left.trackId] - trackOrder[right.trackId] || left.orderIndex - right.orderIndex,
  )
}

export async function fetchLearningStages(trackId?: TrackId): Promise<LearningStage[]> {
  const client = requireClient()
  let query = client.from('learning_stages').select('*').order('order_index')
  if (trackId) query = query.eq('track_id', trackId)
  const { data, error } = await query
  if (error) throw error
  const trackOrder: Record<TrackId, number> = { agent: 1, rag: 2, harness: 3 }
  return (data ?? []).map((row) => mapLearningStage(row)).sort((left, right) =>
    trackOrder[left.trackId] - trackOrder[right.trackId] || left.order - right.order,
  )
}

export async function fetchKnowledgePoint(slug: string): Promise<KnowledgePoint | null> {
  const client = requireClient()
  const { data, error } = await client.from('knowledge_points').select('*').eq('slug', slug).maybeSingle()
  if (error) throw error
  return data ? mapKnowledgePoint(data) : null
}

export async function fetchQuestions(filters: {
  kind: Question['kind']
  trackId?: TrackId
  difficulty?: Question['difficulty']
}): Promise<Question[]> {
  const client = requireClient()
  let query = client.from('questions').select('*').eq('kind', filters.kind).limit(500)
  if (filters.trackId) query = query.eq('track_id', filters.trackId)
  if (filters.difficulty) query = query.eq('difficulty', filters.difficulty)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []).map((row) => mapQuestion(row))
}

export async function fetchQuestionsByIds(ids: string[]): Promise<Question[]> {
  if (!ids.length) return []
  const client = requireClient()
  const { data, error } = await client.from('questions').select('*').in('id', ids)
  if (error) throw error
  return (data ?? []).map((row) => mapQuestion(row))
}

export async function fetchProgress(): Promise<UserProgress[]> {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const { data, error } = await client.from('user_progress').select('*').eq('user_id', user.id)
  if (error) throw error
  return (data ?? []).map((row) => ({
    knowledgePointId: row.knowledge_point_id,
    status: row.status,
    viewedAt: row.viewed_at,
    completedAt: row.completed_at ?? null,
    updatedAt: row.updated_at,
  }))
}

export async function completeKnowledgePoint(knowledgePointId: string) {
  const client = requireClient()
  await ensureAnonymousUser()
  const { data, error } = await client.rpc('complete_knowledge_point', { p_knowledge_point_id: knowledgePointId })
  if (error) throw error
  return data
}

export async function fetchAssessmentAttempts(): Promise<AssessmentAttempt[]> {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const { data, error } = await client
    .from('assessment_attempts')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => ({
    id: row.id,
    scope: row.scope_type,
    stageId: row.stage_id,
    trackId: row.track_id,
    questionIds: row.question_ids ?? [],
    score: row.score,
    passed: row.passed,
    createdAt: row.created_at,
  }))
}

export async function saveAssessmentAttempt(input: Omit<AssessmentAttempt, 'id' | 'createdAt'>) {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const { error } = await client.from('assessment_attempts').insert({
    user_id: user.id,
    scope_type: input.scope,
    stage_id: input.stageId,
    track_id: input.trackId,
    question_ids: input.questionIds,
    score: input.score,
    passed: input.passed,
  })
  if (error) throw error
}

export async function markKnowledgeViewed(knowledgePointId: string) {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const now = new Date().toISOString()
  const { error } = await client.from('user_progress').upsert(
    {
      user_id: user.id,
      knowledge_point_id: knowledgePointId,
      status: 'viewed',
      viewed_at: now,
      updated_at: now,
    },
    { onConflict: 'user_id,knowledge_point_id', ignoreDuplicates: true },
  )
  if (error) throw error
}

export async function fetchQuestionStats(): Promise<QuestionStat[]> {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const { data, error } = await client.from('question_stats').select('*').eq('user_id', user.id)
  if (error) throw error
  return (data ?? []).map((row) => ({
    questionId: row.question_id,
    attempts: row.attempts,
    correctCount: row.correct_count,
    bestScore: row.best_score,
    lastScore: row.last_score,
    isWrong: row.is_wrong,
    lastAnswer: row.last_answer,
    updatedAt: row.updated_at,
  }))
}

export async function saveAttempt(input: {
  question: Question
  score: number
  selectedOptionIds?: string[]
  writtenAnswer?: string
  missingPoints?: string[]
}) {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const answerText = input.writtenAnswer ?? input.selectedOptionIds?.join(',') ?? ''
  const isCorrect = input.score >= 80

  const { error: attemptError } = await client.from('question_attempts').insert({
    user_id: user.id,
    question_id: input.question.id,
    selected_option_ids: input.selectedOptionIds ?? [],
    written_answer: input.writtenAnswer ?? null,
    score: input.score,
    is_correct: isCorrect,
    missing_points: input.missingPoints ?? [],
  })
  if (attemptError) throw attemptError

  const { data: existing, error: existingError } = await client
    .from('question_stats')
    .select('*')
    .eq('user_id', user.id)
    .eq('question_id', input.question.id)
    .maybeSingle()
  if (existingError) throw existingError

  const { error: statsError } = await client.from('question_stats').upsert(
    {
      user_id: user.id,
      question_id: input.question.id,
      attempts: (existing?.attempts ?? 0) + 1,
      correct_count: (existing?.correct_count ?? 0) + (isCorrect ? 1 : 0),
      best_score: Math.max(existing?.best_score ?? 0, input.score),
      last_score: input.score,
      is_wrong: !isCorrect,
      last_answer: answerText,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,question_id' },
  )
  if (statsError) throw statsError

  const bestScore = Math.max(existing?.best_score ?? 0, input.score)
  const status = bestScore >= 80 ? 'mastered' : bestScore >= 50 ? 'review' : 'viewed'
  if (input.question.knowledgePointIds.length) {
    const now = new Date().toISOString()
    const { error: progressError } = await client.from('user_progress').upsert(
      input.question.knowledgePointIds.map((knowledgePointId) => ({
        user_id: user.id,
        knowledge_point_id: knowledgePointId,
        status,
        viewed_at: now,
        updated_at: now,
      })),
      { onConflict: 'user_id,knowledge_point_id' },
    )
    if (progressError) throw progressError
  }
}

export async function fetchPracticeSessions(): Promise<PracticeSession[]> {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const { data, error } = await client
    .from('practice_sessions')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(12)
  if (error) throw error
  return (data ?? []).map((row) => ({
    id: row.id,
    mode: row.mode,
    trackId: row.track_id,
    questionCount: row.question_count,
    score: row.score,
    createdAt: row.created_at,
  }))
}

export async function savePracticeSession(input: Omit<PracticeSession, 'id' | 'createdAt'>) {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const { error } = await client.from('practice_sessions').insert({
    user_id: user.id,
    mode: input.mode,
    track_id: input.trackId,
    question_count: input.questionCount,
    score: input.score,
  })
  if (error) throw error
}

export async function clearLearningData() {
  const client = requireClient()
  const user = await ensureAnonymousUser()
  const tables = ['question_attempts', 'question_stats', 'practice_sessions', 'assessment_attempts', 'user_progress'] as const
  for (const table of tables) {
    const { error } = await client.from(table).delete().eq('user_id', user.id)
    if (error) throw error
  }
}
