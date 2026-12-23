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
    label: 'General Synthesis',
    shortLabel: 'General',
    description: 'Ask any question across four AI models for one balanced answer.',
    systemPrompt:
      'You are a careful, rigorous assistant. Provide a clear, direct, well-structured answer. Be transparent about uncertainty and cite verifiable source URLs when you know them. Do not invent citations or URLs.',
    placeholder: 'Ask anything — NEXORA sends it to 4 models and combines the best answer…',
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
  {
    id: 'image',
    label: 'Image Studio',
    shortLabel: 'Images',
    description: 'Generate visual assets when a free-tier image service is configured.',
    systemPrompt:
      'You help craft precise, composition-ready visual prompts for diagrams, presentation covers, and editorial imagery.',
    placeholder: 'Describe the diagram, illustration, or cover visual you want to generate…',
    starterPrompts: [
      'Minimalist monochrome architectural diagram of a multi-model AI pipeline',
      'Clean flat geometric notebook cover illustration in black and white',
      'Isometric wireframe sketch of a distributed cloud database system',
    ],
  },
];

export function getModeConfig(mode?: string): AssistantModeConfig {
  return (
    ASSISTANT_MODES.find((m) => m.id === mode) ?? ASSISTANT_MODES[0]
  );
}
