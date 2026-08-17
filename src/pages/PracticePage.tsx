import { ArrowRight, Check, CheckCircle2, ClipboardCheck, RotateCcw, Sparkles, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/States'
import { assetPath } from '../lib/assets'
import { useAsync } from '../lib/hooks'
import { fetchQuestions, fetchTracks, saveAttempt, savePracticeSession } from '../lib/repository'
import { scoreChoice, scoreInterview } from '../lib/scoring'
import type { Difficulty, InterviewScore, Question, TrackId } from '../types'

type Phase = 'setup' | 'loading' | 'question' | 'result'
type Feedback = {
  score: number
  correct: boolean
  interview?: InterviewScore
}

function shuffled<T>(items: T[]) {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

export function PracticePage() {
  const tracksState = useAsync(fetchTracks, [])
  const [mode, setMode] = useState<'choice' | 'interview'>('choice')
  const [trackId, setTrackId] = useState<TrackId | 'all'>('all')
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all')
  const [count, setCount] = useState(10)
  const [phase, setPhase] = useState<Phase>('setup')
  const [questions, setQuestions] = useState<Question[]>([])
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [writtenAnswer, setWrittenAnswer] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [scores, setScores] = useState<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [syncWarning, setSyncWarning] = useState<string | null>(null)

  const current = questions[index]
  const averageScore = useMemo(
    () => (scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0),
    [scores],
  )

  async function startPractice() {
    setPhase('loading')
    setError(null)
    try {
      const allQuestions = await fetchQuestions({
        kind: mode,
        trackId: trackId === 'all' ? undefined : trackId,
        difficulty: difficulty === 'all' ? undefined : difficulty,
      })
      const selectedQuestions = shuffled(allQuestions)
        .slice(0, count)
        .map((question) => question.kind === 'choice' ? { ...question, options: shuffled(question.options) } : question)
      if (!selectedQuestions.length) throw new Error('当前筛选条件下还没有题目。')
      setQuestions(selectedQuestions)
      setIndex(0)
      setScores([])
      setSelected([])
      setWrittenAnswer('')
      setFeedback(null)
      setPhase('question')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
      setPhase('setup')
    }
  }

  function toggleOption(optionId: string) {
    if (!current || current.kind !== 'choice' || feedback) return
    if (current.questionType === 'multiple') {
      setSelected((value) => value.includes(optionId) ? value.filter((id) => id !== optionId) : [...value, optionId])
    } else {
      setSelected([optionId])
    }
  }

  async function submitAnswer() {
    if (!current || feedback) return
    let nextFeedback: Feedback
    let missingPoints: string[] = []
    if (current.kind === 'choice') {
      if (!selected.length) return
      const result = scoreChoice(current, selected)
      nextFeedback = { score: result.score, correct: result.correct }
    } else {
      if (writtenAnswer.trim().length < 8) return
      const result = scoreInterview(current, writtenAnswer)
      missingPoints = result.missing.map((group) => group.label)
      nextFeedback = { score: result.score, correct: result.score >= 80, interview: result }
    }
    setFeedback(nextFeedback)
    setScores((value) => [...value, nextFeedback.score])
    try {
      await saveAttempt({
        question: current,
        score: nextFeedback.score,
        selectedOptionIds: current.kind === 'choice' ? selected : undefined,
        writtenAnswer: current.kind === 'interview' ? writtenAnswer : undefined,
        missingPoints,
      })
    } catch (cause) {
      setSyncWarning(cause instanceof Error ? cause.message : String(cause))
    }
  }

  async function nextQuestion() {
    if (!feedback) return
    if (index < questions.length - 1) {
      setIndex((value) => value + 1)
      setSelected([])
      setWrittenAnswer('')
      setFeedback(null)
      return
    }
    const finalAverage = scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0
    setPhase('result')
    try {
      await savePracticeSession({
        mode,
        trackId: trackId === 'all' ? null : trackId,
        questionCount: questions.length,
        score: finalAverage,
      })
    } catch (cause) {
      setSyncWarning(cause instanceof Error ? cause.message : String(cause))
    }
  }

  function resetPractice() {
    setPhase('setup')
    setQuestions([])
    setScores([])
    setFeedback(null)
    setSyncWarning(null)
  }

  if (tracksState.loading) return <LoadingState />
  if (tracksState.error || !tracksState.data) return <ErrorState message={tracksState.error ?? '题库配置加载失败。'} />

  if (phase === 'loading') return <LoadingState label="正在从云端抽取题目…" />

  if (phase === 'result') {
    return (
      <div className="page result-page">
        <section className="result-card paper-panel">
          <div className="result-art"><img src={assetPath('robot-study-v2.png')} alt="学习机器人" /></div>
          <span className="eyebrow"><Sparkles size={16} /> PRACTICE COMPLETE</span>
          <h1>本轮练习完成！</h1>
          <div className="score-ring"><strong>{averageScore}</strong><span>平均分</span></div>
          <p>{averageScore >= 80 ? '掌握得很扎实，继续保持这个节奏。' : averageScore >= 50 ? '基础已经有了，去错题本补齐遗漏点。' : '先回知识卡复习，再来一次会更有效。'}</p>
          {syncWarning && <p className="sync-warning">云端同步提醒：{syncWarning}</p>}
          <div className="hero-actions">
            <button className="button primary" type="button" onClick={resetPractice}><RotateCcw size={17} /> 再练一轮</button>
            <Link className="button secondary" to="/review">查看错题</Link>
          </div>
        </section>
      </div>
    )
  }

  if (phase === 'setup') {
    return (
      <div className="page practice-page">
        <header className="page-intro">
          <span className="eyebrow"><ClipboardCheck size={16} /> MOCK PRACTICE</span>
          <h1>模拟答题</h1>
          <p>客观题检验记忆，自由作答训练面试表达。</p>
        </header>
        <section className="practice-setup paper-panel">
          <div className="mode-picker" role="group" aria-label="答题模式">
            <button className={mode === 'choice' ? 'mode-card active' : 'mode-card'} onClick={() => setMode('choice')} type="button">
              <span>01</span><strong>客观题闯关</strong><small>单选 · 多选 · 判断</small>
            </button>
            <button className={mode === 'interview' ? 'mode-card active' : 'mode-card'} onClick={() => setMode('interview')} type="button">
              <span>02</span><strong>面试自由作答</strong><small>关键点覆盖度评分</small>
            </button>
          </div>
          <div className="setup-fields">
            <label>知识主题
              <select value={trackId} onChange={(event) => setTrackId(event.target.value as TrackId | 'all')}>
                <option value="all">全部主题</option>
                {tracksState.data.map((track) => <option value={track.id} key={track.id}>{track.name}</option>)}
              </select>
            </label>
            <label>难度
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | 'all')}>
                <option value="all">随机难度</option>
                <option value="beginner">入门</option>
                <option value="intermediate">进阶</option>
                <option value="advanced">实战</option>
              </select>
            </label>
            <label>题量
              <select value={count} onChange={(event) => setCount(Number(event.target.value))}>
                <option value={10}>10 题</option>
                <option value={20}>20 题</option>
                <option value={30}>30 题</option>
              </select>
            </label>
          </div>
          {error && <p className="form-error">{error}</p>}
          <button className="button primary start-button" type="button" onClick={startPractice}>开始答题 <ArrowRight size={18} /></button>
        </section>
      </div>
    )
  }

  if (!current) return <ErrorState message="题目状态异常，请重新开始。" />
  return (
    <div className="page question-page">
      <div className="question-progress">
        <span>第 {index + 1} / {questions.length} 题</span>
        <div><i style={{ width: `${((index + 1) / questions.length) * 100}%` }} /></div>
        <strong>{current.trackId.toUpperCase()}</strong>
      </div>
      <section className="question-card paper-panel">
        <div className="question-label">{current.kind === 'choice' ? (current.questionType === 'multiple' ? '多选题' : current.questionType === 'boolean' ? '判断题' : '单选题') : '面试自由题'}</div>
        <h1>{current.prompt}</h1>

        {current.kind === 'choice' ? (
          <div className="option-list">
            {current.options.map((option, optionIndex) => {
              const checked = selected.includes(option.id)
              const isCorrectOption = feedback && current.correctOptionIds.includes(option.id)
              const isWrongSelection = feedback && checked && !current.correctOptionIds.includes(option.id)
              return (
                <button
                  type="button"
                  data-option-id={option.id}
                  className={`option-button ${checked ? 'selected' : ''} ${isCorrectOption ? 'correct' : ''} ${isWrongSelection ? 'wrong' : ''}`}
                  key={option.id}
                  onClick={() => toggleOption(option.id)}
                  disabled={Boolean(feedback)}
                >
                  <span>{String.fromCharCode(65 + optionIndex)}</span><p>{option.text}</p>{checked && <Check size={18} />}
                </button>
              )
            })}
          </div>
        ) : (
          <div className="interview-answer">
            <textarea
              rows={9}
              placeholder="像真正面试一样组织答案：先给定义，再讲工作机制、适用场景和工程权衡…"
              value={writtenAnswer}
              onChange={(event) => setWrittenAnswer(event.target.value)}
              disabled={Boolean(feedback)}
            />
            <small>{writtenAnswer.length} 字 · 本地按关键概念组评分，不调用大模型</small>
          </div>
        )}

        {feedback && (
          <div className={`answer-feedback ${feedback.correct ? 'good' : 'needs-work'}`}>
            <h2>{feedback.correct ? <CheckCircle2 /> : <XCircle />} {feedback.correct ? '回答得不错' : '还有关键点可以补充'} <strong>{feedback.score} 分</strong></h2>
            {current.kind === 'choice' ? <p>{current.explanation}</p> : (
              <>
                {feedback.interview?.missing.length ? <p><b>遗漏点：</b>{feedback.interview.missing.map((group) => group.label).join('、')}</p> : <p>关键概念已覆盖完整。</p>}
                <details><summary>查看参考答案</summary><p>{current.referenceAnswer}</p></details>
              </>
            )}
            <p className="source-line">出处：{current.sourceRef.documentTitle} · {current.sourceRef.section}</p>
          </div>
        )}
        {syncWarning && <p className="sync-warning">本题云端同步失败：{syncWarning}</p>}
        <div className="question-actions">
          {!feedback ? (
            <button
              className="button primary"
              type="button"
              disabled={current.kind === 'choice' ? !selected.length : writtenAnswer.trim().length < 8}
              onClick={submitAnswer}
            >提交答案</button>
          ) : (
            <button className="button primary" type="button" onClick={nextQuestion}>
              {index === questions.length - 1 ? '查看结果' : '下一题'} <ArrowRight size={18} />
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
