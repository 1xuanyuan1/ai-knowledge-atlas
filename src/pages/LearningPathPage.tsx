import { ArrowLeft, ArrowRight, Award, Check, Circle, Clock3, FileQuestion, LockKeyhole, Play } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState, LoadingState } from '../components/States'
import { useAsync } from '../lib/hooks'
import {
  bestAssessmentScore,
  completedPointIds,
  getTrackCompletion,
  hasPassedAssessment,
  isKnowledgeUnlocked,
  isStageQuizUnlocked,
  isStageUnlocked,
  isTrackExamUnlocked,
  nextLearningPoint,
  orderedPoints,
  orderedStages,
} from '../lib/learning'
import { fetchAssessmentAttempts, fetchKnowledgePoints, fetchLearningStages, fetchProgress, fetchTracks } from '../lib/repository'
import type { TrackId } from '../types'

export function LearningPathPage() {
  const { trackId = '' } = useParams()
  const state = useAsync(async () => {
    if (!['agent', 'rag', 'harness'].includes(trackId)) throw new Error('没有找到这条学习路线。')
    const id = trackId as TrackId
    const [tracks, stages, points, progress, attempts] = await Promise.all([
      fetchTracks(),
      fetchLearningStages(),
      fetchKnowledgePoints(),
      fetchProgress(),
      fetchAssessmentAttempts(),
    ])
    return { track: tracks.find((track) => track.id === id), stages, points, progress, attempts, id }
  }, [trackId])

  if (state.loading) return <LoadingState label="正在整理学习路线…" />
  if (state.error || !state.data?.track) return <ErrorState message={state.error ?? '学习路线加载失败。'} />

  const { track, stages, points, progress, attempts, id } = state.data
  const trackStages = orderedStages(stages, id)
  const trackProgress = getTrackCompletion(id, points, progress)
  const nextPoint = nextLearningPoint(id, points, stages, progress, attempts)
  const completed = completedPointIds(progress)
  const finalUnlocked = isTrackExamUnlocked(id, stages, attempts)
  const finalPassed = hasPassedAssessment(attempts, 'track', id)

  return (
    <div className={`page learning-path-page track-${id}`}>
      <Link className="back-link" to="/"><ArrowLeft size={17} /> 返回知识图谱</Link>
      <header className="learning-route-hero paper-panel">
        <div>
          <span className="eyebrow">GUIDED LEARNING · {track.englishName}</span>
          <h1>{track.name} 学习路线</h1>
          <p>{track.description}</p>
          {nextPoint ? <Link className="button primary" to={`/knowledge/${nextPoint.slug}`}><Play size={17} /> 继续：{nextPoint.shortTitle}</Link> : finalPassed ? <span className="route-badge"><Award /> 方向徽章已获得</span> : null}
        </div>
        <div className="route-progress-ring"><strong>{trackProgress.percentage}%</strong><span>{trackProgress.completedCount}/{trackProgress.totalCount} 节完成</span></div>
      </header>

      <div className="route-stage-list">
        {trackStages.map((stage) => {
          const stagePoints = orderedPoints(points).filter((point) => point.stageId === stage.id)
          const unlocked = isStageUnlocked(stage, stages, attempts)
          const quizUnlocked = isStageQuizUnlocked(stage.id, points, progress)
          const quizPassed = hasPassedAssessment(attempts, 'stage', stage.id)
          return (
            <section className={`route-stage paper-panel ${unlocked ? '' : 'is-locked'}`} key={stage.id}>
              <header>
                <span className="stage-code">{stage.title.split(' ')[0]}</span>
                <div><h2>{stage.title.replace(/^\S+\s+/, '')}</h2><p>{stage.intro}</p></div>
                <span className="stage-time"><Clock3 /> 约 {stage.estimatedMinutes} 分钟</span>
              </header>
              <div className="stage-objectives"><strong>学完你可以：</strong>{stage.objectives.map((objective) => <span key={objective}>{objective}</span>)}</div>
              <ol className="route-lessons">
                {stagePoints.map((point) => {
                  const pointUnlocked = isKnowledgeUnlocked(point, points, stages, progress, attempts)
                  const isCompleted = completed.has(point.id)
                  return (
                    <li className={isCompleted ? 'is-complete' : pointUnlocked ? '' : 'is-locked'} key={point.id}>
                      <Link to={`/knowledge/${point.slug}`}>
                        <span className="lesson-status">{isCompleted ? <Check /> : pointUnlocked ? <Circle /> : <LockKeyhole />}</span>
                        <span><small>第 {point.orderIndex} 节</small><strong>{point.shortTitle}</strong></span>
                        <ArrowRight />
                      </Link>
                    </li>
                  )
                })}
              </ol>
              <Link className={`stage-exam-link ${quizUnlocked ? '' : 'is-locked'} ${quizPassed ? 'is-passed' : ''}`} to={`/exam/stage/${stage.id}`}>
                <FileQuestion />
                <span><strong>{stage.title.split(' ')[0]} 阶段小测</strong><small>{quizPassed ? `已通过 · 最佳 ${bestAssessmentScore(attempts, 'stage', stage.id)} 分` : quizUnlocked ? '3 道客观题 · 至少答对 2 题' : '完成本阶段全部知识点后解锁'}</small></span>
                {quizPassed ? <Check /> : quizUnlocked ? <ArrowRight /> : <LockKeyhole />}
              </Link>
            </section>
          )
        })}
      </div>

      <section className={`track-final-card paper-panel ${finalUnlocked ? '' : 'is-locked'} ${finalPassed ? 'is-passed' : ''}`}>
        <Award />
        <div><span className="section-kicker">FINAL ASSESSMENT</span><h2>{track.englishName} 方向大考</h2><p>{finalPassed ? `已获得方向徽章，最佳成绩 ${bestAssessmentScore(attempts, 'track', id)} 分。` : finalUnlocked ? `每阶段抽 3 题，共 ${trackStages.length * 3} 题；达到 80% 获得方向徽章。` : '通过全部阶段小测后解锁。'}</p></div>
        <Link className="button primary" to={`/exam/track/${id}`}>{finalPassed ? '再次挑战' : '参加大考'} <ArrowRight /></Link>
      </section>
    </div>
  )
}
