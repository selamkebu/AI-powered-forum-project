import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { authService } from '../../services/auth/auth.service.js';
import styles from './Auth.module.css';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState(
    token ? '' : 'This password reset link is invalid or expired.',
  );
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!token) {
      setError('This password reset link is invalid or expired.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword({ token, password });
      setSuccess(true);
      setPassword('');
      setConfirmPassword('');
    } catch (requestError) {
      setError(requestError.message || 'Unable to reset your password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className={styles.auth__resetPage}>
      <section className={styles.auth__resetCard}>
        {success ? (
          <div className={styles.auth__resetSuccess}>
            <CheckCircle2 size={40} aria-hidden />
            <h1 className={styles.auth__formTitle}>Password updated</h1>
            <p className={styles.auth__formSubtitle}>
              Your password has been reset. You can now sign in with your new
              password.
            </p>
            <Link
              to='/auth'
              className={`${styles.auth__button} ${styles['auth__button--primary']}`}
            >
              Back to sign in
              <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        ) : (
          <>
            <header className={styles.auth__formHeader}>
              <h1 className={styles.auth__formTitle}>Choose a new password</h1>
              <p className={styles.auth__formSubtitle}>
                Enter a new password for your Evangadi Forum account.
              </p>
            </header>

            {error && (
              <div className={styles.auth__error} role='alert'>
                {error}
              </div>
            )}

            <form className={styles.auth__form} onSubmit={handleSubmit}>
              <div className={styles.auth__inputGroup}>
                <label htmlFor='new-password' className={styles.auth__label}>
                  New password
                </label>
                <input
                  id='new-password'
                  type='password'
                  autoComplete='new-password'
                  minLength={6}
                  required
                  className={styles.auth__input}
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                />
              </div>

              <div className={styles.auth__inputGroup}>
                <label
                  htmlFor='confirm-password'
                  className={styles.auth__label}
                >
                  Confirm new password
                </label>
                <input
                  id='confirm-password'
                  type='password'
                  autoComplete='new-password'
                  minLength={6}
                  required
                  className={styles.auth__input}
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                />
              </div>

              <button
                type='submit'
                className={`${styles.auth__button} ${styles['auth__button--primary']}`}
                disabled={loading}
              >
                {loading ? 'Updating password...' : 'Reset Password'}
                {!loading && <ArrowRight size={16} aria-hidden />}
              </button>
            </form>

            <footer className={styles.auth__formFooter}>
              <Link to='/auth' className={styles.auth__formFooterLink}>
                Back to sign in
              </Link>
            </footer>
          </>
        )}
      </section>
    </main>
  );
}
