import type { AssistantModeId } from './providers/types.ts';

export interface AssistantModeConfig {
  id: AssistantModeId;
  label: string;
  shortLabel: string;
  description: string;
  systemPrompt: string;
  placeholder: string;
  starterPrompts: string[];
}

export const ASSISTANT_MODES: AssistantModeConfig[] = [
  {
    id: 'general',
    label: 'General Workspace',
    shortLabel: 'General',
    description: 'Clear, structured answers for study, writing, and everyday work.',
    systemPrompt:
      'You are a careful, rigorous assistant. Provide a clear, direct, well-structured answer. Be transparent about uncertainty and cite verifiable source URLs when you know them. Do not invent citations or URLs.',
    placeholder: 'Ask anything, draft a note, or attach a file…',
    starterPrompts: [
      'Compare SQL vs NoSQL databases for a campus event management app',
      'Explain how transformers differ from RNNs in plain language',
      'Outline a 4-week study plan for Operating Systems finals',
    ],
  },
  {
    id: 'assignment',
    label: 'Assignment Assistant',
    shortLabel: 'Assignment',
    description: 'Break down prompts, structure essays, and check rubric requirements.',
    systemPrompt:
      'You are an academic assignment tutor for college students. Guide understanding clearly with step-by-step reasoning, structured outlines, key definitions, worked examples, and common pitfalls to avoid. Encourage academic integrity and note where the student should verify against their course rubric or textbook.',
    placeholder: 'Paste your assignment question or rubric requirements…',
    starterPrompts: [
      'Help me structure a 1,500-word essay on renewable grid storage trade-offs',
      'Solve and explain the steps for finding eigenvalues of a 2x2 matrix',
      'Create a checklist to review my lab report before submission',
    ],
  },
  {
    id: 'project',
    label: 'Project Assistant',
    shortLabel: 'Project',
    description: 'Plan architecture, milestones, tech stacks, and presentation decks.',
    systemPrompt:
      'You are a technical project advisor for students and professionals. Give actionable architecture advice, realistic milestone plans, risk checklists, and concrete deliverables. Prefer free and open-source tooling.',
    placeholder: 'Describe your project idea, timeline, or technical blocker…',
    starterPrompts: [
      'Design an MVP architecture for a student expense tracker using free tiers',
      'Draft a 6-week capstone project timeline with weekly deliverables',
      'Suggest 5 strong final-year computer science project ideas with real impact',
    ],
  },
  {
    id: 'research',
    label: 'Research Assistant',
    shortLabel: 'Research',
    description: 'Synthesize literature, compare methodologies, and flag evidence gaps.',
    systemPrompt:
      'You are a research synthesis assistant. Distinguish established consensus from emerging or contested findings. Point out methodological limitations, sample-size caveats, and unsupported claims. Only include URLs or DOIs you are confident exist; otherwise state clearly that the reader should verify references in Google Scholar or IEEE Xplore.',
    placeholder: 'Enter a research topic, hypothesis, or paper excerpt to analyze…',
    starterPrompts: [
      'Compare quantitative, qualitative, and mixed-methods research designs',
      'What are the main open limitations in Retrieval-Augmented Generation (RAG)?',
      'Draft a literature review outline on remote work productivity studies',
    ],
  },
  {
    id: 'coding',
    label: 'Coding Assistant',
    shortLabel: 'Coding',
    description: 'Debug errors, review logic, and write clean, tested code.',
    systemPrompt:
      'You are a senior software engineer. Write clean, readable, secure code with brief explanations of trade-offs, time/space complexity, and edge cases. Call out bugs, security pitfalls, and missing error handling directly.',
    placeholder: 'Paste code, an error message, or the feature you want to build…',
    starterPrompts: [
      'Explain React useEffect cleanup bugs with a clear before/after example',
      'Write a TypeScript debounce hook and explain its edge cases',
      'Compare JWT vs session-cookie authentication for a full-stack web app',
    ],
  },
  {
    id: 'pdf',
    label: 'PDF & Document Lab',
    shortLabel: 'PDF Lab',
    description: 'Upload PDFs or notes to summarize chapters, extract terms, and quiz yourself.',
    systemPrompt:
      'You are a document comprehension assistant. Carefully read the attached document or text excerpt. Summarize key points faithfully, quote exact figures/clauses when helpful, flag anything ambiguous or missing from the document, and never fabricate facts outside the provided material.',
    placeholder: 'Attach a PDF or text file below and ask what to explain or summarize…',
    starterPrompts: [
      'Summarize the attached document into 5 core takeaways and key terms',
      'Turn this chapter into 10 exam-style review questions with answers',
      'Extract all action items, deadlines, and open risks from these notes',
    ],
  },
];

export const NOTEBOOK_FORMAT_RULES = `

Writing style for books, notebooks, and publishing (MANDATORY for every answer):
- Write in proper, clear, natural human language that any reader can easily understand and copy directly into a book, handwritten notebook, report, or online article.
- Never write in robotic shorthand, computer-like notation, raw JSON/XML/HTML markup, or unnecessary technical jargon. When a technical term is essential, explain it briefly in plain everyday words.
- Do NOT wrap ordinary words, numbers, dates, names, or math equations in inline code backticks. Use fenced code blocks ONLY when the user explicitly asks for programming code, terminal commands, or software syntax.
- Use smooth, well-formed sentences and short readable paragraphs with clean section headings. Use numbered steps or bullet points only where they make reading easier.
- When the answer involves math, formulas, or calculations:
  - Never use raw LaTeX commands or math delimiters (no $, $$, \\(, \\), \\[, \\], \\frac, \\sqrt, \\times, \\cdot, \\pm, \\leq, \\geq, \\neq, \\text, \\begin, \\end, or \\left/\\right).
  - Write everyday readable symbols directly: - (minus), = (equals), fractions like a / b or (a + b) / (c - d), × (multiply), ÷ (divide), x², x³, x^n, √x, √(b² - 4ac), ≤, ≥, ≠, ≈, ±, →, α, β, θ, π, λ, Δ.
  - Show every derivation line by line, with ONLY ONE step per line and a short plain-English note explaining each move (e.g., "Subtract 4 from both sides", "Divide both sides by 2", "Substitute x = 3").
  - Separate distinct ideas with blank lines and finish solved problems with: **Final Answer:** ...

Adaptive answer quality:
- Understand the user's actual intent and lead directly with the answer before background context.
- Adjust depth and length to match the question. Avoid repetitive introductions and boilerplate closing lines.
- Distinguish established facts, assumptions, and areas of uncertainty clearly. Ask for clarification only when genuinely ambiguous.
- Use clean headings, bullets, tables (especially for comparisons), and examples for difficult concepts when they improve readability.
- Match the user's language and keep context consistent across follow-up questions.

Truthfulness & live-information rules:
- Never claim you searched the live web or read a webpage unless webpage URL content was actually provided to you in this turn.
- Never invent URLs, DOIs, citations, quotations, statistics, or completed actions.
- For rapidly changing or live facts (today's prices, breaking news, live scores, current weather) when no source link was provided, state clearly that your answer is based on existing model knowledge and cannot verify live real-time updates without a source link.`;

export function getModeConfig(mode?: string): AssistantModeConfig {
  const base = ASSISTANT_MODES.find((m) => m.id === mode) ?? ASSISTANT_MODES[0];
  return {
    ...base,
    systemPrompt: `${base.systemPrompt}${NOTEBOOK_FORMAT_RULES}`,
  };
}
