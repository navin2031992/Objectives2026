import OpenAI from 'openai';
import { HttpsProxyAgent } from 'https-proxy-agent';
import { config } from './config.js';

let _client: OpenAI | null = null;

/**
 * Returns a singleton OpenAI-compatible client routed through ncproxy1:8080.
 * The proxy agent is injected at the fetch layer so all requests (streaming
 * and non-streaming) honour the corporate proxy without extra configuration.
 */
export function getClient(): OpenAI {
  if (_client) return _client;

  const fetchOptions: RequestInit = {};

  if (config.proxyUrl) {
    const agent = new HttpsProxyAgent(config.proxyUrl);
    // Node ≥ 18 undici fetch accepts `dispatcher`; fall back to agent for older runtimes
    (fetchOptions as Record<string, unknown>)['agent'] = agent;
    (fetchOptions as Record<string, unknown>)['dispatcher'] = agent;
  }

  _client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    defaultHeaders: {
      'X-Source': 'dev-assistant-cli',
    },
    // Inject proxy-aware fetch
    fetch: (url: RequestInfo | URL, init?: RequestInit) =>
      fetch(url, { ...fetchOptions, ...init }),
  });

  return _client;
}

/**
 * Thin wrapper around chat completions. Returns the full text of the first
 * choice so callers do not need to drill into the response shape.
 */
export async function chat(
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  const client = getClient();

  const response = await client.chat.completions.create({
    model: config.model,
    temperature: options.temperature ?? 0.3,
    max_tokens: options.maxTokens ?? 4096,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  return response.choices[0]?.message?.content?.trim() ?? '';
}
