# Quick Tricks Platform

Ek full-stack coaching/course-selling platform — **AppX / Classplus jaisa**, lekin khud ke code se bana hua. Frontend, backend, aur database sab ek hi Node.js project me integrated hain.

## Tech Stack (single technology, zero external packages)

| Layer      | Technology |
|------------|------------|
| Backend    | Node.js — `node:http` (built-in web server, no Express) |
| Database   | Node.js — `node:sqlite` (built-in SQLite, no external DB server) |
| Auth       | `node:crypto` (scrypt password hashing + random session tokens) |
| Frontend   | Vanilla HTML / CSS / JavaScript (no React/build step) |

Isliye **`npm install` ki zaroorat nahi hai** — sirf Node.js v22.5+ chahiye (jisme `node:sqlite` built-in hai).

## Run karna

```bash
node server.js
```

Browser me kholiye: **http://localhost:3000**

Database file khud-ba-khud ban jayegi: `data/quicktricks.db` (pehli run pe seed data ke saath — 6 demo courses, admin user, testimonials).

## PWA — works as a website AND an installable mobile app

This is a **Progressive Web App**. Same code, same server — but on a phone, the browser can install it like a native app.

- 📲 **Installable** — on Android (Chrome/Edge) an "Install App" button appears automatically (bottom-left) once served over `https://` or `localhost`; on iOS Safari, use Share → "Add to Home Screen". Once installed it opens full-screen with its own icon, no browser address bar.
- 📡 **Works offline (partially)** — a service worker caches the app shell (pages, CSS, JS, icons) after your first visit, so previously-opened pages still load with no connection. Live data (courses, login, progress) always needs the network — offline you'll see a friendly offline page instead of a broken one.
- 📱 **Fully responsive** — nav collapses into a hamburger menu, every multi-column form/table becomes single-column and horizontally scrollable on small screens, so admin panels and forms don't break on a phone.

> **Note:** installability requires HTTPS in production (or `localhost` while developing). If you deploy this, put it behind a host that gives you a free TLS certificate (Render, Railway, Vercel, etc.) or your own reverse proxy with Let's Encrypt.

## Login details (seeded)

- **Admin:** `admin@quicktricks.local` / `admin123` — admin panel (`/admin.html`) access karne ke liye
- Naya student account `/register.html` se khud bana sakte hain

## Features

- 🏠 Homepage — hero, interactive "speed trick" demo, featured courses, testimonials, contact form
- 📚 Courses listing + search + category filter chips
- 📄 Course detail page — lessons (with free-preview unlocking), star ratings & reviews, wishlist button, coupon code box, one-click enroll (mock payment)
- 🔐 Register / Login / Logout — real password hashing + session tokens
- 📱 Responsive nav with a working mobile hamburger menu
- 🎓 Student dashboard — "My Courses" with a live lesson-completion progress bar + order history (amount paid, coupon used) + post a testimonial
- ✅ Lesson tracking — enrolled students mark lessons complete; first lesson of a course can be a free preview visible to everyone
- ⭐ Reviews & ratings — enrolled students rate/review a course; average shown on cards
- 🧠 Daily Free Quiz — MCQ quiz with instant scoring, correct/incorrect highlighting, and a leaderboard
- 🏷️ Coupon codes — apply a discount code at checkout, price recalculates live, amount actually paid is stored per enrollment
- ❤️ Wishlist — save courses for later, dedicated wishlist page
- 🎓 Completion certificate — auto-unlocks once all lessons in a course are marked done; printable/PDF-able certificate page
- 👤 Profile page — update name, change password
- 🛠️ Admin panel — live stats + total revenue, add/edit/delete courses, manage lessons (incl. free-preview flag), view enrolled students per course, revenue/enrollment report with CSV export, manage coupons, manage quiz questions, promote/demote users to admin, moderate (delete) testimonials & reviews, view contact-form messages

## Project structure

```
quick-tricks-platform/
├── server.js          # HTTP server + REST API routes
├── db.js              # SQLite schema, seed data, auth helpers
├── package.json
├── data/               # SQLite database file lives here (auto-created)
└── public/             # Frontend (served as static files)
    ├── index.html / courses.html / course.html
    ├── login.html / register.html / dashboard.html / profile.html / quiz.html
    ├── wishlist.html / certificate.html / admin.html / offline.html
    ├── manifest.json      # PWA app metadata (name, icons, colors)
    ├── service-worker.js  # Offline caching + installability
    ├── icons/             # App icons (192, 512, maskable, apple-touch, favicon)
    ├── css/style.css
    └── js/  (api.js, auth.js, home.js, courses.js, course.js, dashboard.js, profile.js, quiz.js, wishlist.js, certificate.js, admin.js)
```

## REST API reference

| Method | Route                              | Auth   | Description |
|--------|-------------------------------------|--------|--------------|
| POST   | `/api/register`                     | —      | Create account, returns token |
| POST   | `/api/login`                        | —      | Log in, returns token |
| POST   | `/api/logout`                       | user   | Invalidate session |
| GET    | `/api/me`                           | user   | Current user info |
| PUT    | `/api/me`                           | user   | Update name |
| POST   | `/api/me/password`                  | user   | Change password |
| GET    | `/api/courses`                      | —      | List all courses (with rating avg/count) |
| GET    | `/api/courses/:id`                  | —      | Single course |
| GET    | `/api/courses/:id/lessons`          | opt.   | Lessons; free-preview lessons unlocked for everyone, rest gated to enrolled |
| GET    | `/api/courses/:id/reviews`          | —      | List reviews for a course |
| POST   | `/api/courses/:id/reviews`          | user*  | Add/update your review (*must be enrolled) |
| GET    | `/api/courses/:id/certificate`      | user*  | Certificate eligibility + data (*must be enrolled) |
| POST   | `/api/enroll/:id`                   | user   | Enroll in a course (body: `{ couponCode? }`) |
| POST   | `/api/lessons/:id/complete`         | user*  | Mark a lesson complete (*must be enrolled) |
| GET    | `/api/my-courses`                   | user   | Enrolled courses with lesson progress + certificate flag |
| GET    | `/api/my-orders`                    | user   | Order/payment history |
| GET    | `/api/wishlist`                     | user   | List saved courses |
| POST   | `/api/wishlist/:id`                 | user   | Save a course |
| DELETE | `/api/wishlist/:id`                 | user   | Remove a saved course |
| POST   | `/api/coupons/validate`             | —      | Check a coupon code |
| GET    | `/api/quiz`                         | —      | Get the daily quiz + questions |
| POST   | `/api/quiz/:id/attempt`             | user   | Submit answers, get score |
| GET    | `/api/quiz/leaderboard`             | —      | Top 10 quiz scores |
| GET    | `/api/testimonials`                 | —      | List testimonials |
| POST   | `/api/testimonials`                 | user   | Post a testimonial |
| POST   | `/api/contact`                      | —      | Submit contact form |
| POST   | `/api/admin/courses`                | admin  | Create course |
| PUT    | `/api/admin/courses/:id`            | admin  | Edit course |
| DELETE | `/api/admin/courses/:id`            | admin  | Delete course |
| GET    | `/api/admin/courses/:id/students`   | admin  | Students enrolled in a course |
| POST   | `/api/admin/courses/:id/lessons`    | admin  | Add a lesson |
| DELETE | `/api/admin/lessons/:id`            | admin  | Delete a lesson |
| GET    | `/api/admin/users`                  | admin  | List all users |
| POST   | `/api/admin/users/:id/toggle-admin` | admin  | Promote/demote a user |
| GET    | `/api/admin/coupons`                | admin  | List coupons |
| POST   | `/api/admin/coupons`                | admin  | Create coupon |
| DELETE | `/api/admin/coupons/:id`            | admin  | Delete coupon |
| GET    | `/api/admin/quiz-questions`         | admin  | List quiz questions |
| POST   | `/api/admin/quiz-questions`         | admin  | Add quiz question |
| DELETE | `/api/admin/quiz-questions/:id`     | admin  | Delete quiz question |
| GET    | `/api/admin/enrollments`            | admin  | Full revenue/enrollment report |
| DELETE | `/api/admin/testimonials/:id`       | admin  | Moderate — delete a testimonial |
| GET    | `/api/admin/reviews`                | admin  | List all reviews (moderation) |
| DELETE | `/api/admin/reviews/:id`            | admin  | Moderate — delete a review |
| GET    | `/api/admin/stats`                  | admin  | Dashboard counts + total revenue |
| GET    | `/api/admin/messages`               | admin  | Contact messages |

## Demo coupons (seeded)

`WELCOME10` (10% off), `RAILWAY20` (20% off) — try them on the course detail page.

## Aage kya badha sakte hain (production ke liye)

Ye ek **learning/starter foundation** hai — asli AppX jaisa business banane ke liye aage ye add karna hoga:
- Real payment gateway (Razorpay / Cashfree) — abhi enroll sirf "mock payment" karta hai
- Video hosting/streaming (Cloudflare Stream, AWS S3 + CloudFront, Bunny.net)
- Email/SMS notifications (enrollment confirmation, OTP login)
- Mobile apps (React Native / Flutter) hitting the same REST API
- Production database (Postgres/MySQL) — SQLite yahan simplicity ke liye hai, kaafi users tak chalega lekin large scale ke liye migrate karna hoga
- HTTPS + proper hosting (Railway, Render, VPS) instead of `localhost`
