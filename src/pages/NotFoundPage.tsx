import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="page not-found-page">
      <div className="paper-panel">
        <span aria-hidden="true">404</span>
        <h1>这张知识卡走丢了</h1>
        <p>返回知识地图，继续沿着学习路径探索。</p>
        <Link className="button primary" to="/"><ArrowLeft size={17} /> 返回首页</Link>
      </div>
    </div>
  )
}
