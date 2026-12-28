import { useRef, useState } from "react";
import LoginForm, { type LoginAccess } from "./LoginForm";
import PublicAccessNotice from "./PublicAccessNotice";
import PublicLandingHeader from "./PublicLandingHeader";
import PublicLandingHero from "./PublicLandingHero";
import PublicLandingHowItWorks from "./PublicLandingHowItWorks";
import PublicLandingPlatforms from "./PublicLandingPlatforms";

type PublicLandingPageProps = {
  interestFormEndpoint?: string;
  interestMailingListId?: string;
  supportEmail?: string;
  statusNotice?: string;
  loginAccess?: LoginAccess;
};

export default function PublicLandingPage({
  interestFormEndpoint = import.meta.env.VITE_LOOPS_FORM_ENDPOINT,
  interestMailingListId = import.meta.env.VITE_LOOPS_INTEREST_LIST_ID,
  supportEmail,
  statusNotice,
  loginAccess,
}: PublicLandingPageProps) {
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const activeLoginTriggerRef = useRef<HTMLButtonElement | null>(null);

  const openLogin = (trigger: HTMLButtonElement) => {
    activeLoginTriggerRef.current = trigger;
    setIsLoginOpen(true);
  };

  const closeLogin = () => {
    setIsLoginOpen(false);
    window.requestAnimationFrame(() => activeLoginTriggerRef.current?.focus());
  };

  return (
    <div className="landing-page" data-testid="public-landing-page">
      <div className="landing-page__frame">
        <a
          className="landing-skip-link"
          href="#landing-main-content"
          onClick={() => {
            window.requestAnimationFrame(() => {
              document.getElementById("landing-main-content")?.focus();
            });
          }}
        >
          Skip to main content
        </a>
        <PublicLandingHeader
          isLoginOpen={isLoginOpen}
          onLoginOpen={openLogin}
        />
        {statusNotice && (
          <p className="auth-message auth-error" role="alert">
            {statusNotice}
          </p>
        )}
        <div
          id="landing-main-content"
          className="landing-page__content"
          tabIndex={-1}
        >
          <PublicLandingHero />
          <PublicLandingHowItWorks />
          <PublicLandingPlatforms
            isLoginOpen={isLoginOpen}
            onLoginOpen={openLogin}
          />
          <PublicAccessNotice
            interestFormEndpoint={interestFormEndpoint}
            interestMailingListId={interestMailingListId}
            supportEmail={supportEmail}
          />
        </div>
      </div>
      {isLoginOpen && <LoginForm access={loginAccess} onClose={closeLogin} />}
    </div>
  );
}
