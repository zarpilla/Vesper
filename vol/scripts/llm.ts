/**
 * El model dels scripts (el dissenyador i el que valora): una pregunta → una resposta de text.
 *
 * Per defecte, amb la subscripció (Pro, Max...) a través del Claude Agent SDK, com el proveïdor `subscription` de Verba:
 * no costa diners de l'API, gasta dels límits del pla (els de Claude Code). S'hi entra amb CLAUDE_CODE_OAUTH_TOKEN
 * (`claude setup-token`) o, sense, amb el login de Claude Code d'aquest ordinador. Només per a nosaltres, en
 * desenvolupament: un servidor obert a altres jugadors no pot fer servir el pla d'una persona.
 *
 * Amb VESPER_LLM=api, l'API d'Anthropic (ANTHROPIC_API_KEY), que es paga per token.
 *
 * VESPER_MODEL (per defecte claude-opus-5-5), VESPER_EFFORT (per defecte high).
 */
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const MODEL = process.env.VESPER_MODEL || 'claude-opus-5-5';
export const EFFORT = (process.env.VESPER_EFFORT || 'high') as 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export const PROVIDER = process.env.VESPER_LLM === 'api' ? 'api' : 'subscription';

export interface Answer {
  text: string;
  /** El que ha costat en diners de l'API (0 amb la subscripció). */
  cost: number;
  /** Tokens de sortida (per saber-ne la mida). */
  output: number;
}

/** Preus de claude-opus-5-5, $ per milió de tokens (només per a l'API). */
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };

/** El que rep el procés de l'SDK del nostre entorn. Mai una clau de l'API: amb una, pagaria l'API en comptes del pla. */
function childEnv(): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { CLAUDE_CODE_MAX_RETRIES: '2', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };
  for (const k of ['HOME', 'USER', 'PATH', 'LANG', 'TMPDIR', 'CLAUDE_CONFIG_DIR', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS']) if (process.env[k]) env[k] = process.env[k];
  if (process.env.CLAUDE_CODE_OAUTH_TOKEN) env.CLAUDE_CODE_OAUTH_TOKEN = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  return env;
}

async function viaSubscription(system: string, prompt: string): Promise<Answer> {
  const { query } = await import('@anthropic-ai/claude-agent-sdk');
  // (una carpeta buida: cap instrucció de projecte per llegir)
  const cwd = path.join(os.tmpdir(), 'vesper-dissenyador');
  mkdirSync(cwd, { recursive: true });
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), Number(process.env.VESPER_TIMEOUT_MS) || 15 * 60_000);
  let result: any;
  let limitReset = 0;
  try {
    for await (const m of query({
      prompt,
      options: {
        model: MODEL,
        effort: EFFORT,
        systemPrompt: system,
        cwd,
        abortController,
        env: childEnv(),
        maxTurns: 1,
        tools: [],
        mcpServers: {},
        strictMcpConfig: true,
        settingSources: [],
        persistSession: false,
      },
    })) {
      if (m.type === 'system' && m.subtype === 'init') {
        // «none» o «oauth» és el pla; qualsevol altra cosa és una clau de l'API desada per Claude Code.
        if (m.apiKeySource !== 'none' && m.apiKeySource !== 'oauth') throw new Error(`Claude Code hi entra amb una clau de l'API (${m.apiKeySource}), no amb la subscripció`);
      } else if (m.type === 'rate_limit_event') {
        const info = m.rate_limit_info;
        if (info.status === 'rejected' && info.resetsAt) limitReset = info.resetsAt * 1000;
        if (info.isUsingOverage) console.warn('[llm] més enllà dels límits del pla: aquesta crida es paga com a ús extra');
      } else if (m.type === 'result') result = m;
    }
  } catch (err) {
    if (abortController.signal.aborted) throw new Error('subscripció: ha trigat massa');
    if (!result) throw err;
  } finally {
    clearTimeout(timer);
    abortController.abort();
  }
  if (!result) throw new Error('subscripció: cap resposta');
  if (result.subtype !== 'success' || result.is_error) {
    const text = result.subtype === 'success' ? result.result : (result.errors ?? []).join('; ');
    if (limitReset) throw new Error(`s'ha acabat el límit del pla (torna a ${new Date(limitReset).toLocaleString()}): ${text.slice(0, 200)}`);
    throw new Error(`subscripció: ${String(text).slice(0, 300)}`);
  }
  if (result.stop_reason === 'refusal') throw new Error('el model no ho ha volgut fer (refusal)');
  return { text: result.result, cost: 0, output: result.usage?.output_tokens ?? 0 };
}

async function viaApi(system: string, prompt: string): Promise<Answer> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic();
  const res = await client.beta.messages
    .stream({
      model: MODEL,
      max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: EFFORT },
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: prompt }],
    })
    .finalMessage();
  if (res.stop_reason === 'refusal') throw new Error('el model no ho ha volgut fer (refusal)');
  const u = res.usage;
  const cost = ((u.input_tokens ?? 0) * PRICE.input + (u.output_tokens ?? 0) * PRICE.output + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite) / 1e6;
  return { text: res.content.map((b) => (b.type === 'text' ? b.text : '')).join(''), cost, output: u.output_tokens ?? 0 };
}

/** Una pregunta al model (amb el `system`, que es repeteix igual a cada crida i va a la memòria cau). */
export const ask = (system: string, prompt: string): Promise<Answer> => (PROVIDER === 'api' ? viaApi(system, prompt) : viaSubscription(system, prompt));
