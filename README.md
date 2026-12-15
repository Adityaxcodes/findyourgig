# FindYourGig 🚀
### Discover Local Gigs. Connect with People. Get Things Done.

**FindYourGig** is a location-based gig marketplace designed to connect people who need tasks completed with individuals looking for flexible work opportunities nearby.

The platform allows users to discover local gigs, post opportunities, communicate directly with others, and manage their work through a single application.

🌐 **Live Website:** [findyourgig.app](https://findyourgig.app)

---

## ✨ Features

- **Secure Authentication:** Sign in using Email OTP or Google OAuth.
- **Location-Based Discovery:** Find gigs near you using geographical search and PostGIS.
- **Interactive Map:** Explore nearby opportunities through map-based discovery.
- **Gig Management:** Create, browse, and manage local work opportunities.
- **Flexible Payments:** Support for fixed and negotiable payment arrangements.
- **In-App Messaging:** Communicate directly with gig creators and workers.
- **User Profiles:** View user information, posted gigs, completed work, and ratings.
- **Privacy & Safety:** Approximate public locations, private location sharing, and report/block functionality.
- **Responsive Interface:** Access the platform across desktop and mobile devices.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | HTML5, CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL, Supabase |
| ORM | Drizzle ORM |
| Geospatial Queries | PostGIS |
| Authentication | Supabase Auth, Google OAuth |
| Testing | Vitest, Playwright |
| Deployment | Vercel, Render |
| Version Control | Git, GitHub |

## 🏗️ Architecture

FindYourGig follows a full-stack client-server architecture.

```text
             User
              |
              v
       Next.js Frontend
           (Vercel)
              |
          REST APIs
              |
              v
       Express Backend
           (Render)
              |
              v
       Supabase PostgreSQL
              |
              v
           PostGIS
```

- **Frontend:** Provides the user interface, navigation, and application interactions.
- **Backend:** Handles API requests, application logic, and database operations.
- **Database:** Stores application data using PostgreSQL.
- **PostGIS:** Enables geographical queries to discover gigs based on location.
- **Supabase Auth:** Manages authentication and user sessions.

## 📍 How It Works

1. Users sign in to the platform.
2. They discover nearby gigs based on their location.
3. Users can publish their own gigs or explore existing opportunities.
4. Interested users communicate through in-app messaging.
5. Gig creators and workers manage the progress of their work.

A single account can be used to both post gigs and find work.

## 🧪 Testing & Quality Assurance

The project incorporates multiple testing layers to improve reliability:

- Unit testing using Vitest.
- Integration testing for backend functionality.
- End-to-end testing using Playwright.
- TypeScript type checking.
- ESLint code quality checks.
- Responsive UI and accessibility testing.

## 🌐 Deployment

| Service | Platform |
|---|---|
| Frontend | [Vercel](https://vercel.com/) |
| Backend API | [Render](https://render.com/) |
| Database & Authentication | [Supabase](https://supabase.com/) |

**Live Application:** https://findyourgig.app

## 🎯 Project Objective

The goal of FindYourGig is to make local work opportunities more accessible by reducing the gap between people who need help and people who are ready to work.

It brings location-based discovery, communication, and gig management together in one platform.

## 👨‍💻 Developed By

**Aditya**  
Computer Science Engineering Student | Full-Stack Developer

[GitHub Profile](https://github.com/Adityaxcodes)

---

*Built to make finding local opportunities simpler, faster, and more accessible.*
