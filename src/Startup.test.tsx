import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Startup from './Startup'

const initialize = vi.hoisted(() => vi.fn<() => Promise<void>>())
const subscribe = vi.hoisted(() => vi.fn<(emit: (user: {uid: string} | null) => void) => () => void>())
const surface = vi.hoisted(() => vi.fn(() => 'public-web'))
vi.mock('./services/appRuntime', () => ({ getSignedOutSurface: surface }))
vi.mock('./services/firebaseClient', () => ({ initializeFirebaseClient: initialize }))
vi.mock('./services/authService', () => ({
  subscribeToAuthState: subscribe,
  logOut: vi.fn(),
  requiresNewSignIn: () => false,
}))
vi.mock('./App', () => ({ default: () => <p>Verified app</p> }))

describe('startup surfaces', () => {
  beforeEach(() => {
    initialize.mockReset().mockResolvedValue()
    subscribe.mockReset().mockReturnValue(() => undefined)
    surface.mockReturnValue('public-web')
    document.documentElement.dataset.publicEntry = ''
  })

  afterEach(() => {
    delete document.documentElement.dataset.publicEntry
  })

  it('keeps the public page and typed login mounted through slow verification and auth', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    initialize.mockImplementation(() => new Promise<void>(resolve => { finish = resolve }))
    render(<Startup />)
    const landing = screen.getByTestId('public-landing-page')
    await user.click(screen.getAllByRole('button', { name: 'Log in' })[0])
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Email'), 'test@example.com')
    expect(dialog.getByRole('button', { name: 'Connecting…' })).toBeDisabled()
    expect(subscribe).not.toHaveBeenCalled()
    expect(document.querySelector('.signed-in-startup')).toBeNull()
    await waitFor(() => expect(initialize).toHaveBeenCalledOnce())
    await act(async () => finish())
    expect(subscribe).toHaveBeenCalledOnce()
    expect(document.querySelector('.signed-in-startup')).toBeNull()
    act(() => subscribe.mock.calls[0][0](null))
    expect(screen.getByTestId('public-landing-page')).toBe(landing)
    expect(dialog.getByLabelText('Email')).toHaveValue('test@example.com')
    expect(dialog.getByRole('button', { name: 'Log in' })).toBeEnabled()
    act(() => subscribe.mock.calls[0][0]({ uid: 'runner' }))
    expect(await screen.findByText('Verified app')).toBeVisible()
    expect(screen.queryByTestId('public-landing-page')).toBeNull()
    expect(subscribe).toHaveBeenCalledOnce()
    expect(initialize).toHaveBeenCalledOnce()
  })

  it('keeps the website usable and retries a failed verification from login', async () => {
    const user = userEvent.setup()
    initialize.mockRejectedValueOnce(new Error('private failure'))
    render(<Startup />)
    await user.click(screen.getAllByRole('button', { name: 'Log in' })[0])
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(subscribe).toHaveBeenCalledOnce())
    act(() => subscribe.mock.calls[0][0](null))
    expect(screen.getByTestId('public-landing-page')).toBeVisible()
    expect(screen.queryByText('private failure')).toBeNull()
    expect(initialize).toHaveBeenCalledTimes(2)
  })

  it.each(['native-ios', 'returning web'])('never shows the public page during %s restoration', async mode => {
    if (mode === 'native-ios') surface.mockReturnValue(mode)
    else delete document.documentElement.dataset.publicEntry
    initialize.mockImplementation(() => new Promise(() => undefined))
    render(<Startup />)
    expect(screen.queryByTestId('public-landing-page')).toBeNull()
    await waitFor(() => expect(initialize).toHaveBeenCalledOnce())
    expect(screen.getByRole('status')).toHaveTextContent('Verifying')
    expect(subscribe).not.toHaveBeenCalled()
  })
})
