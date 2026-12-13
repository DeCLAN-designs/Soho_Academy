import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { FormEvent } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import './FirstLoginPasswordChange.css'

const FirstLoginPasswordChange = () => {
  const { changeFirstLoginPassword } = useAuth()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    if (newPassword !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      await changeFirstLoginPassword(newPassword)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Failed to change password.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return createPortal(
    <div className="first-password-overlay">
      <section
        className="first-password-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="first-password-title"
      >
        <p className="first-password-kicker">Account security</p>
        <h1 id="first-password-title">Choose a new password</h1>
        <p className="first-password-description">
          You must replace your temporary password before continuing.
        </p>
        <form onSubmit={handleSubmit}>
          <label className="first-password-field">
            <span>New password</span>
            <input
              type={showPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              minLength={8}
              maxLength={255}
              autoComplete="new-password"
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="first-password-field">
            <span>Confirm new password</span>
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.target.value)}
              minLength={8}
              maxLength={255}
              autoComplete="new-password"
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="first-password-show">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={event => setShowPassword(event.target.checked)}
              disabled={isSubmitting}
            />
            Show passwords
          </label>
          {error && <p className="first-password-error" role="alert">{error}</p>}
          <button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving password...' : 'Change password'}
          </button>
        </form>
      </section>
    </div>,
    document.body
  )
}

export default FirstLoginPasswordChange
