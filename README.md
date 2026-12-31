# SAMJO AI

Understand any topic through a short filmed story, in your own language.

## How it works

1. The student signs in and types a topic, their field, current year and answer language. The last three are remembered.
2. They pick a level: **Beginner** (no idea), **Intermediate** (heard of it) or **Master** (wants the exact concept).
3. SAMJO shows, in this order: a story played by realistic characters, how the topic really works, how each part of the story matches the topic, and the actual concept.
4. A 10-mark test on the topic follows: ten questions, one mark each, with the right answers explained. A new test asks new questions.
5. Doubts can be asked under the lesson. Lessons, doubts and marks are saved in History.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Copy `.env.example` to `.env` first and add your `GEMINI_API_KEY`. The key stays on the server.

### Test without touching the live database

Needs Java and the Firebase CLI. Run these in two terminals:

```bash
npm run emulators
npm run dev:local
```

## Before going live

- Deploy the database rules, or doubts will only be saved on the student's own device:
  `firebase deploy --only firestore:rules --project <your-project-id>`
- In Firebase Console, under Authentication: turn on Google and Email/Password, and add your web address to Authorized domains.
- Cloud Run: `gcloud run deploy samjo-ai --source . --region us-central1 --allow-unauthenticated --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest`

## Where things are

| Path | What it does |
| --- | --- |
| `server.ts` | Checks sign-in, limits requests, asks Gemini for lessons and answers |
| `plots.ts` | Starting points for stories; keeps a new story different from the student's last ones |
| `src/types/samjo.ts` | Levels, languages, and everything the AI can put on stage |
| `src/stage3d/` | The film set: people, 21 places with their light and furniture, objects, movements, camera shots |
| `src/lib/look.ts`, `src/lib/ideas.ts` | Colours of places and levels; suggested topics |
| `public/stage/` | The people, motions and photographs it uses, with their licences in `CREDITS.txt` |
| `src/components/stage/` | Puts the scene on the page; devices without 3D see the photograph |
| `src/pages/` | Sign in, home, lesson, history |
| `src/services/lessons.ts` | Saving and loading history |
