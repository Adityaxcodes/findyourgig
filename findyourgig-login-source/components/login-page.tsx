import { ArrowRight, BriefcaseBusiness, Sparkles } from 'lucide-react'

function BrandMark() {
  return (
    <a className="brand" href="/" aria-label="FindYourGig home">
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="brand-name">findyourgig<span>.</span></span>
    </a>
  )
}

function OpportunityCard() {
  return (
    <div className="opportunity-card" aria-hidden="true">
      <div className="opportunity-topline">
        <span className="opportunity-icon"><BriefcaseBusiness size={17} strokeWidth={1.8} /></span>
        <span className="opportunity-status"><span /> YOUR NEXT CHAPTER</span>
      </div>
      <div className="opportunity-title">Make room<br />for <em>what&apos;s next.</em></div>
      <div className="opportunity-bottom">
        <div className="avatar-stack"><i>R</i><i>A</i><i>M</i><b>+</b></div>
        <span>Good work starts<br />with the right connection.</span>
      </div>
      <span className="card-sparkle"><Sparkles size={21} /></span>
    </div>
  )
}

export function LoginPage() {
  return (
    <main className="login-shell">
      <section className="story-panel" aria-label="Find your next opportunity">
        <div className="story-inner">
          <BrandMark />
          <div className="story-copy">
            <p className="eyebrow"><span /> YOUR TALENT. YOUR TERMS.</p>
            <h1>Good things<br />happen when<br />you <em>show up.</em></h1>
            <p className="story-description">A place for the people who make every moment matter — and the opportunities that find them.</p>
            <OpportunityCard />
          </div>
          <p className="story-footer">A better way to find your next gig.</p>
        </div>
        <div className="story-orb story-orb-one" />
        <div className="story-orb story-orb-two" />
      </section>

      <section className="form-panel" aria-labelledby="welcome-title">
        <div className="mobile-brand"><BrandMark /></div>
        <div className="login-content">
          <p className="form-kicker">GOOD TO HAVE YOU BACK</p>
          <h2 id="welcome-title">Welcome back<span>.</span></h2>
          <p className="form-description">Pick up right where you left off. Your next opportunity is waiting.</p>

          <div className="login-fields">
            <label className="field-label" htmlFor="phone">Phone number</label>
            <div className="phone-field">
              <label className="country-select-label" htmlFor="country-code">Country code</label>
              <select id="country-code" className="country-select" defaultValue="+91" aria-label="Country calling code">
                <option value="+91">IN&nbsp; +91</option>
                <option value="+1">US&nbsp; +1</option>
                <option value="+44">UK&nbsp; +44</option>
                <option value="+61">AU&nbsp; +61</option>
              </select>
              <span className="field-divider" aria-hidden="true" />
              <input id="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="Your phone number" />
            </div>
            <p className="field-hint">We&apos;ll use this number to help you get back into your account.</p>
            <button className="continue-button" type="button">Continue <ArrowRight size={18} strokeWidth={1.8} /></button>
          </div>

          <div className="signup-prompt">New to FindYourGig? <a href="/signup">Create an account <ArrowRight size={14} /></a></div>
        </div>
        <p className="legal-note">By continuing, you agree to our <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>
      </section>
    </main>
  )
}
