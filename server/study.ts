import { z } from 'zod';
import { NOTEBOOK_FORMAT_RULES } from './modes.ts';
import type { GeminiSelection } from './providers/types.ts';

export type StudyToolId =
  | 'easy'
  | 'marks'
  | 'mcqs'
  | 'flashcards'
  | 'unit_notes'
  | 'code_tutor'
  | 'schedule'
  | 'exam';

export const studyRunSchema = z.object({
  toolId: z.enum(['easy', 'marks', 'unit_notes', 'code_tutor', 'schedule', 'exam']),
  inputs: z.record(z.string(), z.string().max(18000)),
  responseLanguage: z.string().max(40).optional().nullable(),
});

export const studyMcqSchema = z.object({
  topic: z.string().trim().min(1, 'Please enter a topic or paste your notes.').max(16000),
  count: z.enum(['5', '10', '15']).default('5'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
});

export const studyFlashcardsSchema = z.object({
  topic: z.string().trim().min(1, 'Please enter a topic or paste your notes.').max(16000),
  count: z.enum(['6', '8', '12']).default('8'),
});

export function buildStudyPrompt(
  toolId: Exclude<StudyToolId, 'mcqs' | 'flashcards'>,
  inputs: Record<string, string>,
): {
  prompt: string;
  systemInstruction: string;
  preferredModel: GeminiSelection;
  mode: 'general' | 'assignment' | 'coding';
} {
  const clean = (k: string, fallback = '') => (inputs[k] ?? '').trim() || fallback;

  switch (toolId) {
    case 'easy': {
      const topic = clean('topic');
      const level = clean('level', 'beginner');
      return {
        mode: 'assignment',
        preferredModel: 'gemini-3.5-flash-lite',
        systemInstruction: `You are a friendly, crystal-clear tutor. Explain ideas in plain everyday language with one memorable real-life analogy, short paragraphs, and a final one-sentence "Remember This:" line.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Explain the topic below in very easy language suited for a ${level} student.\n\nTopic:\n${topic}`,
      };
    }

    case 'marks': {
      const question = clean('question');
      const markValue = clean('marks', '5');
      const subject = clean('subject');
      const preferredModel: GeminiSelection =
        markValue === '2' ? 'gemini-3.5-flash-lite' : 'gemini-helium';
      const lengthGuide =
        markValue === '2'
          ? 'Write a crisp, high-scoring 2-mark answer (2 to 4 short sentences or 2 bullet points, around 35–60 words).'
          : markValue === '5'
            ? 'Write a well-structured 5-mark answer with a short definition/intro, 3–5 clear bullet points or steps, and a brief example or conclusion (around 150–220 words).'
            : markValue === '10'
              ? 'Write a comprehensive, exam-ready 10-mark answer with Introduction, Core Concept / Detailed Explanation (with clean subheadings), Example or Worked Steps, Advantages/Limitations or Applications, and Conclusion (around 400–550 words).'
              : 'Write all three versions clearly separated with headings: "### 2-Mark Answer", "### 5-Mark Answer", and "### 10-Mark Answer", each properly proportioned for full exam marks.';

      return {
        mode: 'assignment',
        preferredModel,
        systemInstruction: `You are an experienced school and university examiner. Write direct, neat, mark-maximizing answers that a student can study and reproduce cleanly on an exam sheet.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `${lengthGuide}\n${subject ? `Subject: ${subject}\n` : ''}\nQuestion / Topic:\n${question}`,
      };
    }

    case 'unit_notes': {
      const content = clean('content');
      const unitName = clean('unitName');
      return {
        mode: 'assignment',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are an academic note-maker writing clean unit-wise revision notes ready for a student's notebook. Structure with clear headings: Overview, Key Definitions, Core Concepts & Rules, Key Formulas or Examples (if applicable), and Quick Revision Points.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Create clean unit-wise revision notes${unitName ? ` for "${unitName}"` : ''} based on the syllabus or material below:\n\n${content}`,
      };
    }

    case 'code_tutor': {
      const content = clean('content');
      const language = clean('language', 'Python');
      return {
        mode: 'coding',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are a patient coding mentor for beginners. Explain concepts in plain human language first, show one clean commented code example inside a fenced code block, walk through how it works step by step, point out 2 common beginner mistakes, and end with one tiny practice challenge.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Programming language: ${language}\n\nExplain the following concept or code in a beginner-friendly way:\n${content}`,
      };
    }

    case 'schedule': {
      const subjects = clean('subjects');
      const days = clean('days', '7');
      const hoursPerDay = clean('hoursPerDay', '3');
      return {
        mode: 'assignment',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are a realistic, disciplined study planner. Build a balanced day-by-day revision schedule with built-in buffer/review time, formatted as a clean Markdown table with Day, Focus Topic, Task, and Duration. End with 3 short exam-week tips.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Create a realistic revision schedule.\n- Days until exam: ${days}\n- Study hours per day: ${hoursPerDay}\n- Subjects / Units / Weak areas:\n${subjects}`,
      };
    }

    case 'exam': {
      const notes = clean('notes');
      const format = clean('format', 'crisp_bullets');
      const instruction =
        format === '2_mark'
          ? 'Turn the user’s notes into short, sharp 2-mark exam Q&A pairs (each answer 2–3 lines max).'
          : format === '5_mark'
            ? 'Turn the user’s notes into high-scoring 5-mark exam answers with clean sub-points.'
            : 'Extract short, exam-oriented rapid-revision answers: Key Definitions, Must-Remember Facts, Likely Short Questions & Answers, and Last-Minute Checklist.';
      return {
        mode: 'assignment',
        preferredModel: notes.length > 2600 ? 'gemini-helium' : 'gemini-3.5-flash-lite',
        systemInstruction: `You are in EXAM MODE. Stay strictly grounded in the student's pasted notes—do not drift off-topic or pad with fluff. Every line should be sharp, memorable, and directly useful for scoring marks quickly.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `${instruction}\n\nStudent's notes:\n${notes}`,
      };
    }
  }
}

export interface StudyMcqItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyFlashcardItem {
  front: string;
  back: string;
}

export function safeParseJson<T>(raw: string): T | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const startArr = candidate.indexOf('[');
    const endArr = candidate.lastIndexOf(']');
    if (startArr !== -1 && endArr > startArr) {
      try {
        return JSON.parse(candidate.slice(startArr, endArr + 1)) as T;
      } catch {
        return null;
      }
    }
    const startObj = candidate.indexOf('{');
    const endObj = candidate.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      try {
        return JSON.parse(candidate.slice(startObj, endObj + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
