/**
 * Auth: combined login + register form; switches mode without changing routes.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { motion as Motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Sparkles,
  Code,
  ArrowRight,
  Eye,
  EyeOff,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../services/auth/auth.service.js';
import styles from './Auth.module.css';

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, login, googleLogin } = useAuth();
  const googleButtonRef = useRef(null);
  const [isLogin, setIsLogin] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false);

  // Registration form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Error and loading state
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);
  // The Vite-prefixed variable is intentionally exposed to browser code.
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  /**
   * Handles the ID token returned by Google after the user picks an account.
   *
   * Sends the token to the backend through `googleLogin` (which verifies it and
   * creates the account on first use), then redirects to the page the user was
   * trying to reach, or the dashboard by default.
   *
   * Wrapped in useCallback so the Google button effect below does not re-run
   * (and re-render the button) on every render.
   *
   * @param {{credential: string}} response - Google callback payload; `credential` is the ID token.
   */
  const handleGoogleCredential = useCallback(
    async (response) => {
      // Reset any previous messages and show the loading state
      setError(null);
      setSuccessMessage(null);
      setLoading(true);

      try {
        // The Google callback returns an ID token; the backend verifies it.
        await googleLogin(response.credential);
        setSuccessMessage("Google sign-in successful. Redirecting...");
        // Go back to the originally requested page if there is one
        const from = location.state?.from?.pathname || "/dashboard";
        navigate(from, { replace: true });
      } catch (err) {
        setError(err.message || "Unable to sign in with Google.");
      } finally {
        setLoading(false);
      }
    },
    [googleLogin, location, navigate],
  );

  /**
   * Loads Google's sign-in script and renders the "Sign in with Google" button.
   *
   * Runs only on the login form (not register or forgot-password) and only when
   * a Google client ID is configured. Re-runs when the form mode changes, since
   * the button container is removed and re-created in those cases.
   */
  useEffect(() => {
    // Only render Google sign-in on the login form when it is configured.
    if (!isLogin || isForgotPassword || !googleClientId) {
      return undefined;
    }
    // Set to true on cleanup so late async events don't touch an unmounted page
    let cancelled = false;

    // Registers our callback with Google and draws the button into the ref'd div
    const initializeGoogleButton = () => {
      // Bail out if unmounted, the container is missing, or the script isn't ready
      if (
        cancelled ||
        !googleButtonRef.current ||
        !window.google?.accounts?.id
      ) {
        return;
      }

      //configures Google's sign-in library before any button is drawn
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: handleGoogleCredential,
      });

      // Clear stale GIS markup before rendering after a form-mode change.
      googleButtonRef.current.innerHTML = "";
      
      //This tells Google to draw its sign-in button inside that div, using these options:
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        text: "signin_with",
        shape: "rectangular",
        width: Math.max(
          200,
          Math.min(320, googleButtonRef.current.offsetWidth),
        ),
      });
    };

    // Case 1: the script is already loaded (for example after a remount), so render right away
    const existingScript = document.getElementById("google-identity-script");
    if (window.google?.accounts?.id) {
      initializeGoogleButton();
      return () => {
        cancelled = true;
      };
    }

    // Case 2: the script tag exists but hasn't finished loading, or doesn't exist yet
    const script = existingScript || document.createElement("script");
    if (!existingScript) {
      // Load GIS once and reuse the script if the auth page remounts.
      script.id = "google-identity-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    // Render the button as soon as the script finishes loading
    script.addEventListener("load", initializeGoogleButton);
    // Show an error if the script is blocked or the network fails
    script.addEventListener("error", () => {
      if (!cancelled) {
        setError("Unable to load Google sign-in. Please try again.");
      }
    });

    return () => {
      // Prevent a late script load from updating an unmounted auth page.
      cancelled = true;
      script.removeEventListener("load", initializeGoogleButton);
    };
  }, [googleClientId, handleGoogleCredential, isForgotPassword, isLogin]);

  /**
   * Handle form submission for both login and registration
   *
   * - Login: signs in, clears the form, then redirects to the page the user was
   *   trying to reach (or the dashboard) after a short success message.
   * - Register: creates the account, clears the form, then switches back to the
   *   login form (registration does not log the user in automatically).
   *
   * @param {} e - The form submit event.
   */
  const handleSubmit = async (e) => {
    // Stop the browser from reloading the page on submit
    e.preventDefault();
    // Clear messages from any previous attempt
    setError(null);
    setSuccessMessage(null);
    // Emails are stored lowercase in the database, so normalize before sending
    const normalizedEmail = email.trim().toLowerCase();
    // regex for email validation
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Checks that apply to both login and registration
    if (!normalizedEmail) {
      setError("Email is required.");
      return;
    }

    if (!emailPattern.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!password.trim()) {
      setError("Password is required.");
      return;
    }

    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();

    // Extra checks that apply only when creating an account
    // (these rules mirror the backend registerValidation)
    if (!isLogin) {
      if (!trimmedFirstName) {
        setError("First name is required.");
        return;
      }
      if (trimmedFirstName.length < 3) {
        setError("First name must be at least 3 characters long.");
        return;
      }
      if (!trimmedLastName) {
        setError("Last name is required.");
        return;
      }
      if (trimmedLastName.length < 3) {
        setError("Last name must be at least 3 characters long.");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters long.");
        return;
      }
    }
    // Disable the submit button while the request is in flight
    setLoading(true);

    try {
      if (isLogin) {
        // Login flow
        await login({ email: normalizedEmail, password });
        setSuccessMessage("Sign-in successful. Redirecting...");
        // Clear form fields
        setEmail("");
        setPassword("");
        setShowPassword(false);
        // Delay redirect to show successful message
        await new Promise((resolve) => setTimeout(resolve, 1000));

        // Check location state for original URL after login
        // Redirect to original URL if present, otherwise dashboard
        const from = location.state?.from?.pathname || "/dashboard";
        navigate(from, { replace: true });
      } else {
        // Registration flow
        await register({
          firstName: trimmedFirstName,
          lastName: trimmedLastName,
          email: normalizedEmail,
          password,
        });
        setSuccessMessage("Registration successful! Please log in.");
        // Clear form fields
        setFirstName("");
        setLastName("");
        setEmail("");
        setPassword("");
        // Automatically switch to login form after 1.5 seconds
        setTimeout(() => {
          setIsLogin(true);
          setSuccessMessage(null);
        }, 1500);
      }
    } catch (err) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      // Always re-enable the button, whether the request succeeded or failed
      setLoading(false);
    }
  };

  /**
   * Handles the "Forgot password" form: asks the backend to email a reset link.
   *
   * Only the email is validated. The success message is deliberately generic
   * ("If an account exists...") so the form never reveals whether an email is
   * registered.
   *
   * @param {<HTMLFormElement>} e - The form submit event.
   */
  const handleForgotPassword = async (e) => {
    // Stop the browser from reloading the page on submit
    e.preventDefault();
    // Clear messages from any previous attempt
    setError(null);
    setSuccessMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    // Empty and malformed emails both fail this check
    if (!emailPattern.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      await authService.requestPasswordReset(normalizedEmail);
      // Same message whether or not the account exists (prevents email enumeration)
      setSuccessMessage(
        "If an account exists for this email, a password reset link has been sent.",
      );
    } catch (err) {
      setError(err.message || "Unable to request a password reset.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.auth}>
      {/* Left: Info Section */}
      <section className={styles.auth__info}>
        <div className={styles.auth__infoContent}>
          <header className={styles.auth__infoHeader}>
            <div
              className={styles.auth__infoBranding}
              onClick={() => navigate("/")}
              title="Go to Home"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  navigate("/");
                }
              }}
            >
              <div className={styles.auth__infoLogo} aria-hidden>
                <MessageSquare
                  className={styles.auth__infoLogoIcon}
                  size={22}
                />
              </div>
              <div className={styles.auth__infoBrandCopy}>
                <p className={styles.auth__infoTitle}>Evangadi Forum</p>
                <p className={styles.auth__infoTagline}>
                  Learn together. Ask with context.
                </p>
              </div>
            </div>
            <p className={styles.auth__infoDescription}>
              Sign in to post technical questions, follow threads, and search
              the forum with both keyword and AI similarity modes, built for
              Evangadi coursework and peer review.
            </p>
          </header>

          <div className={styles.auth__features}>
            <div className={styles.auth__feature}>
              <div className={styles.auth__featureIcon}>
                <Sparkles size={20} />
              </div>
              <div className={styles.auth__featureContent}>
                <h3 className={styles.auth__featureTitle}>Visible reasoning</h3>
                <p className={styles.auth__featureDescription}>
                  Threads stay readable: markdown, code blocks, and replies
                  build a mini knowledge base your cohort can revisit before
                  exams.
                </p>
              </div>
            </div>
            <div className={styles.auth__feature}>
              <div className={styles.auth__featureIcon}>
                <Code size={20} />
              </div>
              <div className={styles.auth__featureContent}>
                <h3 className={styles.auth__featureTitle}>
                  Low-friction workflow
                </h3>
                <p className={styles.auth__featureDescription}>
                  One layout for asking, answering, and scanning search results,
                  so you spend energy on the problem, not on hunting controls.
                </p>
              </div>
            </div>
          </div>

          <div className={styles.auth__infoFooter}>
            <div className={styles.auth__infoFooterContent}>
              <div className={styles.auth__infoAvatars}>
                {[1, 2, 3].map((i) => (
                  <img
                    key={i}
                    src={`https://picsum.photos/seed/${i + 50}/100/100`}
                    className={styles.auth__infoAvatar}
                    alt="u"
                    referrerPolicy="no-referrer"
                  />
                ))}
              </div>
              <span className={styles.auth__infoBadge}>
                Evangadi cohorts · weekly stand-ups · office-hour style help
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Right: Auth Forms */}
      <section className={styles.auth__formSection}>
        <div className={styles.auth__formContainer}>
          <AnimatePresence mode="wait">
            <Motion.div
              key={
                isForgotPassword
                  ? "forgot-password"
                  : isLogin
                    ? "login"
                    : "register"
              }
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <div className={styles.auth__formHeader}>
                <h2 className={styles.auth__formTitle}>
                  {isForgotPassword
                    ? "Reset your password"
                    : isLogin
                      ? "Sign in to your account"
                      : "Create an account"}
                </h2>
                <p className={styles.auth__formSubtitle}>
                  {isForgotPassword
                    ? "Enter your email address and we will send a reset link if an account matches."
                    : isLogin
                      ? "Enter your email address and password to continue."
                      : "Complete the form below to create your account."}
                </p>
              </div>

              <form
                className={styles.auth__form}
                onSubmit={
                  isForgotPassword ? handleForgotPassword : handleSubmit
                }
              >
                {!isLogin && !isForgotPassword && (
                  <>
                    <div className={styles.auth__inputGroup}>
                      <label htmlFor="firstName" className={styles.auth__label}>
                        First Name
                      </label>
                      <input
                        id="firstName"
                        type="text"
                        placeholder="First name"
                        className={styles.auth__input}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>

                    <div className={styles.auth__inputGroup}>
                      <label htmlFor="lastName" className={styles.auth__label}>
                        Last Name
                      </label>
                      <input
                        id="lastName"
                        type="text"
                        placeholder="Last name"
                        className={styles.auth__input}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className={styles.auth__inputGroup}>
                  <label htmlFor="email" className={styles.auth__label}>
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    placeholder="Enter your email address"
                    className={styles.auth__input}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                {!isForgotPassword && (
                  <div className={styles.auth__inputGroup}>
                    <div className={styles.auth__labelRow}>
                      <label htmlFor="password" className={styles.auth__label}>
                        Password
                      </label>
                      {isLogin && (
                        <button
                          type="button"
                          className={styles.auth__labelButton}
                          onClick={() => {
                            setIsForgotPassword(true);
                            setError(null);
                            setSuccessMessage(null);
                          }}
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className={styles.auth__passwordWrap}>
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className={`${styles.auth__input} ${styles.auth__inputPassword}`}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className={styles.auth__passwordToggle}
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                      >
                        {showPassword ? (
                          <EyeOff size={18} aria-hidden />
                        ) : (
                          <Eye size={18} aria-hidden />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {isLogin && !isForgotPassword && googleClientId && (
                  <div className={styles.auth__socialButtons}>
                    <div
                      ref={googleButtonRef}
                      className={styles.auth__googleButton}
                      aria-label="Sign in with Google"
                    />
                  </div>
                )}

                {successMessage && (
                  <div
                    className={styles.auth__success}
                    role="status"
                    aria-live="polite"
                  >
                    {successMessage}
                  </div>
                )}

                {error && <div className={styles.auth__error}>{error}</div>}

                <div className={styles.auth__buttonContainer}>
                  <button
                    type="submit"
                    className={`${styles.auth__button} ${styles["auth__button--primary"]}`}
                    disabled={loading}
                  >
                    {loading
                      ? "Processing..."
                      : isForgotPassword
                        ? "Send Reset Link"
                        : isLogin
                          ? "Sign In"
                          : "Create Account"}
                    {!loading && (
                      <ArrowRight
                        size={16}
                        className={styles.auth__buttonIcon}
                      />
                    )}
                  </button>
                </div>

                {!isForgotPassword && (
                  <div className={styles.auth__divider}>
                    <div className={styles.auth__dividerLine}>
                      <div className={styles.auth__dividerBorder}></div>
                    </div>
                    <div className={styles.auth__dividerText}>
                      Additional options
                    </div>
                  </div>
                )}
              </form>

              <footer className={styles.auth__formFooter}>
                <p className={styles.auth__formFooterText}>
                  {isForgotPassword ? (
                    <>
                      Remembered your password?
                      <button
                        type="button"
                        onClick={() => {
                          setIsForgotPassword(false);
                          setError(null);
                          setSuccessMessage(null);
                        }}
                        className={styles.auth__formFooterLink}
                      >
                        Back to sign in
                      </button>
                    </>
                  ) : (
                    <>
                      {isLogin
                        ? "Don't have an account?"
                        : "Already have an account?"}
                      <button
                        type="button"
                        onClick={() => {
                          setIsLogin(!isLogin);
                          setError(null);
                          setSuccessMessage(null);
                        }}
                        className={styles.auth__formFooterLink}
                      >
                        {isLogin ? "Create an account" : "Back to sign in"}
                      </button>
                    </>
                  )}
                </p>
              </footer>
            </Motion.div>
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
