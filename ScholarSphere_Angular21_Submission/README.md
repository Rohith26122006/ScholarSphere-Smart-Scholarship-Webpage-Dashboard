# Smart Scholarship Portal

A MERN stack platform to discover, apply for, verify, and manage scholarships.

## Tech Stack

- **Frontend:** React.js + Vite, Tailwind CSS v4, React Router, Axios
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, JWT, bcrypt, Multer
- **Architecture:** MVC (backend), Role-Based Access Control, REST APIs

## Project Structure

```
smart-scholarship-portal/
├── backend/
│   ├── config/         # DB connection, third-party config
│   ├── controllers/    # Route handler logic
│   ├── middlewares/    # Auth, error handling, upload, validation
│   ├── models/         # Mongoose schemas
│   ├── routes/         # Express routers
│   ├── utils/          # Helper functions (token gen, email, etc.)
│   ├── uploads/         # Local file storage (documents/images)
│   ├── app.js           # Express app config
│   ├── server.js        # Entry point
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/          # Axios instance & API call functions
    │   ├── components/   # Reusable UI components
    │   ├── context/       # React Context providers (auth, etc.)
    │   ├── layouts/       # Page layout wrappers (dashboard, public)
    │   ├── pages/         # Route-level page components
    │   └── utils/         # Frontend helper functions
    └── .env.example
```

## Modules (built incrementally)

1. ✅ Project Setup & Architecture
2. ✅ Authentication (Register/Login, JWT, bcrypt)
3. ✅ Role-Based Authorization & Admin User Management
4. ✅ Scholarship Management (CRUD)
5. ✅ Application Submission + Document Upload
6. ✅ Admin Verification & Approval Workflow
7. ✅ Student & Admin Dashboards
8. ✅ Notifications
9. ✅ Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the full production deployment guide
(MongoDB Atlas, Render, Vercel/Netlify, environment variables, and a
post-deploy smoke test checklist).

## Getting Started

### Backend
```bash
cd backend
cp .env.example .env    # then fill in real values
npm install
npm run dev              # starts on http://localhost:5000
```

### Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev               # starts on http://localhost:5173
```

Requires MongoDB running locally or a MongoDB Atlas connection string in `MONGO_URI`.
