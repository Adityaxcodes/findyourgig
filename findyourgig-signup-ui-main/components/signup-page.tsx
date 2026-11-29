import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Check, Sparkles } from 'lucide-react'

const benefits = ['Discover work that feels like you', 'Meet people who get your craft', 'Make your next move, together']

export default function SignupPage() {
  return (
    <main className="signup-shell">
      <header className="signup-header">
        <Link className="brand-lockup" href="/" aria-label="FindYourGig home">
          <span className="brand-mark" aria-hidden="true"><span /><span /><span /></span>
          <span className="brand-name">findyourgig<span>.</span></span>
        </Link>
        <div className="header-note"><span className="online-dot" /> Your next chapter starts here</div>
      </header>

      <div className="signup-layout">
        <section className="signup-story" aria-labelledby="story-heading">
          <div className="story-topline"><Sparkles size={15} strokeWidth={1.8} /> THE WORK IS BETTER TOGETHER</div>
          <h1 id="story-heading">Good things<br />happen when<br /><em>you find your</em><br /><em>people.</em></h1>
          <p className="story-copy">A place for the people behind the work. Find your crew, your next gig, and a little more of what makes it all worth it.</p>
          <ul className="benefit-list">
            {benefits.map((benefit) => <li key={benefit}><span className="benefit-check"><Check size={13} strokeWidth={2.5} /></span>{benefit}</li>)}
          </ul>
          <div className="story-art" aria-hidden="true">
            <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
            <div className="art-sun" />
            <div className="art-note note-one">make<br />something<br /><strong>matter.</strong></div>
            <div className="art-note note-two">✳</div>
            <div className="art-caption">A good place to begin <span>↗</span></div>
          </div>
          <div className="story-footer"><span>BUILT FOR THE DOERS</span><span>01 — 04</span></div>
        </section>

        <section className="signup-panel" aria-labelledby="signup-heading">
          <div className="form-kicker">YOUR PEOPLE ARE OUT THERE</div>
          <h2 id="signup-heading">Find your people.<br /><span>Get started.</span></h2>
          <p className="form-intro">Create your account and make room for what&apos;s next.</p>

          <div className="signup-fields">
            <label className="signup-field" htmlFor="full-name">
              <span>Full name</span>
              <input id="full-name" name="full-name" type="text" placeholder="e.g. Alex Morgan" autoComplete="name" />
            </label>
            <label className="signup-field" htmlFor="phone-number">
              <span>Phone number</span>
              <div className="phone-input-wrap">
                <select aria-label="Country calling code" defaultValue="+91" name="country-code">
                  <option value="+91">🇮🇳 &nbsp; +91</option>
                  <option value="+1">🇺🇸 &nbsp; +1</option>
                  <option value="+44">🇬🇧 &nbsp; +44</option>
                  <option value="+61">🇦🇺 &nbsp; +61</option>
                </select>
                <span className="phone-divider" aria-hidden="true" />
                <input id="phone-number" name="phone-number" type="tel" placeholder="00000 00000" autoComplete="tel-national" inputMode="tel" />
              </div>
            </label>
          </div>

          <button className="create-account-button" type="button">
            <span>Create Account</span><span className="button-arrow"><ArrowRight size={17} strokeWidth={1.8} /></span>
          </button>
          <p className="login-prompt">Already have an account? <a href="#login">Log in <ArrowUpRight size={13} /></a></p>

          <div className="form-bottom-note"><span className="mini-spark">✳</span><span>Made for the ones who make things happen.</span></div>
        </section>
      </div>
      <footer className="page-footer"><span>© FINDYOURGIG 2025</span><span>GOOD WORK. GOOD PEOPLE.</span><a href="#privacy">PRIVACY & TERMS</a></footer>
    </main>
  )
}
