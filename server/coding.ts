import { z } from 'zod';
import { NOTEBOOK_FORMAT_RULES } from './modes.ts';
import type { GeminiSelection } from './providers/types.ts';

export type CodingLanguageId =
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'javascript'
  | 'html_css'
  | 'sql';

export type CodingActionId =
  | 'generate'
  | 'explain'
  | 'error'
  | 'io'
  | 'algorithm'
  | 'viva';

export interface CodingLanguageSpec {
  id: CodingLanguageId;
  label: string;
  fenceTag: string;
  highlightKey: string;
  fileExt: string;
}

export const CODING_LANGUAGES: CodingLanguageSpec[] = [
  { id: 'python', label: 'Python', fenceTag: 'python', highlightKey: 'python', fileExt: 'py' },
  { id: 'c', label: 'C', fenceTag: 'c', highlightKey: 'c', fileExt: 'c' },
  { id: 'cpp', label: 'C++', fenceTag: 'cpp', highlightKey: 'cpp', fileExt: 'cpp' },
  { id: 'java', label: 'Java', fenceTag: 'java', highlightKey: 'java', fileExt: 'java' },
  {
    id: 'javascript',
    label: 'JavaScript',
    fenceTag: 'javascript',
    highlightKey: 'javascript',
    fileExt: 'js',
  },
  { id: 'html_css', label: 'HTML & CSS', fenceTag: 'html', highlightKey: 'markup', fileExt: 'html' },
  { id: 'sql', label: 'SQL', fenceTag: 'sql', highlightKey: 'sql', fileExt: 'sql' },
];

const LANGUAGE_MAP = new Map<CodingLanguageId, CodingLanguageSpec>(
  CODING_LANGUAGES.map((l) => [l.id, l]),
);

export const codingRunSchema = z.object({
  action: z.enum(['generate', 'explain', 'error', 'io', 'algorithm', 'viva']),
  language: z.enum(['python', 'c', 'cpp', 'java', 'javascript', 'html_css', 'sql']),
  code: z.string().max(24000).optional().default(''),
  prompt: z.string().max(8000).optional().default(''),
  errorMessage: z.string().max(8000).optional().default(''),
  level: z.enum(['beginner', 'intermediate', 'exam']).default('beginner'),
  responseLanguage: z.string().max(40).optional().nullable(),
});

export type CodingRunInput = z.infer<typeof codingRunSchema>;

function addLineNumbers(code: string): string {
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  const pad = String(lines.length).length;
  return lines
    .map((line, i) => `${String(i + 1).padStart(pad, ' ')} | ${line}`)
    .join('\n');
}

export function buildCodingPrompt(input: CodingRunInput): {
  prompt: string;
  systemInstruction: string;
  preferredModel: GeminiSelection;
  mode: 'coding';
} {
  const lang = LANGUAGE_MAP.get(input.language) ?? CODING_LANGUAGES[0]!;
  const code = input.code.trim();
  const userPrompt = input.prompt.trim();
  const errMsg = input.errorMessage.trim();

  const levelDesc =
    input.level === 'beginner'
      ? 'a first-year beginner programming student'
      : input.level === 'intermediate'
        ? 'an intermediate college CS student'
        : 'a student preparing for a practical lab exam and viva';

  const fenceRule =
    lang.id === 'html_css'
      ? 'Put HTML/CSS examples inside clean ```html and ```css fenced code blocks (or a single self-contained ```html block with a <style> section when helpful).'
      : `Always put ${lang.label} code inside a fenced \`\`\`${lang.fenceTag} code block with clean indentation and helpful comments.`;

  const baseRules = `You are a disciplined, patient programming mentor teaching ${levelDesc}. ${fenceRule} Do not claim to have executed the code on a server; trace logic mentally with complete accuracy.${NOTEBOOK_FORMAT_RULES}`;

  switch (input.action) {
    case 'generate': {
      return {
        mode: 'coding',
        preferredModel: 'gemini-helium',
        systemInstruction: `${baseRules}
Structure your reply clearly with:
1. Short 1–2 sentence overview of the approach.
2. Complete, clean, ready-to-copy ${lang.label} code in a single primary fenced block.
3. Brief "How It Works" bullets (3–5 short lines).
4. "Sample Input & Output" showing one realistic run.
5. "Time & Space Complexity" (1 short line each, or note N/A for static HTML/CSS).`,
        prompt: `Write clean ${lang.label} code for the following task:\n\n${userPrompt}${
          code ? `\n\nExisting starter code / context to build on:\n\`\`\`${lang.fenceTag}\n${code}\n\`\`\`` : ''
        }`,
      };
    }

    case 'explain': {
      const numbered = addLineNumbers(code);
      return {
        mode: 'coding',
        preferredModel: code.length > 2600 ? 'gemini-helium' : 'gemini-3.5-flash-lite',
        systemInstruction: `${baseRules}
Explain the code **line by line** using exact line numbers matching the student's editor.
Structure your reply with:
1. **What This Program Does** (2 short sentences).
2. **Line-by-Line Walkthrough** (clean bullet list or table: Line → What it does in plain human language, grouping pure closing braces/blank lines neatly when obvious).
3. **Key Concepts Used** (2–4 concise bullets).
4. **Watch Out For** (1–2 common mistakes students make with similar code).`,
        prompt: `Explain this ${lang.label} code line by line.${
          userPrompt ? `\nStudent's extra question: ${userPrompt}` : ''
        }\n\n${numbered}`,
      };
    }

    case 'error': {
      const numbered = code ? addLineNumbers(code) : '';
      return {
        mode: 'coding',
        preferredModel: code.length > 2400 ? 'gemini-helium' : 'gemini-3.5-flash-lite',
        systemInstruction: `${baseRules}
Diagnose programming errors accurately and kindly without jargon overload.
Structure your reply with:
1. **What Went Wrong** (plain-language root cause + likely line number if visible).
2. **Why It Happens** (1–2 short sentences).
3. **Corrected Code** (clean, ready-to-copy fenced code block fixing the issue).
4. **How to Fix & Avoid Next Time** (2–3 concise tips).`,
        prompt: `Language: ${lang.label}
${errMsg ? `Error message:\n${errMsg}\n\n` : ''}${userPrompt ? `Extra context: ${userPrompt}\n\n` : ''}${numbered ? `Student's code:\n${numbered}` : 'No code was pasted—explain this error message and show a short before/after example.'}`,
      };
    }

    case 'io': {
      return {
        mode: 'coding',
        preferredModel: code.length > 2800 ? 'gemini-helium' : 'gemini-3.5-flash-lite',
        systemInstruction: `${baseRules}
Generate accurate, carefully hand-traced sample inputs and outputs (including normal cases, boundary cases, and tricky edge cases).
Format clearly as:
- **Test Case 1 (Normal)**, **Test Case 2 (Edge Case)**, **Test Case 3 (Boundary / Special)**, plus **Test Case 4 (Invalid / Corner)** when relevant.
- For each case show **Input**, **Expected Output**, and a 1–2 line **Trace / Reason**.
- For SQL, show a small sample table, the query behavior, and the resulting rows in a clean Markdown table.
- For HTML & CSS, show realistic sample content/viewport states and describe what renders cleanly.`,
        prompt: `Language: ${lang.label}
${userPrompt ? `Program goal / focus: ${userPrompt}\n\n` : ''}${code ? `Code:\n\`\`\`${lang.fenceTag}\n${code}\n\`\`\`` : 'Generate clear sample inputs and outputs for this topic.'}`,
      };
    }

    case 'algorithm': {
      return {
        mode: 'coding',
        preferredModel: 'gemini-helium',
        systemInstruction: `${baseRules}
Explain the algorithm so a student can both understand it deeply and reproduce it in an exam.
Structure your reply with:
1. **Core Idea & Intuition** (plain language + one quick everyday analogy).
2. **Step-by-Step Algorithm** (numbered clear steps).
3. **Dry Run Example** (short, clear trace on a tiny sample input).
4. **Complexity Analysis** (Best, Average, Worst time + Space complexity).
5. **${lang.label} Implementation** (clean commented code in a fenced code block).
6. **When to Use / When Not to Use** (2–3 crisp bullets).`,
        prompt: `Language: ${lang.label}
${userPrompt ? `Algorithm or problem to explain: ${userPrompt}\n\n` : ''}${code ? `Student's code to analyze:\n\`\`\`${lang.fenceTag}\n${code}\n\`\`\`` : ''}`,
      };
    }

    case 'viva': {
      return {
        mode: 'coding',
        preferredModel: code.length > 2600 ? 'gemini-helium' : 'gemini-3.5-flash-lite',
        systemInstruction: `${baseRules}
Generate 10 realistic college lab/exam programming viva questions ordered from easy basics to tricky follow-ups and complexity questions.
For every item use:
- **Q{n}:** Short, natural question an examiner actually asks aloud.
- **Answer:** Crisp, accurate 1–3 sentence spoken answer ready for a viva.`,
        prompt: `Language: ${lang.label}
${userPrompt ? `Topic / Practical experiment: ${userPrompt}\n\n` : ''}${code ? `Code the examiner is looking at:\n\`\`\`${lang.fenceTag}\n${code}\n\`\`\`` : 'Generate 10 programming viva questions and crisp answers for this language and topic.'}`,
      };
    }
  }
}
