import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { glob } from 'glob';

export type SourceLanguage = 'typescript' | 'javascript' | 'python';

const EXTENSION_MAP: Record<string, SourceLanguage> = {
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.py': 'python',
};

const TEST_SUFFIX_MAP: Record<SourceLanguage, string> = {
  typescript: '.test.ts',
  javascript: '.test.js',
  python: '_test.py',
};

export function detectLanguage(filePath: string): SourceLanguage | null {
  const ext = path.extname(filePath).toLowerCase();
  return EXTENSION_MAP[ext] ?? null;
}

export function deriveTestFileName(sourceFile: string, language: SourceLanguage): string {
  const dir = path.dirname(sourceFile);
  const base = path.basename(sourceFile, path.extname(sourceFile));
  return path.join(dir, `${base}${TEST_SUFFIX_MAP[language]}`);
}

export async function readSourceFile(filePath: string): Promise<string> {
  return readFile(filePath, 'utf-8');
}

export async function writeOutput(outputDir: string, fileName: string, content: string): Promise<string> {
  if (!existsSync(outputDir)) {
    await mkdir(outputDir, { recursive: true });
  }
  const outPath = path.join(outputDir, fileName);
  await writeFile(outPath, content, 'utf-8');
  return outPath;
}

export async function resolveSourceFiles(pattern: string): Promise<string[]> {
  const files = await glob(pattern, { nodir: true });
  return files.sort();
}

/** Returns a human-readable relative path from cwd */
export function relPath(absPath: string): string {
  return path.relative(process.cwd(), absPath);
}
