import { ArrowLeft, ArrowRight, Award, Check, FileQuestion, LockKeyhole, RotateCcw, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/States'
import { useAsync } from '../lib/hooks'
import {
  bestAssessmentScore,
  assessmentPassed,
  isStageQuizUnlocked,
  isTrackExamUnlocked,
  orderedStages,
  selectStageQuestions,
  selectTrackQuestions,
} from '../lib/learning'
import {
  fetchAssessmentAttempts,
  fetchKnowledgePoints,
  fetchLearningStages,
  fetchProgress,
  fetchQuestions,
  fetchTracks,
  saveAssessmentAttempt,
} from '../lib/repository'
import { scoreChoice } from '../lib/scoring'
import type { ChoiceQuestion, TrackId } from '../types'

type Phase = 'intro' | 'question' | 'saving' | 'result'

export function AssessmentPage({ scope }: { scope: 'stage' | 'track' }) {
  const params = useParams()
  const targetId = scope === 'stage' ? params.stageId ?? '' : params.trackId ?? ''
  const state = useAsync(async () => {
    const [tracks, stages, points, progress, attempts] = await Promise.all([
      fetchTracks(), fetchLearningStages(), fetchKnowledgePoints(), fetchProgress(), fetchAssessmentAttempts(),
    ])
    const stage = scope === 'stage' ? stages.find((candidate) => candidate.id === targetId) : undefined
    const trackId = (scope === 'stage' ? stage?.trackId : targetId) as TrackId | undefined
    const track = tracks.find((candidate) => candidate.id === trackId)
    if (!track || (scope === 'stage' && !stage)) throw new Error('没有找到这场考试。')
    return { tracks, stages, points, progress, attempts, stage, track, trackId: track.id }
  }, [scope, targetId])
  const [phase, setPhase] = useState<Phase>('intro')
  const [questions, setQuestions] = useState<ChoiceQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [answers, setAnswers] = useState<Record<string, string[]>>({})
  const [result, setResult] = useState<{ score: number; passed: boolean; wrong: ChoiceQuestion[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const current = questions[index]
  const pageTitle = scope === 'stage' ? state.data?.stage?.title : `${state.data?.track.englishName ?? ''} 方向大考`
  const threshold = scope === 'stage' ? state.data?.stage?.passPercentage ?? 60 : 80
  const bestScore = useMemo(() => state.data ? bestAssessmentScore(state.data.attempts, scope, targetId) : 0, [scope, state.data, targetId])

  if (state.loading) return <LoadingState label="正在核对考试资格…" />
  if (state.error || !state.data) return <ErrorState message={state.error ?? '考试加载失败。'} />

  const { stages, points, progress, attempts, stage, track, trackId } = state.data
  const unlocked = scope === 'stage'
    ? isStageQuizUnlocked(stage!.id, points, progress)
    : isTrackExamUnlocked(trackId, stages, attempts)

  async function startExam() {
    setError(null)
    try {
      const available = await fetchQuestions({ kind: 'choice', trackId }) as ChoiceQuestion[]
      const chosen = scope === 'stage'
        ? selectStageQuestions(available, points, stage!.id, stage!.quizQuestionCount)
        : selectTrackQuestions(available, points, stages, trackId, 3)
      const expected = scope === 'stage' ? stage!.quizQuestionCount : orderedStages(stages, trackId).length * 3
      if (chosen.length !== expected) throw new Error(`题库覆盖不足：需要 ${expected} 题，实际只有 ${chosen.length} 题。`)
      setQuestions(chosen.map((question) => ({ ...question, options: [...question.options].sort(() => Math.random() - 0.5) })))
      setAnswers({})
      setSelected([])
      setIndex(0)
      setResult(null)
      setPhase('question')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  function toggleOption(optionId: string) {
    if (!current) return
    if (current.questionType === 'multiple') {
      setSelected((value) => value.includes(optionId) ? value.filter((id) => id !== optionId) : [...value, optionId])
    } else setSelected([optionId])
  }

  async function nextOrSubmit() {
    if (!current || !selected.length) return
    const nextAnswers = { ...answers, [current.id]: selected }
    setAnswers(nextAnswers)
    if (index < questions.length - 1) {
      setIndex((value) => value + 1)
      setSelected([])
      return
    }
    setPhase('saving')
    const correctCount = questions.filter((question) => scoreChoice(question, nextAnswers[question.id] ?? []).correct).length
    const score = Math.round((correctCount / questions.length) * 100)
    const passed = assessmentPassed(score, threshold)
    const wrong = questions.filter((question) => !scoreChoice(question, nextAnswers[question.id] ?? []).correct)
    try {
      await saveAssessmentAttempt({
        scope,
        stageId: scope === 'stage' ? stage!.id : null,
        trackId,
        questionIds: questions.map((question) => question.id),
        score,
        passed,
      })
      setResult({ score, passed, wrong })
      setPhase('result')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setPhase('question')
    }
  }

  const returnPath = `/learn/${trackId}`
  if (!unlocked) {
    return (
      <div className="page assessment-page">
        <Link className="back-link" to={returnPath}><ArrowLeft /> 返回学习路线</Link>
        <section className="assessment-lock paper-panel"><LockKeyhole /><h1>{pageTitle}尚未解锁</h1><p>{scope === 'stage' ? '完成本阶段全部知识点后，就可以参加 3 题小测。' : '通过这条路线的全部阶段小测后，方向大考会自动开放。'}</p><Link className="button primary" to={returnPath}>继续学习</Link></section>
      </div>
    )
  }

  if (phase === 'intro') {
    const count = scope === 'stage' ? stage!.quizQuestionCount : orderedStages(stages, trackId).length * 3
    return (
      <div className="page assessment-page">
        <Link className="back-link" to={returnPath}><ArrowLeft /> 返回学习路线</Link>
        <section className="assessment-intro paper-panel">
          <FileQuestion />
          <span className="eyebrow">FORMAL ASSESSMENT</span>
          <h1>{pageTitle}</h1>
          <p>{count} 道客观题 · {threshold}% 通过 · 可以无限重考</p>
          {bestScore > 0 && <div className="best-score">历史最佳 <strong>{bestScore}</strong> 分</div>}
          {error && <p className="form-error">{error}</p>}
          <button className="button primary" type="button" onClick={startExam}>开始考试 <ArrowRight /></button>
        </section>
      </div>
    )
  }

  if (phase === 'saving') return <LoadingState label="正在保存考试结果…" />

  if (phase === 'result' && result) {
    const nextStage = scope === 'stage'
      ? orderedStages(stages, trackId)[orderedStages(stages, trackId).findIndex((candidate) => candidate.id === stage!.id) + 1]
      : undefined
    const weakPoints = [...new Set(result.wrong.flatMap((question) => question.knowledgePointIds))]
      .map((id) => points.find((point) => point.id === id))
      .filter((point) => point !== undefined)
    return (
      <div className="page assessment-page">
        <section className={`assessment-result paper-panel ${result.passed ? 'is-passed' : 'is-failed'}`}>
          {result.passed ? <Award /> : <XCircle />}
          <span className="eyebrow">{result.passed ? 'PASSED' : 'KEEP GOING'}</span>
          <h1>{result.passed ? '考试通过！' : '这次还差一点'}</h1>
          <div className="score-ring"><strong>{result.score}</strong><span>得分</span></div>
          <p>{result.passed ? (scope === 'track' ? `恭喜获得 ${track.englishName} 方向徽章。` : '下一阶段已经解锁。') : `需要达到 ${threshold} 分，可以复习薄弱点后无限重考。`}</p>
          {weakPoints.length > 0 && <div className="weak-point-box"><strong>建议复习</strong>{weakPoints.map((point) => <Link key={point.id} to={`/knowledge/${point.slug}`}>{point.shortTitle}</Link>)}</div>}
          {error && <p className="form-error">{error}</p>}
          <div className="hero-actions">
            {result.passed && nextStage ? <Link className="button primary" to={returnPath}>进入 {nextStage.title} <ArrowRight /></Link> : <button className="button primary" type="button" onClick={startExam}><RotateCcw /> 再考一次</button>}
            <Link className="button secondary" to={returnPath}>返回学习路线</Link>
          </div>
        </section>
      </div>
    )
  }

  if (!current) return <ErrorState message="考试题目状态异常。" />
  return (
    <div className="page question-page assessment-question-page">
      <div className="question-progress"><span>第 {index + 1} / {questions.length} 题</span><div><i style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div><strong>{track.englishName}</strong></div>
      <section className="question-card paper-panel">
        <div className="question-label">{current.questionType === 'multiple' ? '多选题' : current.questionType === 'boolean' ? '判断题' : '单选题'}</div>
        <h1>{current.prompt}</h1>
        <div className="option-list">
          {current.options.map((option, optionIndex) => {
            const checked = selected.includes(option.id)
            return <button type="button" data-option-id={option.id} className={`option-button ${checked ? 'selected' : ''}`} key={option.id} onClick={() => toggleOption(option.id)}><span>{String.fromCharCode(65 + optionIndex)}</span><p>{option.text}</p>{checked && <Check />}</button>
          })}
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="question-actions"><button className="button primary" type="button" disabled={!selected.length} onClick={nextOrSubmit}>{index === questions.length - 1 ? '交卷' : '下一题'} <ArrowRight /></button></div>
      </section>
    </div>
  )
}
