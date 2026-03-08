import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import chalk from 'chalk';
import ora from 'ora';
import { chat } from '../client.js';
import { config } from '../config.js';
import { writeOutput } from '../utils/file-utils.js';
import { buildCodeSystemPrompt, buildCodeUserPrompt } from '../prompts/code-prompts.js';
import { estimateEffort, printEffortSummary } from '../utils/metrics.js';

export interface GenerateCodeOptions {
  language: string;
  output: string;
  context?: string;
  style?: string;
  outFile?: string;
  dryRun: boolean;
}

/**
 * generate-code command
 *
 * Accepts a plain-text requirement (inline string or --req-file path) and
 * generates production-ready code using the AI proxy.
 *
 * Prints an effort savings report to surface the ≥30% manual effort reduction.
 */
export async function runGenerateCode(
  requirement: string,
  opts: GenerateCodeOptions,
): Promise<void> {
  const outputDir = opts.output || config.outputDir;

  // Load optional context file
  let contextContent: string | undefined;
  if (opts.context && existsSync(opts.context)) {
    contextContent = await readFile(opts.context, 'utf-8');
  }

  // Load optional style guide
  let styleContent: string | undefined;
  if (opts.style && existsSync(opts.style)) {
    styleContent = await readFile(opts.style, 'utf-8');
  }

  console.log(chalk.cyan('\nDev Assistant — Code Generator'));
  console.log(chalk.gray(`Model    : ${config.model}`));
  console.log(chalk.gray(`Proxy    : ${config.proxyUrl}`));
  console.log(chalk.gray(`Language : ${opts.language}`));
  console.log(chalk.gray(`Context  : ${contextContent ? opts.context : 'none'}`));
  console.log(chalk.gray(`Req      : ${requirement.slice(0, 80)}${requirement.length > 80 ? '…' : ''}\n`));

  const spinner = ora('Generating code…').start();

  if (opts.dryRun) {
    spinner.succeed(chalk.gray('[dry-run] Would generate code for the given requirement'));
    return;
  }

  try {
    const systemPrompt = buildCodeSystemPrompt(opts.language);
    const userPrompt = buildCodeUserPrompt({
      language: opts.language,
      requirement,
      context: contextContent,
      style: styleContent,
    });

    const code = await chat(systemPrompt, userPrompt, { temperature: 0.25 });

    const outFileName = opts.outFile ?? `generated.${languageExtension(opts.language)}`;
    const outPath = await writeOutput(outputDir, outFileName, code);

    spinner.succeed(`${chalk.green('✓')} Code written to ${chalk.cyan(outPath)}`);

    const linesGenerated = code.split('\n').length;
    printEffortSummary([estimateEffort(linesGenerated, `Code generation (${opts.language})`)]);
  } catch (err) {
    spinner.fail(`${chalk.red('✗')} Code generation failed: ${(err as Error).message}`);
    process.exit(1);
  }
}

function languageExtension(lang: string): string {
  const map: Record<string, string> = {
    typescript: 'ts',
    javascript: 'js',
    python: 'py',
    java: 'java',
    csharp: 'cs',
    go: 'go',
  };
  return map[lang.toLowerCase()] ?? 'txt';
}
