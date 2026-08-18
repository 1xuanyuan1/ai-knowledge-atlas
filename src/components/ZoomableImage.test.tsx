import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ZoomableImage } from './ZoomableImage'

afterEach(cleanup)

describe('ZoomableImage', () => {
  it('opens an accessible viewer and supports zoom controls', () => {
    render(<ZoomableImage src="/diagram.png" alt="Agent 架构图" />)

    fireEvent.click(screen.getByRole('button', { name: '查看大图：Agent 架构图' }))
    expect(screen.getByRole('dialog', { name: '查看大图：Agent 架构图' })).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '放大图片' }))
    expect(screen.getByText('150%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '缩小图片' })).toBeEnabled()
  })

  it('closes with Escape and restores page scrolling', () => {
    render(<ZoomableImage src="/diagram.png" alt="流程图" />)

    fireEvent.click(screen.getByRole('button', { name: '查看大图：流程图' }))
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.body.style.overflow).toBe('')
  })
})
