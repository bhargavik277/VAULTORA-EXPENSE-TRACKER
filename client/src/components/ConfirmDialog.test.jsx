import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import ConfirmDialog from './ConfirmDialog'

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open delete
      </button>
      {open && (
        <ConfirmDialog
          title="Delete item?"
          description="This action cannot be undone."
          confirmLabel="Delete item"
          onConfirm={async () => setOpen(false)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

describe('ConfirmDialog accessibility', () => {
  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const trigger = screen.getByRole('button', { name: 'Open delete' })
    await user.click(trigger)
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(trigger).toHaveFocus()
  })

  it('keeps Tab focus inside the dialog', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Open delete' }))
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    const confirm = screen.getByRole('button', { name: 'Delete item' })

    expect(cancel).toHaveFocus()
    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab()
    expect(cancel).toHaveFocus()
    await user.tab({ shift: true })
    expect(confirm).toHaveFocus()
  })

  it('keeps the dialog open when Escape is blocked while submitting', async () => {
    const user = userEvent.setup()
    let resolveConfirm
    render(
      <ConfirmDialog
        title="Delete item?"
        description="This action cannot be undone."
        confirmLabel="Delete item"
        onConfirm={() => new Promise((resolve) => {
          resolveConfirm = resolve
        })}
        onClose={() => {}}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Delete item' }))
    expect(screen.getByRole('button', { name: /deleting/i })).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    resolveConfirm()
  })
})
