import { describe, it, expect, afterEach } from 'vitest'
import { smileConfirm, NEW_PARTICIPANT_CONFIRM } from '../smileComponents.js'

const open = () =>
  smileConfirm({ message: NEW_PARTICIPANT_CONFIRM, confirmLabel: 'Start new', cancelLabel: 'Cancel' })
const dialog = () => document.querySelector('.smile-dialog')

afterEach(() => {
  document.body.innerHTML = ''
})

describe('smileConfirm (shared confirm dialog)', () => {
  it('shows the message with Cancel and Start new; focus starts on Cancel', () => {
    void open()
    expect(dialog().getAttribute('role')).toBe('alertdialog')
    expect(dialog().textContent).toContain('Start a new participant? This clears the current session.')
    const [cancel, ok] = dialog().querySelectorAll('button')
    expect(cancel.textContent).toBe('Cancel')
    expect(ok.textContent).toBe('Start new')
    expect(document.activeElement).toBe(cancel)
  })

  it('Cancel resolves false and closes', async () => {
    const p = open()
    dialog().querySelector('.smile-dialog__cancel').click()
    await expect(p).resolves.toBe(false)
    expect(dialog()).toBeNull()
  })

  it('Start new resolves true and closes', async () => {
    const p = open()
    dialog().querySelector('.smile-dialog__confirm').click()
    await expect(p).resolves.toBe(true)
    expect(dialog()).toBeNull()
  })

  it('Escape cancels', async () => {
    const p = open()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await expect(p).resolves.toBe(false)
  })
})
