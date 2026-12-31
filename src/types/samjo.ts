// Level ids match the values already allowed by the deployed Firestore rules.
export const LEVELS = [
  {
    id: 'beginner',
    label: 'Beginner',
    feeling: 'I have no idea about it',
    promise: 'An easy story from daily life',
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    feeling: "I've heard of it, but it's not clear",
    promise: 'A story, plus how it properly works',
  },
  {
    id: 'expert',
    label: 'Master',
    feeling: 'I know it, I want the exact concept',
    promise: 'A quick story, then full clarity',
  },
] as const;
export type Level = (typeof LEVELS)[number]['id'];

export const LANGUAGES = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'हिन्दी (Hindi)' },
  { value: 'Marathi', label: 'मराठी (Marathi)' },
  { value: 'Tamil', label: 'தமிழ் (Tamil)' },
  { value: 'Telugu', label: 'తెలుగు (Telugu)' },
  { value: 'Bengali', label: 'বাংলা (Bengali)' },
  { value: 'Gujarati', label: 'ગુજરાતી (Gujarati)' },
  { value: 'Kannada', label: 'ಕನ್ನಡ (Kannada)' },
  { value: 'Malayalam', label: 'മലയാളം (Malayalam)' },
  { value: 'Punjabi', label: 'ਪੰਜਾਬੀ (Punjabi)' },
] as const;
export type Language = (typeof LANGUAGES)[number]['value'];

export const YEARS = [
  'School',
  'Class 11',
  'Class 12',
  '1st year',
  '2nd year',
  '3rd year',
  '4th year',
  'Postgraduate',
  'Not studying now',
] as const;

// What the AI can direct on the stage. Everything here has a model or a photograph in stage3d.
export const LOOKS = ['girl', 'boy', 'woman', 'man', 'elder'] as const;
export const MOODS = ['happy', 'confused', 'surprised', 'thinking', 'proud'] as const;
export const BACKDROPS = [
  'home', 'classroom', 'kitchen', 'market', 'street', 'park', 'office', 'station', 'cafe', 'hospital',
  'lab', 'workshop', 'shop', 'library', 'museum', 'airport', 'stadium', 'beach', 'theatre', 'farm',
  'rooftop',
] as const;
export const ACTIONS = [
  'show', 'give', 'stack', 'queue', 'split', 'combine', 'loop', 'block', 'grow', 'choose',
] as const;
export const PROPS = [
  'box', 'letter', 'key', 'lock', 'book', 'phone', 'computer', 'coin', 'ball', 'plate', 'cup',
  'fruit', 'plant', 'car', 'bus', 'house', 'door', 'clock', 'bag', 'ticket', 'drop', 'bulb',
  'magnet', 'gear', 'battery', 'person', 'note', 'bottle', 'brick', 'fire',
] as const;

export type Look = (typeof LOOKS)[number];
export type Mood = (typeof MOODS)[number];
export type Backdrop = (typeof BACKDROPS)[number];
export type Action = (typeof ACTIONS)[number];
export type PropName = (typeof PROPS)[number];

export interface Character {
  name: string;
  look: Look;
}

export interface Scene {
  backdrop: Backdrop;
  action: Action;
  prop: PropName;
  propLabel: string;
  speaker: 0 | 1;
  moods: { left: Mood; right: Mood };
  narration: string;
  line: string;
  /** How this incident relates to the real topic. */
  link: { story: string; concept: string; why: string };
}

export interface Lesson {
  title: string;
  characters: Character[];
  scenes: Scene[];
  howItWorks: { title: string; detail: string }[];
  explanation: {
    definition: string;
    body: string[];
    keyPoints: string[];
    /** Formula, code or worked example. Empty when the topic does not need one. */
    example: string;
  };
  conciseTakeaway: string;
}

export interface Learner {
  field: string;
  year: string;
}

export interface LessonRequest extends Learner {
  topic: string;
  level: Level;
  language: Language;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

/** A test has this many questions, one mark each. */
export const TEST_MARKS = 10;

export interface TestQuestion {
  question: string;
  options: string[];
  /** Position of the right option. */
  answer: number;
  why: string;
}

export interface TestResult {
  id: string;
  lessonId: string;
  questions: TestQuestion[];
  /** Position of the option the student chose, per question. */
  answers: number[];
  score: number;
  takenAt: string;
}

export interface SavedLesson extends LessonRequest {
  id: string;
  lesson: Lesson;
  messages: ChatMessage[];
  /** Newest first. */
  tests: TestResult[];
  createdAt: string;
}
