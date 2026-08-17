import { AlertTriangle, CloudOff, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'

export function LoadingState({ label = '正在整理知识卡片…' }: { label?: string }) {
  return (
    <div className="state-card loading-state" role="status">
      <LoaderCircle className="spin" />
      <p>{label}</p>
    </div>
  )
}

export function ErrorState({ message }: { message: string }) {
  const isSetup = /supabase|配置|匿名登录/i.test(message)
  return (
    <div className="state-card error-state" role="alert">
      {isSetup ? <CloudOff /> : <AlertTriangle />}
      <div>
        <h2>{isSetup ? '还差一步连接知识云' : '内容加载失败'}</h2>
        <p>{message}</p>
        {isSetup && (
          <ol>
            <li>在 Supabase 执行项目内的 migration SQL。</li>
            <li>启用 Auth → Anonymous Sign-Ins。</li>
            <li>在 <code>.env.local</code> 填入项目 URL 与 Anon Key。</li>
            <li>运行 <code>pnpm db:seed</code> 导入现有资料。</li>
          </ol>
        )}
        {!isSetup && <Link className="text-link" to="/">返回知识地图</Link>}
      </div>
    </div>
  )
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="state-card empty-state">
      <span className="empty-doodle" aria-hidden="true">✦</span>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  )
}
