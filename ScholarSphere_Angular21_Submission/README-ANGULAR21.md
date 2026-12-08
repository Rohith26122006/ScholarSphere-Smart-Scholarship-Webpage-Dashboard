# ScholarSphere — Angular 21 + Express/MongoDB

This package contains the Angular 21 frontend migration and the existing Express/Mongoose backend. The original React frontend is retained at `docs/migration/original-react-frontend.zip` for reference and rollback.

## Run locally (Windows PowerShell)

### 1. Backend
```powershell
cd backend
Copy-Item .env.example .env
# Edit .env and set MONGO_URI, JWT_SECRET, CLIENT_URL=http://localhost:4200
npm install
npm run dev
```

### 2. Angular frontend
Open a second PowerShell terminal:
```powershell
cd frontend
npm install
npm start
```
Open `http://localhost:4200`. The dev proxy forwards `/api` requests to `http://localhost:5000`; change `frontend/proxy.conf.json` if your backend uses another port.

## Angular feature coverage in this update
- Landing page and public scholarship search/filter/sort/detail
- Student registration/login and token-based session restoration
- Scholarship save/bookmark and saved list
- Multipart scholarship application submission (up to 10 files) and withdrawal
- Student application list/status/review notes
- Notifications: list, mark one/all read, delete
- Admin scholarship creation, activate/close/delete
- Admin application review: under-review/approve/reject with review notes
- Admin user list/search, role change, activate/deactivate, delete
- Profile editing

## Important limitations
- The React source is much richer in UI components and dashboard analytics. The Angular app is a functional migration baseline, not a pixel-perfect port of every React screen.
- Chat assistant, OTP verification, forgot/reset password, document preview/download, recommendations, saved searches, recently viewed, comparison, advanced analytics widgets, and full scholarship editing are not yet migrated into Angular.
- API payloads and response shapes follow the backend routes/controllers included in this package. Confirm them against your local environment if your source branch differs.
- This environment did not complete an Angular dependency installation/build or a live MongoDB end-to-end test. Do not claim those checks passed until you run them locally.

## Build and verify before submission
```powershell
cd frontend
npm install
npm run build
```
Then run backend and frontend together and test student and admin accounts. Check browser console and backend logs for API errors.
