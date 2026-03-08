import 'dotenv/config';

export interface DevAssistantConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  proxyUrl: string | undefined;
  outputDir: string;
}

function requireEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    console.error(`[dev-assistant] Missing required env var: ${name}`);
    console.error(`Copy .env.example to .env and configure it.`);
    process.exit(1);
  }
  return value;
}

export const config: DevAssistantConfig = {
  baseURL: process.env['OPENAI_BASE_URL'] ?? 'http://ncproxy1:8080/v1',
  apiKey: requireEnv('OPENAI_API_KEY', 'dev-assistant-key'),
  model: process.env['OPENAI_MODEL'] ?? 'gpt-4o',
  proxyUrl: process.env['HTTPS_PROXY'] ?? process.env['HTTP_PROXY'] ?? 'http://ncproxy1:8080',
  outputDir: process.env['OUTPUT_DIR'] ?? './dev-assistant-output',
};
