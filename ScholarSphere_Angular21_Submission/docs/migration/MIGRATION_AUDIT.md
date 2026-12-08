# Migration audit and submission checklist

## Included
Angular standalone SPA, Express backend, MongoDB/Mongoose models, auth interceptor, API service, responsive styles, original React archive, setup/deployment notes.

## Implemented in Angular
Public scholarship discovery; student auth; scholarship details; save/unsave and saved list; application upload and withdrawal; student application tracking; notifications; admin scholarship creation/status/deletion; admin application review; admin user administration; profile editing.

## Not yet migrated
Chat assistant, OTP/email verification screens, forgot/reset password, document download/preview, AI recommendations, saved searches, recently viewed strip, compare modal, full scholarship edit form, dashboard analytics charts and advanced widgets.

## Verification status
- ZIP integrity: to be checked after packaging.
- Angular dependency install/build: NOT VERIFIED in this environment.
- Browser UI/e2e: NOT VERIFIED.
- MongoDB integration: NOT VERIFIED.
- Backend source preserved: YES.
- Original React source preserved: YES.

## Before submitting
1. Configure backend `.env` using your own MongoDB URI and a strong JWT secret. Never submit secrets.
2. Start backend and frontend.
3. Run `npm run build` in `frontend`.
4. Test registration/login, browse, save, apply with files, withdraw, notifications, profile update.
5. Test admin create/activate/close scholarship, review application, role/status management.
6. Check backend authorization by trying student-only/admin-only routes with the wrong role.
7. Remove local `.env`, `node_modules`, uploads containing personal data, and test credentials from the final archive.
