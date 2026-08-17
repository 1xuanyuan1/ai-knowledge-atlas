export type TrackId = 'agent' | 'rag' | 'harness'
export type Difficulty = 'beginner' | 'intermediate' | 'advanced'
export type MasteryStatus = 'viewed' | 'review' | 'mastered'

export interface Track {
  id: TrackId
  name: string
  englishName: string
  description: string
  color: string
  icon: string
  order: number
}

export interface LearningStage {
  id: string
  trackId: TrackId
  title: string
  intro: string
  description: string
  objectives: string[]
  order: number
  quizQuestionCount: number
  passPercentage: number
  estimatedMinutes: number
}

export interface SourceReference {
  documentId: string
  documentTitle: string
  section: string
  sourcePath: string
}

export interface KnowledgePoint {
  id: string
  slug: string
  trackId: TrackId
  title: string
  shortTitle: string
  stageId: string
  orderIndex: number
  prerequisiteIds: string[]
  summary: string
  difficulty: Difficulty
  tags: string[]
  keyPoints: string[]
  sourceRefs: SourceReference[]
  relatedIds: string[]
  articleMarkdown?: string
}

export interface QuestionOption {
  id: string
  text: string
}

interface BaseQuestion {
  id: string
  trackId: TrackId
  prompt: string
  difficulty: Difficulty
  knowledgePointIds: string[]
  sourceRef: SourceReference
}

export interface ChoiceQuestion extends BaseQuestion {
  kind: 'choice'
  questionType: 'single' | 'multiple' | 'boolean'
  options: QuestionOption[]
  correctOptionIds: string[]
  explanation: string
}

export interface KeyPointGroup {
  label: string
  terms: string[]
  weight: number
}

export interface InterviewQuestion extends BaseQuestion {
  kind: 'interview'
  referenceAnswer: string
  keyPointGroups: KeyPointGroup[]
}

export type Question = ChoiceQuestion | InterviewQuestion

export interface UserProgress {
  knowledgePointId: string
  status: MasteryStatus
  viewedAt: string
  completedAt: string | null
  updatedAt: string
}

export type AssessmentScope = 'stage' | 'track'

export interface AssessmentAttempt {
  id: string
  scope: AssessmentScope
  stageId: string | null
  trackId: TrackId
  questionIds: string[]
  score: number
  passed: boolean
  createdAt: string
}

export interface QuestionStat {
  questionId: string
  attempts: number
  correctCount: number
  bestScore: number
  lastScore: number
  isWrong: boolean
  lastAnswer: string | null
  updatedAt: string
}

export interface PracticeSession {
  id: string
  mode: 'choice' | 'interview'
  trackId: TrackId | null
  questionCount: number
  score: number
  createdAt: string
}

export interface InterviewScore {
  score: number
  matched: KeyPointGroup[]
  missing: KeyPointGroup[]
  level: MasteryStatus
}
