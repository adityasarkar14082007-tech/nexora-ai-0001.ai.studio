import { z } from 'zod';
import { NOTEBOOK_FORMAT_RULES } from './modes.ts';
import type { GeminiSelection } from './providers/types.ts';

export type CareerStreamToolId =
  | 'cover_letter'
  | 'interview_qs'
  | 'jd_summary'
  | 'skill_gap';

export const careerRunSchema = z.object({
  toolId: z.enum(['cover_letter', 'interview_qs', 'jd_summary', 'skill_gap']),
  inputs: z.record(z.string(), z.string().max(20000)),
});

export const careerMatchSchema = z.object({
  resumeText: z
    .string()
    .trim()
    .min(20, 'Please paste or upload your resume text.')
    .max(24000),
  jobDescription: z
    .string()
    .trim()
    .min(20, 'Please paste the job description.')
    .max(20000),
});

export const careerMockSchema = z.object({
  role: z.string().trim().min(2, 'Please enter a target job role.').max(120),
  level: z.enum(['student', 'entry', 'mid', 'senior']).default('entry'),
  focus: z.enum(['mixed', 'behavioral', 'technical']).default('mixed'),
  history: z
    .array(
      z.object({
        role: z.enum(['interviewer', 'candidate']),
        content: z.string().max(6000),
      }),
    )
    .max(24)
    .default([]),
});

export interface ResumeMatchResult {
  summary: string;
  matchLabel: 'Strong match' | 'Moderate match' | 'Early match';
  matchedSkills: string[];
  missingSkills: string[];
  keywordGaps: string[];
  honestImprovements: string[];
  nextSteps: string[];
}

export function buildCareerStreamPrompt(
  toolId: CareerStreamToolId,
  inputs: Record<string, string>,
): {
  prompt: string;
  systemInstruction: string;
  preferredModel: GeminiSelection;
  mode: 'general' | 'project';
} {
  const clean = (k: string, fallback = '') => (inputs[k] ?? '').trim() || fallback;

  switch (toolId) {
    case 'cover_letter': {
      const role = clean('role');
      const company = clean('company', 'the hiring team');
      const background = clean('background');
      const jd = clean('jd');
      const tone = clean('tone', 'confident and sincere');
      return {
        mode: 'project',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are an experienced career writer crafting concise, believable cover letters (250–350 words). Never invent degrees, employers, metrics, or skills that the candidate did not mention. Write naturally with zero robotic clichés (avoid "I am writing to express my keen interest", "dynamic synergy", "esteemed organization"). Output only the finished letter ready to send.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Write a tailored cover letter.\n- Target Role: ${role}\n- Company: ${company}\n- Tone: ${tone}\n- Candidate's Real Background & Achievements:\n${background}${jd ? `\n\n- Job Description:\n${jd}` : ''}`,
      };
    }

    case 'interview_qs': {
      const role = clean('role');
      const level = clean('level', 'entry-level');
      const type = clean('type', 'mixed');
      const jd = clean('jd');
      return {
        mode: 'project',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are a thoughtful hiring manager preparing candidates for real interviews. Produce 8 realistic, role-specific questions with a brief "What the interviewer listens for" tip and a short sample answer outline under each question.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Generate 8 interview questions.\n- Target Role: ${role}\n- Experience Level: ${level}\n- Question Focus: ${type}${jd ? `\n\n- Job Description:\n${jd}` : ''}`,
      };
    }

    case 'jd_summary': {
      const jd = clean('jd');
      return {
        mode: 'general',
        preferredModel: jd.length > 2600 ? 'gemini-helium' : 'gemini-3.5-flash-lite',
        systemInstruction: `You are a sharp recruiting analyst. Break down a job posting faithfully without guessing hidden details. Structure with clean headings: Role Snapshot, Core Responsibilities, Must-Have Requirements, Nice-to-Have Skills, Important Keywords for Resume, and Smart Questions to Ask the Interviewer.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Summarize and decode this job description clearly:\n\n${jd}`,
      };
    }

    case 'skill_gap': {
      const role = clean('role');
      const currentSkills = clean('currentSkills');
      const timeframe = clean('timeframe', '4 weeks');
      return {
        mode: 'project',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are an honest, practical career mentor. Identify real skill gaps between the user's current background and target role without exaggerating or inventing credentials. Group missing skills into High Priority, Helpful Next, and Suggested Mini-Projects / Free Resources, then give a realistic week-by-week plan.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Analyze my skill gaps and build a focused preparation plan.\n- Target Role: ${role}\n- Timeframe: ${timeframe}\n- My Current Skills, Courses & Experience:\n${currentSkills}`,
      };
    }
  }
}

export function buildMockInterviewPrompt(
  input: z.infer<typeof careerMockSchema>,
): {
  prompt: string;
  systemInstruction: string;
  preferredModel: GeminiSelection;
} {
  const levelLabel =
    input.level === 'student'
      ? 'student / internship'
      : input.level === 'entry'
        ? 'entry-level / fresher'
        : input.level === 'mid'
          ? 'mid-level'
          : 'senior';

  const questionNum =
    input.history.filter((h) => h.role === 'interviewer').length + 1;

  const isStart = input.history.length === 0;

  const systemInstruction = `You are a calm, realistic, encouraging human interviewer conducting a live ${input.focus} mock interview for a ${levelLabel} "${input.role}" position.
${
  isStart
    ? 'Start right away with a brief 1-sentence warm welcome and **Question 1:** (one clear, realistic question). Keep it crisp and wait for the candidate to answer.'
    : `First, give honest, crisp feedback on the candidate's latest answer using these short sections:
### Feedback
(2–3 sentences: what worked well and what to improve.)

### Stronger Framing
(1–2 sentences showing how to phrase the answer more clearly using only facts the candidate actually mentioned—do NOT invent fake metrics or jobs.)

Then ask **Question ${questionNum}:** (one natural follow-up or next question for this role).`
}
Keep total output tight and conversational so the interview flows quickly.${NOTEBOOK_FORMAT_RULES}`;

  const transcript = input.history
    .slice(-10)
    .map((m) =>
      m.role === 'interviewer'
        ? `Interviewer: ${m.content}`
        : `Candidate: ${m.content}`,
    )
    .join('\n\n');

  const prompt = isStart
    ? `Begin the mock interview for "${input.role}" (${levelLabel}, focus: ${input.focus}). Ask Question 1.`
    : `Interview transcript so far:\n\n${transcript}\n\nRespond with feedback on the candidate's latest answer and ask Question ${questionNum}.`;

  return {
    prompt,
    systemInstruction,
    preferredModel: isStart ? 'gemini-3.5-flash-lite' : 'gemini-helium',
  };
}
