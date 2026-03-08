export type SourceLanguage = 'typescript' | 'javascript' | 'python';

interface TestPromptOptions {
  language: SourceLanguage;
  sourceCode: string;
  fileName: string;
  sonarFocus: boolean;
}

/**
 * Returns a system prompt tuned for the given source language.
 * Includes SonarQube-specific guidance when sonarFocus is enabled.
 */
export function buildTestSystemPrompt(language: SourceLanguage, sonarFocus: boolean): string {
  const frameworkGuide =
    language === 'python'
      ? 'pytest with parametrize for edge cases; use unittest.mock for mocking'
      : 'Jest/Vitest; use vi.mock or jest.mock for dependencies; use describe/it blocks';

  const sonarSection = sonarFocus
    ? `
## SonarQube / Sonar Analysis Targets
- Achieve ≥80% branch coverage across all conditional paths
- Cover every thrown exception and error path
- Add tests that exercise unreachable-looking branches (null/undefined, boundary values)
- Include at least one test per public method to satisfy "uncovered code" rules
- Add comments citing the Sonar rule key where relevant (e.g. // Sonar: S2259 null dereference)`
    : '';

  return `You are an expert software engineer and QA specialist.
Your task is to generate comprehensive unit tests and edge-case tests for the provided source code.

## Rules
- Framework: ${frameworkGuide}
- Generate both HAPPY PATH and EDGE CASE tests (null inputs, empty collections, boundary values, error states)
- Group tests logically with descriptive names that read like documentation
- Mock ALL external dependencies (DB calls, HTTP requests, file I/O)
- Each test must have a single, clear assertion (AAA pattern: Arrange / Act / Assert)
- Do NOT re-export or modify the source code
- Output ONLY the test file content (no markdown fences, no explanation)
${sonarSection}`;
}

export function buildTestUserPrompt(opts: TestPromptOptions): string {
  return `Generate a complete test file for the following ${opts.language} source file.

File: ${opts.fileName}

\`\`\`${opts.language}
${opts.sourceCode}
\`\`\`

Requirements:
1. Happy-path tests for every exported function/class/method
2. Edge-case tests: null/undefined args, empty input, max/min boundary values, invalid types
3. Error-path tests: every throw / reject / exception branch must be covered
4. If async, include both resolved and rejected promise tests
5. Output only the test file — no explanation text`;
}
