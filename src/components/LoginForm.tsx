import { useState, useRef, useEffect } from "react";
export type LoginAccess = "pending" | "ready" | { message: string; retry: () => void };

type LoginMode = "login" | "reset";

type LoginFormProps = {
  initialMode?: LoginMode;
  access?: LoginAccess;
  onClose: () => void;
};

const validEmailAddress = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordResetSuccessMessage =
  "If an account exists for that email address, a password reset link will arrive shortly. Check your spam folder if you do not see it.";

const getSubmitLabel = (mode: LoginMode, isSubmitting: boolean): string => {
  if (isSubmitting) {
    return mode === "login" ? "Logging in..." : "Sending...";
  }

  return mode === "login" ? "Log in" : "Send reset link";
};

const LoginForm = ({ initialMode = "login", access = "ready", onClose }: LoginFormProps) => {
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submissionInFlightRef = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (access !== "ready" || submissionInFlightRef.current) return;

    setError(null);
    const email = emailAddress.trim();

    if (!validEmailAddress.test(email)) {
      setError("Enter a valid email address.");
      emailRef.current?.focus();
      return;
    }

    if (mode === "login" && !password) {
      setError("Enter your password.");
      passwordRef.current?.focus();
      return;
    }

    submissionInFlightRef.current = true;
    setIsSubmitting(true);

    try {
      const { requestPasswordReset, signIn } = await import("../services/authService");
      if (mode === "reset") {
        await requestPasswordReset(email);
        setResetRequested(true);
      } else {
        await signIn(email, password);
        onClose();
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "We could not complete that request. Please try again.",
      );
    } finally {
      submissionInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const clearError = () => setError(null);

  const showPasswordReset = () => {
    setMode("reset");
    setPassword("");
    setError(null);
    setResetRequested(false);
    emailRef.current?.focus();
  };

  const showLogin = () => {
    setMode("login");
    setError(null);
    setResetRequested(false);
    emailRef.current?.focus();
  };

  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        !isSubmitting &&
        formRef.current &&
        !formRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (!isSubmitting && event.key === "Escape") onClose();
    };

    const keepFocusInsideDialog = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !formRef.current) return;

      const focusableElements = Array.from(
        formRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );

      if (focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    document.addEventListener("keydown", keepFocusInsideDialog);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("keydown", keepFocusInsideDialog);
    };
  }, [isSubmitting, onClose]);

  return (
    <div
      ref={formRef}
      id="existing-account-login"
      className="login-popup"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-title"
    >
      <form
        aria-busy={isSubmitting}
        aria-labelledby="login-title"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="login-popup-header">
          <h2 id="login-title">
            {mode === "login" ? "Existing account login" : "Reset your password"}
          </h2>
          <button
            type="button"
            className="login-close"
            aria-label={
              mode === "login" ? "Close login" : "Close password reset"
            }
            disabled={isSubmitting}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {mode === "login" ? (
          <p className="login-help">
            Account creation is closed. This login is only for existing account
            holders.
          </p>
        ) : (
          <p className="login-help">
            Enter the email address for your existing Marathoner account.
          </p>
        )}
        {error && (
          <div id="login-error" className="error" role="alert">
            {error}
          </div>
        )}
        {resetRequested ? (
          <>
            <p className="login-success" role="status">
              {passwordResetSuccessMessage}
            </p>
            <button
              className="login-secondary"
              type="button"
              onClick={showLogin}
            >
              Back to login
            </button>
          </>
        ) : (
          <>
            <label htmlFor="login-email">Email</label>
            <input
              ref={emailRef}
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              aria-describedby={error ? "login-error" : undefined}
              value={emailAddress}
              disabled={isSubmitting}
              onChange={(e) => {
                setEmailAddress(e.target.value);
                clearError();
              }}
              required
            />
            {mode === "login" && (
              <>
                <label htmlFor="login-password">Password</label>
                <input
                  ref={passwordRef}
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  aria-describedby={error ? "login-error" : undefined}
                  value={password}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearError();
                  }}
                  required
                />
              </>
            )}
            {typeof access === "object" ? (
              <>
                <p role="alert">{access.message}</p>
                <button className="login-submit" type="button" onClick={access.retry}>
                  Try again
                </button>
              </>
            ) : (
              <button
                className="login-submit"
                type="submit"
                disabled={isSubmitting || access === "pending"}
              >
                {access === "pending" ? "Connecting…" : getSubmitLabel(mode, isSubmitting)}
              </button>
            )}
            <button
              className="login-secondary"
              type="button"
              disabled={isSubmitting}
              onClick={mode === "login" ? showPasswordReset : showLogin}
            >
              {mode === "login" ? "Forgot password?" : "Back to login"}
            </button>
          </>
        )}
      </form>
    </div>
  );
};

export default LoginForm;
