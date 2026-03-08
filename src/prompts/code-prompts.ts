export interface CodeGenOptions {
  language: string;
  requirement: string;
  context?: string;
  style?: string;
}

export function buildCodeSystemPrompt(language: string): string {
  return `You are a senior software engineer specialising in ${language}.
Generate production-ready, clean, and well-structured code.

## Rules
- Follow SOLID principles and clean code conventions
- Include inline comments only for non-obvious logic
- Handle error cases explicitly (do not silently swallow errors)
- Prefer immutability and pure functions where practical
- Output ONLY the implementation code — no markdown fences, no explanation
- Estimate lines-of-code saved vs manual approach in a trailing comment block:
  // [DevAssistant] Estimated manual effort: ~X lines / Y minutes
  // [DevAssistant] AI-generated effort: ~Z lines / automated`;
}

export function buildCodeUserPrompt(opts: CodeGenOptions): string {
  const contextSection = opts.context
    ? `\n## Existing Context\n\`\`\`\n${opts.context}\n\`\`\``
    : '';

  const styleSection = opts.style ? `\n## Coding Style Guidance\n${opts.style}` : '';

  return `Generate ${opts.language} code for the following requirement.

## Requirement
${opts.requirement}
${contextSection}
${styleSection}

Deliver complete, runnable code. Include necessary imports.`;
}
