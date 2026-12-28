import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import Notice from './Notice'

describe('Notice', () => {
  it('renders a success notice as a status with success styling', () => {
    render(<Notice>Report exported successfully.</Notice>)
    const notice = screen.getByRole('status')
    expect(notice).toHaveTextContent('Report exported successfully.')
    expect(notice.className).toContain('text-success')
    expect(notice.className).toContain('border-success/40')
    expect(notice.className).not.toContain('text-danger')
    expect(notice.querySelector('svg')).not.toBeNull()
  })

  it('renders an error notice as an alert with error styling', () => {
    render(<Notice tone="error">Export failed. Please try again.</Notice>)
    const notice = screen.getByRole('alert')
    expect(notice).toHaveTextContent('Export failed. Please try again.')
    expect(notice.className).toContain('text-danger')
    expect(notice.className).toContain('border-danger/40')
    expect(notice.className).not.toContain('text-success')
    expect(notice.querySelector('svg')?.getAttribute('class') ?? '').toContain(
      'lucide-circle-alert'
    )
  })

  it('accepts extra layout classes without losing the tone', () => {
    render(
      <Notice className="mt-5">Saved</Notice>
    )
    const notice = screen.getByRole('status')
    expect(notice.className).toContain('mt-5')
    expect(notice.className).toContain('text-success')
  })
})
