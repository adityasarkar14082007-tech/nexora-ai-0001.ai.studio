import { z } from 'zod';
import { NOTEBOOK_FORMAT_RULES } from './modes.ts';
import type { GeminiSelection } from './providers/types.ts';

export type ToolId =
  | 'summarizer'
  | 'grammar'
  | 'email'
  | 'translator'
  | 'simplifier'
  | 'notes'
  | 'quiz'
  | 'resume';

export interface ToolFieldConfig {
  key: string;
  label: string;
  type: 'textarea' | 'text' | 'select';
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  rows?: number;
}

export interface ToolDefinition {
  id: ToolId;
  index: string;
  name: string;
  shortDesc: string;
  category: 'Writing' | 'Study' | 'Career';
  preferredModel: GeminiSelection;
  submitLabel: string;
  outputTitle: string;
  fields: ToolFieldConfig[];
}

export const AI_TOOLS: ToolDefinition[] = [
  {
    id: 'summarizer',
    index: '01',
    name: 'AI Summarizer',
    shortDesc: 'Distill long articles, PDFs, or chapters into clear takeaways.',
    category: 'Writing',
    preferredModel: 'auto',
    submitLabel: 'Summarize',
    outputTitle: 'Summary',
    fields: [
      {
        key: 'text',
        label: 'Text to summarize',
        type: 'textarea',
        placeholder: 'Paste your article, essay, report, or lecture transcript…',
        required: true,
        rows: 7,
      },
      {
        key: 'length',
        label: 'Length',
        type: 'select',
        defaultValue: 'standard',
        options: [
          { value: 'brief', label: 'Brief (3–4 lines)' },
          { value: 'standard', label: 'Standard' },
          { value: 'detailed', label: 'Detailed' },
        ],
      },
      {
        key: 'format',
        label: 'Format',
        type: 'select',
        defaultValue: 'bullets',
        options: [
          { value: 'bullets', label: 'Key bullet points' },
          { value: 'paragraph', label: 'Smooth paragraph' },
          { value: 'both', label: 'Overview + key points' },
        ],
      },
    ],
  },
  {
    id: 'grammar',
    index: '02',
    name: 'Grammar Correction',
    shortDesc: 'Fix spelling, grammar, and phrasing while keeping your voice.',
    category: 'Writing',
    preferredModel: 'gemini-3.5-flash-lite',
    submitLabel: 'Fix writing',
    outputTitle: 'Corrected Text',
    fields: [
      {
        key: 'text',
        label: 'Original text',
        type: 'textarea',
        placeholder: 'Paste the sentence, paragraph, or draft you want proofread…',
        required: true,
        rows: 7,
      },
      {
        key: 'tone',
        label: 'Style',
        type: 'select',
        defaultValue: 'standard',
        options: [
          { value: 'standard', label: 'Natural & clear' },
          { value: 'formal', label: 'Formal / Academic' },
          { value: 'casual', label: 'Friendly & casual' },
          { value: 'concise', label: 'Tight & concise' },
        ],
      },
    ],
  },
  {
    id: 'email',
    index: '03',
    name: 'Email Writer',
    shortDesc: 'Draft crisp, polite emails for professors, teams, or clients.',
    category: 'Career',
    preferredModel: 'gemini-3.5-flash-lite',
    submitLabel: 'Draft email',
    outputTitle: 'Email Draft',
    fields: [
      {
        key: 'recipient',
        label: 'Who is it for?',
        type: 'text',
        placeholder: 'e.g. Professor Sharma, Hiring Manager, Project Team',
        required: true,
      },
      {
        key: 'purpose',
        label: 'What should the email say?',
        type: 'textarea',
        placeholder: 'Briefly mention the key points, dates, or request…',
        required: true,
        rows: 5,
      },
      {
        key: 'tone',
        label: 'Tone',
        type: 'select',
        defaultValue: 'professional',
        options: [
          { value: 'professional', label: 'Professional' },
          { value: 'friendly', label: 'Warm & friendly' },
          { value: 'direct', label: 'Short & direct' },
          { value: 'apology', label: 'Polite apology' },
        ],
      },
      {
        key: 'length',
        label: 'Length',
        type: 'select',
        defaultValue: 'medium',
        options: [
          { value: 'short', label: 'Short (under 100 words)' },
          { value: 'medium', label: 'Medium (120–180 words)' },
          { value: 'detailed', label: 'Detailed' },
        ],
      },
    ],
  },
  {
    id: 'translator',
    index: '04',
    name: 'Text Translator',
    shortDesc: 'Translate naturally across languages without stiff wording.',
    category: 'Writing',
    preferredModel: 'gemini-3.5-flash-lite',
    submitLabel: 'Translate',
    outputTitle: 'Translation',
    fields: [
      {
        key: 'text',
        label: 'Text to translate',
        type: 'textarea',
        placeholder: 'Paste or type text in any language…',
        required: true,
        rows: 7,
      },
      {
        key: 'language',
        label: 'Target language',
        type: 'select',
        defaultValue: 'English',
        options: [
          { value: 'English', label: 'English' },
          { value: 'Hindi', label: 'Hindi' },
          { value: 'Bengali', label: 'Bengali' },
          { value: 'Tamil', label: 'Tamil' },
          { value: 'Telugu', label: 'Telugu' },
          { value: 'Marathi', label: 'Marathi' },
          { value: 'Spanish', label: 'Spanish' },
          { value: 'French', label: 'French' },
          { value: 'German', label: 'German' },
          { value: 'Japanese', label: 'Japanese' },
          { value: 'Arabic', label: 'Arabic' },
          { value: 'Portuguese', label: 'Portuguese' },
        ],
      },
      {
        key: 'tone',
        label: 'Register',
        type: 'select',
        defaultValue: 'natural',
        options: [
          { value: 'natural', label: 'Natural everyday' },
          { value: 'formal', label: 'Formal / Respectful' },
        ],
      },
    ],
  },
  {
    id: 'simplifier',
    index: '05',
    name: 'Text Simplifier',
    shortDesc: 'Turn dense jargon or textbook paragraphs into plain English.',
    category: 'Study',
    preferredModel: 'gemini-3.5-flash-lite',
    submitLabel: 'Simplify',
    outputTitle: 'Simplified Version',
    fields: [
      {
        key: 'text',
        label: 'Complex text',
        type: 'textarea',
        placeholder: 'Paste a textbook excerpt, legal paragraph, or dense concept…',
        required: true,
        rows: 7,
      },
      {
        key: 'level',
        label: 'Reading level',
        type: 'select',
        defaultValue: 'everyday',
        options: [
          { value: 'beginner', label: 'Beginner (ELI5)' },
          { value: 'everyday', label: 'Everyday simple English' },
          { value: 'student', label: 'College revision level' },
        ],
      },
    ],
  },
  {
    id: 'notes',
    index: '06',
    name: 'Notes Generator',
    shortDesc: 'Create clean, structured study notes ready for your notebook.',
    category: 'Study',
    preferredModel: 'gemini-helium',
    submitLabel: 'Generate notes',
    outputTitle: 'Structured Notes',
    fields: [
      {
        key: 'content',
        label: 'Topic or study material',
        type: 'textarea',
        placeholder: 'Enter a chapter title or paste raw lecture notes…',
        required: true,
        rows: 7,
      },
      {
        key: 'style',
        label: 'Note style',
        type: 'select',
        defaultValue: 'revision',
        options: [
          { value: 'revision', label: 'One-page revision sheet' },
          { value: 'outline', label: 'Structured outline' },
          { value: 'cornell', label: 'Key terms + summary' },
        ],
      },
    ],
  },
  {
    id: 'quiz',
    index: '07',
    name: 'Quiz Generator',
    shortDesc: 'Generate exam-style practice questions with clear answers.',
    category: 'Study',
    preferredModel: 'gemini-helium',
    submitLabel: 'Create quiz',
    outputTitle: 'Practice Quiz',
    fields: [
      {
        key: 'topic',
        label: 'Topic or pasted notes',
        type: 'textarea',
        placeholder: 'Type a subject/topic or paste your notes to test yourself…',
        required: true,
        rows: 6,
      },
      {
        key: 'count',
        label: 'Questions',
        type: 'select',
        defaultValue: '5',
        options: [
          { value: '5', label: '5 questions' },
          { value: '10', label: '10 questions' },
          { value: '15', label: '15 questions' },
        ],
      },
      {
        key: 'quizType',
        label: 'Format',
        type: 'select',
        defaultValue: 'mixed',
        options: [
          { value: 'mcq', label: 'Multiple choice (MCQ)' },
          { value: 'short', label: 'Short answer' },
          { value: 'mixed', label: 'Mixed (MCQ + Short)' },
        ],
      },
    ],
  },
  {
    id: 'resume',
    index: '08',
    name: 'Resume Builder',
    shortDesc: 'Craft clean, ATS-friendly resumes and impact bullet points.',
    category: 'Career',
    preferredModel: 'gemini-helium',
    submitLabel: 'Build resume',
    outputTitle: 'Resume Content',
    fields: [
      {
        key: 'name',
        label: 'Full name',
        type: 'text',
        placeholder: 'e.g. Aditya Sarkar',
        required: true,
      },
      {
        key: 'role',
        label: 'Target role or internship',
        type: 'text',
        placeholder: 'e.g. Software Engineer Intern, Data Analyst',
        required: true,
      },
      {
        key: 'background',
        label: 'Education, projects & experience',
        type: 'textarea',
        placeholder: 'List degree, college, graduation year, internships, projects, and achievements…',
        required: true,
        rows: 5,
      },
      {
        key: 'skills',
        label: 'Key skills',
        type: 'text',
        placeholder: 'e.g. Python, React, SQL, Data Analysis, Communication',
      },
      {
        key: 'outputMode',
        label: 'Output format',
        type: 'select',
        defaultValue: 'full',
        options: [
          { value: 'full', label: 'Complete ATS-friendly resume' },
          { value: 'bullets', label: 'Strong action bullet points' },
          { value: 'summary', label: 'Professional summary only' },
        ],
      },
    ],
  },
];

export const toolRunSchema = z.object({
  toolId: z.enum([
    'summarizer',
    'grammar',
    'email',
    'translator',
    'simplifier',
    'notes',
    'quiz',
    'resume',
  ]),
  inputs: z.record(z.string(), z.string().max(16000)),
});

export function getToolDefinition(toolId: string): ToolDefinition | undefined {
  return AI_TOOLS.find((t) => t.id === toolId);
}

export function buildToolPrompt(
  toolId: ToolId,
  inputs: Record<string, string>,
): { prompt: string; systemInstruction: string; preferredModel: GeminiSelection; mode: 'general' | 'assignment' | 'project' | 'research' | 'coding' | 'pdf' } {
  const clean = (k: string, fallback = '') => (inputs[k] ?? '').trim() || fallback;

  switch (toolId) {
    case 'summarizer': {
      const text = clean('text');
      const length = clean('length', 'standard');
      const format = clean('format', 'bullets');
      const preferredModel: GeminiSelection =
        text.length > 2200 || length === 'detailed' ? 'gemini-helium' : 'gemini-3.5-flash-lite';
      return {
        mode: 'general',
        preferredModel,
        systemInstruction: `You are an expert editor who writes faithful, crystal-clear summaries without inventing details.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Summarize the text below.\n- Length: ${length}\n- Format: ${format}\n\nText:\n${text}`,
      };
    }

    case 'grammar': {
      const text = clean('text');
      const tone = clean('tone', 'standard');
      return {
        mode: 'general',
        preferredModel: 'gemini-3.5-flash-lite',
        systemInstruction: `You are a careful copyeditor. Present the polished version first under "### Corrected Text", then briefly list the key fixes under "### Key Improvements". Preserve the author's original meaning.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Proofread and correct the grammar, spelling, punctuation, and clarity of the text below using a ${tone} style.\n\nText:\n${text}`,
      };
    }

    case 'email': {
      const recipient = clean('recipient', 'Recipient');
      const purpose = clean('purpose');
      const tone = clean('tone', 'professional');
      const length = clean('length', 'medium');
      return {
        mode: 'general',
        preferredModel: 'gemini-3.5-flash-lite',
        systemInstruction: `You are an executive communications writer. Always include a clear "Subject:" line, a natural greeting, concise well-spaced paragraphs, and a polite sign-off. Do not add commentary outside the email.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Write an email with these details:\n- Recipient: ${recipient}\n- Tone: ${tone}\n- Length: ${length}\n- Key points / purpose:\n${purpose}`,
      };
    }

    case 'translator': {
      const text = clean('text');
      const language = clean('language', 'English');
      const tone = clean('tone', 'natural');
      return {
        mode: 'general',
        preferredModel: 'gemini-3.5-flash-lite',
        systemInstruction: `You are a fluent native-level translator. Produce a natural, accurate, idiomatic translation rather than a rigid word-for-word rendering. Return the translation directly without unnecessary preamble.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Translate the text below into ${language} using a ${tone} register.\n\nText:\n${text}`,
      };
    }

    case 'simplifier': {
      const text = clean('text');
      const level = clean('level', 'everyday');
      return {
        mode: 'general',
        preferredModel: 'gemini-3.5-flash-lite',
        systemInstruction: `You are a patient teacher who explains difficult material in warm, effortless human language without losing accuracy. Finish with a one-sentence "Key Takeaway:".${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Rewrite and simplify the text below at a "${level}" reading level so anyone can grasp it quickly.\n\nText:\n${text}`,
      };
    }

    case 'notes': {
      const content = clean('content');
      const style = clean('style', 'revision');
      return {
        mode: 'assignment',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are an academic note-maker creating crisp, well-organized study notes that students can copy straight into their notebook or publish cleanly.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Create structured study notes in "${style}" style based on the following topic or material:\n\n${content}`,
      };
    }

    case 'quiz': {
      const topic = clean('topic');
      const count = clean('count', '5');
      const quizType = clean('quizType', 'mixed');
      return {
        mode: 'assignment',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are an experienced educator writing clear, fair exam-style questions. Put all questions cleanly under "### Questions" first, and put concise correct answers with brief explanations at the bottom under "### Answer Key".${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Create ${count} practice questions (${quizType} format) based on the following topic or notes:\n\n${topic}`,
      };
    }

    case 'resume': {
      const name = clean('name');
      const role = clean('role');
      const background = clean('background');
      const skills = clean('skills');
      const outputMode = clean('outputMode', 'full');
      return {
        mode: 'project',
        preferredModel: 'gemini-helium',
        systemInstruction: `You are a senior career coach and resume writer. Produce crisp, honest, ATS-friendly resume content using strong action verbs and measurable impact placeholders like [X%] only where facts weren't provided. Never fabricate companies, degrees, or fake credentials.${NOTEBOOK_FORMAT_RULES}`,
        prompt: `Create resume content with these details:\n- Name: ${name}\n- Target Role: ${role}\n- Format: ${outputMode}\n- Skills: ${skills || 'Use skills implied by background'}\n- Background, Education & Projects:\n${background}`,
      };
    }
  }
}
