'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CalendarDays,
  Compass,
  Heart,
  LogOut,
  ShoppingBag,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'

const features = [
  {
    icon: CalendarDays,
    number: '01',
    title: 'Announcements',
    description: "Share useful updates, discover what's happening, and stay in the loop locally.",
    tag: 'GOOD TO KNOW',
    className: 'feature-sage',
  },
  {
    icon: ShoppingBag,
    number: '02',
    title: 'Marketplace',
    description: 'Find something you love or give a good find a new home.',
    tag: 'PASS IT ON',
    className: 'feature-olive',
  },
  {
    icon: Wrench,
    number: '03',
    title: 'Services & gigs',
    description: 'Offer what you do best, find a helping hand, or turn your skills into extra income.',
    tag: 'MAKE IT HAPPEN',
    className: 'feature-black',
  },
  {
    icon: Compass,
    number: '04',
    title: 'Local resources',
    description: 'Discover useful spots, services, and know-how close to home.',
    tag: 'JUST AROUND THE CORNER',
    className: 'feature-sage',
  },
  {
    icon: Users,
    number: '05',
    title: 'Communities',
    description: 'Find people who share your interests, passions, and very specific kind of weird.',
    tag: 'BETTER TOGETHER',
    className: 'feature-black',
  },
  {
    icon: BriefcaseBusiness,
    number: '06',
    title: 'Collaboration groups',
    description: 'Bring good ideas to life with people who are ready to build alongside you.',
    tag: 'DREAM IT, DO IT',
    className: 'feature-olive',
  },
]

function Brand({ light = false }: { light?: boolean }) {
  return (
    <a className={`brand${light ? ' brand-light' : ''}`} href="#top" aria-label="Maggie home">
      <span className="brand-mark">fyg</span>
      <span>findyourgig</span>
      <span className="brand-period">.</span>
    </a>
  )
}

function HeroCollage() {
  return (
    <div className="collage" aria-label="A preview of the Maggie community and marketplace">
      <div className="collage-orbit orbit-one" />
      <div className="collage-orbit orbit-two" />
      <div className="collage-note note-top">
        <span className="note-dot" /> good things, close by
      </div>
      <article className="preview-card announcement-card">
        <div className="card-topline">
          <span className="mini-brand">
            m<span>.</span>
          </span>
          <span className="pill">LOCAL UPDATE</span>
        </div>
        <div className="announcement-icon">
          <CalendarDays size={17} />
        </div>
        <p className="preview-eyebrow">TODAY · 10:42 AM</p>
        <h3>
          Market this
          <br />
          weekend!
        </h3>
        <p className="preview-copy">Local makers, fresh finds &amp; friendly faces. See you there?</p>
        <div className="card-foot">
          <span className="avatar-stack">
            <i>J</i>
            <i>M</i>
            <i>A</i>
          </span>
          <span>12 interested</span>
          <ArrowUpRight size={15} />
        </div>
      </article>
      <article className="preview-card market-card">
        <div className="market-art">
          <span className="market-spark">✳</span>
          <div className="book-stack">
            <span />
            <span />
            <span />
          </div>
          <div className="market-sticker">
            GOOD
            <br />
            AS NEW
          </div>
        </div>
        <div className="market-info">
          <span className="preview-eyebrow">MARKETPLACE · 2H AGO</span>
          <h3>Vintage finds, take two</h3>
          <div className="market-price">
            <strong>$18</strong>
            <span>by Maya L.</span>
            <Heart size={16} />
          </div>
        </div>
      </article>
      <article className="preview-card message-card">
        <div className="message-head">
          <span className="message-avatars">✦</span>
          <span>
            <strong>Creative circle</strong>
            <small>Community · 24 online</small>
          </span>
          <span className="online-dot" />
        </div>
        <p className="chat-bubble">anyone up for a coffee and creative catch-up? ☕</p>
        <div className="chat-reply">
          Count me in! <span>♡ 3</span>
        </div>
        <div className="message-input">
          Say something nice… <ArrowRight size={14} />
        </div>
      </article>
      <div className="collage-sticker">
        <Sparkles size={15} />
        <span>
          made for
          <br />
          everyday life
        </span>
      </div>
      <div className="collage-note note-bottom">
        <span className="online-dot" /> 1,204 people nearby
      </div>
    </div>
  )
}

export default function FindYourGigLanding() {
  return (
    <main id="top">
      {/* Nav */}
      <nav className="navbar wrap" aria-label="Main navigation">
        <Brand />
        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#about">About</a>
        </div>
        <div className="nav-actions">
          <Link className="login-link" href="/login">
            Log in
          </Link>
          <Link className="button button-dark button-nav" href="/signup">
            Sign up <ArrowUpRight size={15} />
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="hero wrap">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" /> EVERYDAY LIFE, IN GOOD COMPANY
          </div>
          <h1>
            Everything you need. <em>All in one place.</em>
          </h1>
          <p className="hero-desc">
            Discover products, exchange services, explore local resources and connect with communities that matter to you.
          </p>
          <div className="hero-actions">
            <Link className="button button-dark" href="/signup">
              Get started <ArrowUpRight size={16} />
            </Link>
            <a className="text-link" href="#features">
              Explore Maggie <ArrowDownRight size={17} />
            </a>
          </div>
          <div className="hero-proof">
            <span className="proof-avatars">
              <i>J</i>
              <i>M</i>
              <i>S</i>
              <i>+</i>
            </span>
            <span>A little more connected, every day.</span>
          </div>
        </div>
        <HeroCollage />
        <a className="scroll-cue" href="#about" aria-label="Scroll to learn about Maggie">
          <ArrowDown size={16} />
        </a>
      </section>

      {/* Intro / About */}
      <section className="intro" id="about">
        <div className="wrap intro-inner">
          <span className="section-kicker">A LITTLE ABOUT US</span>
          <p className="intro-statement">
            Everyday life is full of things to discover, share, and <span>do together.</span>
          </p>
          <div className="intro-bottom">
            <p>
              Maggie brings people, products, services, and local know-how together — making it easier to discover
              something useful, offer what you know, and find your people.
            </p>
            <span className="intro-flower">✳</span>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="features-section wrap" id="features">
        <div className="section-heading">
          <div>
            <span className="section-kicker">THE GOOD STUFF</span>
            <h2>
              More ways to discover.
              <br />
              <em>More ways to connect.</em>
            </h2>
          </div>
          <p>A few ways to find what you need — and share what you have.</p>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, number, title, description, tag, className }) => (
            <article className={`feature-card ${className}`} key={number}>
              <div className="feature-top">
                <span>{number} / 06</span>
                <Icon size={21} strokeWidth={1.5} />
              </div>
              <span className="feature-tag">{tag}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              <a href="#join" className="feature-arrow" aria-label={`Explore ${title}`}>
                <ArrowUpRight size={18} />
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* Community */}
      <section className="community">
        <div className="wrap community-inner">
          <div className="community-art" aria-hidden="true">
            <div className="community-sun">✳</div>
            <div className="community-ring ring-a" />
            <div className="community-ring ring-b" />
            <div className="community-word">
              your
              <br />
              people<span>.</span>
            </div>
            <div className="community-badge">
              <Users size={16} />
              <span>
                good things
                <br />
                grow together
              </span>
            </div>
            <span className="community-scribble">✳</span>
          </div>
          <div className="community-copy">
            <span className="section-kicker">PEOPLE MAKE IT HAPPEN</span>
            <h2>
              Built around people.
              <br />
              <em>Powered by community.</em>
            </h2>
            <p>
              Find your people, make room for good ideas, and turn shared interests into something meaningful — nearby or
              anywhere.
            </p>
            <a className="text-link" href="#join">
              Explore communities <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="final-cta wrap" id="join">
        <span className="section-kicker">MAKE IT YOURS</span>
        <h2>
          Your world.
          <br />
          <em>Your marketplace.</em>
          <br />
          Your Maggie.
        </h2>
        <p>Find your next good thing.</p>
        <div className="cta-actions">
          <Link className="button button-light" href="/signup">
            Sign up <ArrowUpRight size={16} />
          </Link>
          <Link className="cta-login" href="/login">
            Already a member?{' '}
            <span>
              Log in <ArrowRight size={14} />
            </span>
          </Link>
        </div>
        <div className="cta-flower flower-left">✳</div>
        <div className="cta-flower flower-right">✳</div>
      </section>

      {/* Footer */}
      <footer className="footer">
        <div className="footer-inner wrap">
          <div className="footer-top">
            <Brand light />
            <p className="footer-note">A community for all the things that make life yours.</p>
            <Sparkles className="footer-spark" size={26} aria-hidden="true" />
          </div>
          <div className="footer-main">
            <h2 className="footer-headline">
              Find what you need.
              <br />
              Share what you love.
            </h2>
            <a className="footer-circle-link" href="#join" aria-label="Get started with Maggie">
              <ArrowUpRight size={23} />
            </a>
          </div>
          <div className="footer-bottom">
            <span className="copyright">© 2026 Maggie</span>
            <div className="footer-links">
              <a href="#features">Features</a>
              <a href="#about">About</a>
              <a href="mailto:hello@findyourgig.com">
                Say hello <ArrowUpRight size={13} />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </main>
  )
}
