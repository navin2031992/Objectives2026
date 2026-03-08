#!/usr/bin/env node
/**
 * Dev Assistant CLI
 * Internal OpenAI-compatible utility routed through ncproxy1:8080
 *
 * Commands:
 *   generate-tests  — AI-powered unit + edge test generation (Jest/Vitest, pytest)
 *   generate-code   — AI-powered code generation from requirements
 *   qa-boost        — Gherkin BDD user story generation (Intellimatch QA Boost)
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { runGenerateTests } from './commands/generate-tests.js';
import { runGenerateCode } from './commands/generate-code.js';
import { runQABoost } from './commands/qa-boost.js';

const program = new Command();

program
  .name('dev-assistant')
  .description(
    'Internal Dev Assistant — AI test generation, code generation, and QA Boost\n' +
      'Routes all requests through ncproxy1:8080 to an OpenAI-compatible endpoint.',
  )
  .version('1.0.0');

// ─── generate-tests ────────────────────────────────────────────────────────────
program
  .command('generate-tests [files...]')
  .alias('gt')
  .description(
    'Generate unit tests and edge-case tests for TypeScript, JavaScript, or Python source files.\n' +
      'Use --sonar to target SonarQube branch and exception coverage rules.',
  )
  .option('-p, --pattern <glob>', 'Glob pattern to match source files (e.g. "src/**/*.ts")')
  .option('-o, --output <dir>', 'Output directory for generated test files', './dev-assistant-output')
  .option('--sonar', 'Enable Sonar-focused prompts (branch coverage, exception paths)', false)
  .option('--dry-run', 'Preview files that would be processed without calling the API', false)
  .addHelpText(
    'after',
    `
Examples:
  $ dev-assistant gt src/services/UserService.ts --sonar
  $ dev-assistant gt --pattern "src/**/*.py" -o ./tests/generated
  $ dev-assistant gt src/utils/math.ts src/utils/dates.ts --dry-run`,
  )
  .action(async (files: string[], opts) => {
    await runGenerateTests(files, {
      sonar: opts.sonar,
      output: opts.output,
      dryRun: opts.dryRun,
      pattern: opts.pattern,
    });
  });

// ─── generate-code ─────────────────────────────────────────────────────────────
program
  .command('generate-code <requirement>')
  .alias('gc')
  .description(
    'Generate production-ready code from a plain-text requirement description.\n' +
      'Prints an effort savings report showing ≥30% reduction in manual coding time.',
  )
  .option('-l, --language <lang>', 'Target language (typescript|javascript|python|java|csharp)', 'typescript')
  .option('-o, --output <dir>', 'Output directory', './dev-assistant-output')
  .option('--out-file <name>', 'Output file name (default: generated.<ext>)')
  .option('--context <file>', 'Path to a file with existing code context (interfaces, types, etc.)')
  .option('--style <file>', 'Path to a coding style guide file')
  .option('--dry-run', 'Preview without calling the API', false)
  .addHelpText(
    'after',
    `
Examples:
  $ dev-assistant gc "Create a UserRepository class with CRUD methods" -l typescript
  $ dev-assistant gc "REST endpoint for product search with pagination" -l python --out-file search.py
  $ dev-assistant gc "Retry decorator with exponential backoff" -l typescript --context src/types.ts`,
  )
  .action(async (requirement: string, opts) => {
    await runGenerateCode(requirement, {
      language: opts.language,
      output: opts.output,
      outFile: opts.outFile,
      context: opts.context,
      style: opts.style,
      dryRun: opts.dryRun,
    });
  });

// ─── qa-boost ──────────────────────────────────────────────────────────────────
program
  .command('qa-boost [requirement]')
  .alias('qab')
  .description(
    'QA Boost — Intellimatch requirement enhancement.\n' +
      'Converts requirements into Gherkin BDD feature files, reducing manual story-writing effort by ≥30%.',
  )
  .option('-o, --output <dir>', 'Output directory for .feature files', './dev-assistant-output')
  .option('--req-file <file>', 'Path to a text file containing the requirement')
  .option('--batch <file>', 'Path to file with one requirement per line (bulk processing)')
  .option('--domain <domain>', 'Business domain / module name (e.g. "Intellimatch Search")')
  .option('--persona <persona>', 'Primary user persona (e.g. "recruiter", "job seeker")')
  .option('--existing-stories <file>', 'Path to existing .feature files for deduplication context')
  .option('--dry-run', 'Preview without calling the API', false)
  .addHelpText(
    'after',
    `
Examples:
  $ dev-assistant qab "User can filter job matches by location and salary range" --domain "Intellimatch Search"
  $ dev-assistant qab --req-file requirements/US-042.txt --persona "recruiter"
  $ dev-assistant qab --batch requirements/sprint-23.txt --domain "Intellimatch" -o ./features`,
  )
  .action(async (requirement: string | undefined, opts) => {
    await runQABoost(requirement, {
      output: opts.output,
      reqFile: opts.reqFile,
      batch: opts.batch,
      domain: opts.domain,
      persona: opts.persona,
      existingStories: opts.existingStories,
      dryRun: opts.dryRun,
    });
  });

// ─── info ───────────────────────────────────────────────────────────────────────
program
  .command('info')
  .description('Show current configuration (proxy, model, output dir)')
  .action(() => {
    // Lazy import to avoid loading config if not needed
    import('./config.js').then(({ config }) => {
      console.log(chalk.cyan('\nDev Assistant — Configuration'));
      console.log(`  Base URL  : ${config.baseURL}`);
      console.log(`  Proxy     : ${config.proxyUrl}`);
      console.log(`  Model     : ${config.model}`);
      console.log(`  Output    : ${config.outputDir}`);
      console.log(
        `  API Key   : ${config.apiKey.length > 8 ? config.apiKey.slice(0, 4) + '****' + config.apiKey.slice(-4) : '(set)'}\n`,
      );
    });
  });

program.parse();
