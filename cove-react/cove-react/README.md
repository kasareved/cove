# Cove – React frontend

    npm install
    npm run dev      # http://localhost:5173, /api proxied to http://localhost:5000
    npm run build

Until your Express routes exist, every page falls back to demo data (see src/lib/api.js).

## API your backend should provide (multipart/form-data, field `resume`)
- POST /api/resume/rate        -> { score, good: [], fix: [] }
- POST /api/resume/improve     -> { tips: [{ t, b, a }] }
- POST /api/interview/questions (+ role, minutes) -> { questions: [] }

## Structure
- src/context/ResumeContext.jsx  resume file, role, duration, history
- src/pages/                     Home, Rate, Improve, Setup, Session
- src/components/                Ocean (pixel islands), Orb (voice visual), Checklist
- src/lib/api.js                 fetch helper with demo fallback
Camera, microphone and speech need HTTPS (or localhost). Voice answers/captions work in Chrome and Edge.
