import { ArrowUpRight, CheckCircle2, CircleDashed } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { KnowledgePoint, MasteryStatus } from '../types'

const difficultyLabels = {
  beginner: '入门',
  intermediate: '进阶',
  advanced: '实战',
}

export function KnowledgeCard({ point, status }: { point: KnowledgePoint; status?: MasteryStatus }) {
  return (
    <article className={`knowledge-card track-${point.trackId}`}>
      <div className="card-topline">
        <span className="difficulty-badge">{difficultyLabels[point.difficulty]}</span>
        <span className={`mastery-dot ${status ?? 'unread'}`} title={status ? '已有学习记录' : '尚未阅读'}>
          {status ? <CheckCircle2 size={17} /> : <CircleDashed size={17} />}
        </span>
      </div>
      <h3>{point.title}</h3>
      <p>{point.summary}</p>
      <div className="tag-row">
        {point.tags.slice(0, 3).map((tag) => <span key={tag}>#{tag}</span>)}
      </div>
      <Link className="card-link" to={`/knowledge/${point.slug}`}>
        展开知识点 <ArrowUpRight size={17} />
      </Link>
    </article>
  )
}
