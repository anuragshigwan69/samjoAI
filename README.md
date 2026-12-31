<p align="center">
  <img src="docs/images/banner.webp" alt="SAMJO AI: understand any topic through a story" width="100%">
</p>

<p align="center"><b>If you can imagine it, you can understand it.</b></p>

<p align="center">
  <img alt="Google Gemini" src="https://img.shields.io/badge/Google_Gemini-8E1022?style=flat-square&logo=googlegemini&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React_19-8E1022?style=flat-square&logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-8E1022?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-8E1022?style=flat-square&logo=threedotjs&logoColor=white">
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase-8E1022?style=flat-square&logo=firebase&logoColor=white">
</p>

<p align="center">
  <a href="#a-lesson-step-by-step">A lesson</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-is-built">How it is built</a> ·
  <a href="#run-it-yourself">Run it</a> ·
  <a href="#deploy">Deploy</a>
</p>

Textbooks start with the definition. SAMJO starts with a story.

A student types any topic, and SAMJO turns it into a short 3D story with realistic characters. Every scene stands for one part of the topic. SAMJO then teaches each part in full, with diagrams, real examples and worked problems, and checks understanding with a 10-mark test. All of it works in English and nine Indian languages.

![A scene from a lesson on recursion: two people at an office table look at a growing stack of manuals, with the matching part of the topic named below](docs/images/story.webp)

<p align="center"><sub>A lesson on recursion. The manuals pile up like function calls waiting on the call stack.</sub></p>

## A lesson, step by step

### 1. Pick a topic and a level

The student enters a topic, their field, their year and a language. Then they say how well they already know it.

| Level | The student says | What they get |
| --- | --- | --- |
| **Beginner** | "I have no idea about it" | The whole topic from zero, in plain words |
| **Intermediate** | "I've heard of it, but it's not clear" | The whole topic with proper terms, and the usual confusions cleared up |
| **Master** | "I know it, I want the exact concept" | Exact definitions, conditions, derivations and edge cases |

<table>
  <tr>
    <td width="50%"><img src="docs/images/home.webp" alt="Home page, where the student types a topic"></td>
    <td width="50%"><img src="docs/images/levels.webp" alt="Choosing between Beginner, Intermediate and Master"></td>
  </tr>
</table>

### 2. Watch the story, then connect it to the topic

Under every scene is the part of the topic it stands for. In the lesson, each part shows its scene again with the reason they match.

![A stack of manuals from the story next to the activation records it stands for, with a real example, how the part connects and where students go wrong](docs/images/match.webp)

### 3. Learn the actual concept

First comes the whole topic at a glance: its definition, all its parts and how they connect.

![The whole topic of recursion: a definition, the big picture and its six parts with what each one covers](docs/images/topic.webp)

Then every part has its own chapter with a full explanation, two or three diagrams, a real example, a worked problem where there is something to solve, and the mistake students usually make.

![A chapter on classic recursive algorithms, with the explanation on the left and a table and a flow diagram on the right](docs/images/concept.webp)

![A worked example that calculates the factorial of 4 in five steps](docs/images/worked.webp)

### 4. Take the test and ask doubts

Ten questions, one mark each, with the right answers explained at the end. Any doubt can be asked right under the lesson.

![A question from the 10-mark test](docs/images/test.webp)

## Features

- **Any topic, any field.** Engineering, science, commerce, medicine, law, arts or school subjects.
- **The complete topic.** SAMJO first lists everything a textbook chapter would cover, then writes each part separately, so nothing is squeezed out.
- **Diagrams that are exact.** Flows, cycles, networks, trees, layers, timelines, tables and graphs are drawn from data, with labels in the student's language.
- **Ten languages.** English, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam and Punjabi.
- **Stories that vary.** Each new lesson is steered away from the places, names and plots of the student's recent ones.
- **A real 3D stage.** 21 places, from a railway station to a rooftop, with characters who move and react.
- **Lessons that are checked.** A second pass looks for gaps and mistakes, and parts with a problem are written again.
- **Facts that are checked.** Every line, table cell, formula and worked example is then checked once more. Values in tables are worked out again without showing the AI what the lesson says. A correction only counts if a separate second opinion agrees.
- **Tests that are checked.** The AI answers each test again without seeing the answer key, and unclear questions are dropped.
- **History.** Lessons, doubts and marks are saved to the student's account, or on the device if the account cannot be reached.

## How it is built

```mermaid
flowchart LR
    S([Student]) --> W["Web app<br/>React + Three.js"]
    W -->|"topic, doubt or test<br/>with sign-in token"| A["Server<br/>Express"]
    A -->|"prompt + schema"| G["Google Gemini"]
    G -->|"structured lesson"| A
    A -->|"checked and cleaned"| W
    W <-->|"lessons, doubts, marks"| F[("Firebase<br/>Auth + Firestore")]
```

A lesson takes about 15 to 20 requests to Gemini and one to two minutes: one to plan the topic, one for the story, one for each part, one to examine them, one for each part that has to be written again, and about seven to check the facts. A free Gemini key allows only a few requests a minute, so when several lessons are made at once, the fact-check waits for its turn.

Gemini does not draw anything. It works like a film director: it picks the place, characters, object, action and moods from a fixed list, and writes the lines. The browser then plays the scene with Three.js.

| Part | Built with |
| --- | --- |
| Web app | React 19, TypeScript, Tailwind CSS 4, Vite |
| 3D stage | Three.js |
| Server | Node.js, Express |
| AI | Google Gemini through `@google/genai` |
| Accounts and data | Firebase Authentication, Cloud Firestore |

**Security.** The Gemini key stays on the server. Only signed-in students can use the AI, with a limit of 40 requests every 10 minutes. The Firestore rules let each student read and change only their own data. See [security_spec.md](security_spec.md).

## Run it yourself

You need Node.js 22 or newer and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone <this-repository-url> samjoAI
cd samjoAI
npm install
cp .env.example .env
```

Add your key to `.env` as `GEMINI_API_KEY`, then start the app:

```bash
npm run dev
```

Open http://localhost:3000.

<details>
<summary><b>Test without touching the live database</b></summary>

<br>

This needs Java and the Firebase CLI. Run each command in its own terminal:

```bash
npm run emulators
```

```bash
npm run dev:local
```

</details>

<details>
<summary><b>Project structure</b></summary>

<br>

| Path | What it does |
| --- | --- |
| `server.ts` | Checks sign-in, limits requests, asks Gemini for lessons, answers and tests |
| `facts.ts` | Splits a lesson into single lines for the fact-check, and puts corrections in their place |
| `plots.ts` | Starting points for stories, so a new one differs from the last ones |
| `src/pages/` | Landing, sign in, home, lesson and history |
| `src/components/` | Story player, diagrams, test, doubt chat and other parts of the pages |
| `src/stage3d/` | The film set: people, places, objects, movements and camera shots |
| `src/services/` | Calls to the server, and saving and loading history |
| `src/types/samjo.ts` | Levels, languages, and everything the AI can put on stage |
| `public/stage/` | 3D people, motions and place photographs |
| `firestore.rules` | Who can read and write what |

</details>

## Deploy

1. Deploy the database rules:

   ```bash
   firebase deploy --only firestore:rules --project <your-project-id>
   ```

2. In the Firebase Console, under Authentication, turn on Google and Email/Password. Add your web address to Authorized domains.

3. Store your key in Secret Manager as `GEMINI_API_KEY`, then deploy to Cloud Run:

   ```bash
   gcloud run deploy samjo-ai --source . --region us-central1 --allow-unauthenticated --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
   ```

## Credits

- People and motion clips: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), MIT License
- Places: [Poly Haven](https://polyhaven.com), CC0

Full details are in [CREDITS.txt](public/stage/CREDITS.txt).

Built for **Build with Gemini, Pune Metro Edition 2026**, organised by GDG Pune. Theme: Education.
