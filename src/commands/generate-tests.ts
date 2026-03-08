import path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { chat } from '../client.js';
import { config } from '../config.js';
import {
  detectLanguage,
  deriveTestFileName,
  readSourceFile,
  writeOutput,
  resolveSourceFiles,
  relPath,
  type SourceLanguage,
} from '../utils/file-utils.js';
import { buildTestSystemPrompt, buildTestUserPrompt } from '../prompts/test-prompts.js';
import { estimateEffort, printEffortSummary, type EffortRecord } from '../utils/metrics.js';

export interface GenerateTestsOptions {
  sonar: boolean;
  output: string;
  dryRun: boolean;
  pattern?: string;
}

/**
 * generate-tests command
 *
 * Reads one or more source files, calls the AI to generate unit + edge tests,
 * writes test files to the output directory, and prints an effort savings report.
 *
 * Supports: TypeScript, JavaScript, Python
 * Test frameworks: Jest/Vitest (TS/JS), pytest (Python)
 */
export async function runGenerateTests(
  files: string[],
  opts: GenerateTestsOptions,
): Promise<void> {
  const outputDir = opts.output || config.outputDir;
  const effortRecords: EffortRecord[] = [];

  // Resolve glob patterns if provided
  let resolvedFiles = [...files];
  if (opts.pattern) {
    const globbed = await resolveSourceFiles(opts.pattern);
    resolvedFiles = [...resolvedFiles, ...globbed];
  }

  if (resolvedFiles.length === 0) {
    console.error(chalk.red('No source files found. Provide file paths or use --pattern <glob>'));
    process.exit(1);
  }

  console.log(chalk.cyan(`\nDev Assistant — Test Generator`));
  console.log(chalk.gray(`Model : ${config.model}`));
  console.log(chalk.gray(`Proxy : ${config.proxyUrl}`));
  console.log(chalk.gray(`Sonar : ${opts.sonar ? 'enabled (branch + exception coverage)' : 'standard'}`));
  console.log(chalk.gray(`Files : ${resolvedFiles.length}\n`));

  for (const filePath of resolvedFiles) {
    const language = detectLanguage(filePath) as SourceLanguage | null;
    if (!language) {
      console.warn(chalk.yellow(`  Skipping unsupported file: ${relPath(filePath)}`));
      continue;
    }

    const spinner = ora(`  Generating tests for ${chalk.bold(relPath(filePath))}`).start();

    try {
      const sourceCode = await readSourceFile(filePath);
      const fileName = path.basename(filePath);

      const systemPrompt = buildTestSystemPrompt(language, opts.sonar);
      const userPrompt = buildTestUserPrompt({ language, sourceCode, fileName, sonarFocus: opts.sonar });

      if (opts.dryRun) {
        spinner.succeed(chalk.gray(`  [dry-run] Would generate tests for ${relPath(filePath)}`));
        continue;
      }

      const testCode = await chat(systemPrompt, userPrompt, { temperature: 0.2 });

      // Derive output file name
      const testFileName = deriveTestFileName(fileName, language);
      const outPath = await writeOutput(outputDir, testFileName, testCode);

      const linesGenerated = testCode.split('\n').length;
      effortRecords.push(estimateEffort(linesGenerated, relPath(filePath)));

      spinner.succeed(`  ${chalk.green('✓')} ${relPath(filePath)} → ${chalk.cyan(relPath(outPath))}`);
    } catch (err) {
      spinner.fail(`  ${chalk.red('✗')} Failed: ${relPath(filePath)} — ${(err as Error).message}`);
    }
  }

  if (!opts.dryRun && effortRecords.length > 0) {
    printEffortSummary(effortRecords);
    console.log(chalk.gray(`Test files written to: ${outputDir}\n`));
  }
}
