import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { KnowledgeCard } from './KnowledgeCard'

describe('KnowledgeCard', () => {
  it('renders source metadata and a detail link', () => {
    render(
      <MemoryRouter>
        <KnowledgeCard
          status="viewed"
          point={{
            id: 'agent-1',
            slug: 'agent-loop',
            trackId: 'agent',
            title: 'Agent Loop',
            shortTitle: 'Agent Loop',
            stageId: 'agent-a1',
            orderIndex: 1,
            prerequisiteIds: [],
            summary: '通过观察、思考和行动形成闭环。',
            difficulty: 'beginner',
            tags: ['Agent', '规划'],
            keyPoints: ['观察', '行动'],
            relatedIds: [],
            sourceRefs: [],
          }}
        />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Agent Loop' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /展开知识点/ })).toHaveAttribute('href', '/knowledge/agent-loop')
  })
})
