# Deployment Guide

This guide walks through deploying the Smart Scholarship Portal to production
using free/low-cost managed services:

- **Database**: MongoDB Atlas
- **Backend**: Render (or Railway/Fly.io - notes for alternatives included)
- **Frontend**: Vercel (or Netlify - notes included)

You don't need Docker for this path; Render/Railway/Vercel all build directly
from your Git repo. A `Dockerfile` is included in `backend/` for platforms
that prefer container-based deploys, but it hasn't been tested against a live
Docker daemon in this environment - verify it locally (`docker build .`)
before depending on it.

---

## 1. Push your code to GitHub

```bash
cd smart-scholarship-portal
git init
git add .
git commit -m "Initial commit - Smart Scholarship Portal"
git branch -M main
git remote add origin https://github.com/<your-username>/smart-scholarship-portal.git
git push -u origin main
```

---

## 2. Set up MongoDB Atlas (free tier)

1. Create an account at https://www.mongodb.com/cloud/atlas and create a free
   **M0** cluster.
2. **Database Access** -> add a database user with a strong password (save it).
3. **Network Access** -> add `0.0.0.0/0` (allow from anywhere) for simplicity,
   or your hosting provider's specific IP ranges for tighter security.
4. **Connect** -> "Drivers" -> copy the connection string. It looks like:
   ```
   mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   ```
5. Append your database name before the `?`:
   ```
   mongodb+srv://<user>:<password>@<cluster>.mongodb.net/smart_scholarship_portal?retryWrites=true&w=majority
   ```
   This is your `MONGO_URI`.

---

## 3. Deploy the backend (Render)

1. Go to https://render.com -> **New +** -> **Web Service** -> connect your
   GitHub repo.
2. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start` (or `node server.js`)
3. Add environment variables (Render dashboard -> Environment):

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `PORT` | `5000` (Render provides its own `PORT`, but the app reads `process.env.PORT` either way) |
   | `MONGO_URI` | your Atlas connection string from step 2 |
   | `JWT_SECRET` | a long random string (e.g. `openssl rand -base64 48`) |
   | `JWT_EXPIRE` | `7d` |
   | `COOKIE_EXPIRE_DAYS` | `7` |
   | `CLIENT_URL` | your frontend URL once deployed in step 4 (comma-separate multiple if needed) |
   | `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` / `EMAIL_FROM` | only if you want real emails sent (optional) |

4. Deploy. Once live, confirm the health check works:
   ```
   https://<your-backend>.onrender.com/api/health
   ```

### Important: file uploads on ephemeral hosting

Render's (and most PaaS free tiers') filesystem is **ephemeral** - anything
written to `backend/uploads/` disappears on every redeploy or restart. This
is fine for demoing the app, but for real production use of the document
upload feature (Module 5), you have two options:

- **Render persistent disks** (paid add-on) - mount a disk at `/app/uploads`.
- **Migrate to Cloudinary/S3** - the `cloudinary` package is already listed
  in `package.json` for this reason; swapping `uploadMiddleware.js`'s
  `multer.diskStorage` for a Cloudinary/S3 storage engine is a follow-up
  task, not covered in this module.

### Alternative backend hosts
- **Railway**: same env vars; set root directory to `backend`, build
  command `npm install`, start command `npm start`.
- **Fly.io**: use the included `backend/Dockerfile` with `fly launch`.

---

## 4. Deploy the frontend (Vercel)

1. Go to https://vercel.com -> **Add New** -> **Project** -> import your repo.
2. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: Vite (auto-detected)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add environment variable:

   | Key | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://<your-backend>.onrender.com/api` |

4. Deploy. `frontend/vercel.json` is already included so client-side routes
   (e.g. `/scholarships/123`) don't 404 on refresh.
5. Once deployed, copy your Vercel URL (e.g. `https://scholarship-portal.vercel.app`)
   and set it as `CLIENT_URL` on the backend (step 3), then redeploy the
   backend so CORS allows requests from it.

### Alternative frontend host: Netlify
- **Base directory**: `frontend`
- **Build command**: `npm run build`
- **Publish directory**: `frontend/dist`
- `frontend/public/_redirects` is already included for SPA routing.

---

## 5. Create your first production admin

The public `/register` endpoint can only ever create `student` accounts
(by design - see Module 2). To create an admin in production, run the seed
script **once**, pointed at your production database:

```bash
cd backend
MONGO_URI="<your Atlas connection string>" node utils/seedAdmin.js "Admin Name" "admin@yourdomain.com" "a-strong-password"
```

Run this from your local machine (with the same `MONGO_URI` as production) -
there's no need to SSH into the hosting platform.

---

## 6. Post-deploy smoke test checklist

- [ ] `GET https://<backend>/api/health` returns `200`
- [ ] Frontend loads at your Vercel/Netlify URL and shows "Backend status: ...running" on the home page
- [ ] Register a new student account -> redirected to `/dashboard`
- [ ] Log in as the seeded admin -> redirected to `/admin`
- [ ] Admin creates a scholarship with status `active`
- [ ] Student sees it on `/scholarships`, applies with document uploads
- [ ] Admin sees the application under `/admin/applications`, approves it
- [ ] Student receives an in-app notification (and email, if SMTP is configured)
- [ ] Refresh the page on a deep route (e.g. `/scholarships/<id>`) -> should **not** 404 (confirms SPA rewrite config is working)
- [ ] Confirm cookies work cross-origin: log in, refresh the page, confirm you're still logged in (tests `secure`/`sameSite` cookie settings in production)

---

## 7. Production hardening already included

These were added in this module and are already active when `NODE_ENV=production`:

| Concern | Mitigation |
|---|---|
| Common HTTP header vulnerabilities | `helmet` |
| Response size / bandwidth | `compression` |
| NoSQL injection via query/body operators | `express-mongo-sanitize` |
| Brute-force login/register attempts | `express-rate-limit` (20 req/15min on `/api/auth/login` and `/register`) |
| General API abuse | `express-rate-limit` (300 req/15min globally on `/api`) |
| Incorrect client IPs / insecure cookies behind a reverse proxy | `app.set("trust proxy", 1)` |
| Cross-origin requests from multiple frontend URLs | Comma-separated `CLIENT_URL` support in CORS config |

## 8. Known limitations / next steps beyond this build

- File uploads use local disk storage - not durable on ephemeral hosting
  (see section 3). Migrating to Cloudinary/S3 is the natural next step.
- No automated test suite (unit/integration tests) - this build was verified
  manually and via ad-hoc scripts at each module; a real production project
  should add Jest/Supertest coverage.
- No CI/CD pipeline configured - consider GitHub Actions to run tests and
  auto-deploy on push to `main`.
- Notifications are polled (30s interval) rather than pushed via WebSockets -
  fine at this scale, but a real-time upgrade (Socket.io) is a natural next
  module if instant updates become a priority.
