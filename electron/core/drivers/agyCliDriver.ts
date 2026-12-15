import { spawn } from 'node:child_process';
import readline from 'node:readline';
import type { DriverInvokeContext, DriverInvokeResult } from './codexCliDriver.ts';
import { tokenCount, UsageTracker } from './usage.ts';

interface AgyResult {
  status?: string;
  response?: string;
  error?: string;
  usage?: Record<string, number>;
}

export function agyArguments(ctx: DriverInvokeContext) {
  const deny = ['mcp(*)'];
  if (!ctx.writable) deny.push('write_file(*)', 'execute_url(*)', 'download_url(*)');
  if (!ctx.writable || !ctx.allowShellCommands || ctx.allowedWritePrefixes?.length || ctx.blockedWritePrefixes?.length) {
    deny.push('command(*)');
  }
  const args = ['--input-format', 'stream-json', '--output-format', 'stream-json', '--disable-slash-commands',
    '--settings', JSON.stringify({ permissions: { deny } }), '--mode', ctx.writable ? 'accept-edits' : 'plan'];
  if (ctx.modelId) args.push('--model', ctx.modelId);
  return args;
}

export function runAgyCli(ctx: DriverInvokeContext, cli: string): Promise<DriverInvokeResult> {
  ctx.signal?.throwIfAborted();
  const prompt = [ctx.systemPrompt, ctx.userPrompt].join('\n\n---\n\n');
  const usage = new UsageTracker();
  return new Promise((resolve, reject) => {
    const child = spawn(cli, agyArguments(ctx), {
      cwd: ctx.cwd, windowsHide: true, signal: ctx.signal, env: { ...process.env, ...ctx.extraEnv },
    });
    let result: AgyResult | undefined;
    let diagnostics = '';
    const lines = readline.createInterface({ input: child.stdout });
    lines.on('line', line => {
      let event;
      try { event = JSON.parse(line); } catch { return; }
      if (event?.event === 'result') result = event.result;
      const step = event?.step_update;
      if (step?.step_type === 'tool' && step.state === 'DONE' && typeof step.tool_name === 'string') {
        const file = step.tool_input?.path ?? step.tool_args?.path ?? step.args?.path;
        const detail = step.tool_name === 'read_file' && typeof file === 'string' ? file.trim() : '';
        ctx.onToolCall?.(step.tool_name, detail);
      }
    });
    child.stderr.setEncoding('utf8').on('data', text => { diagnostics = (diagnostics + text).slice(-1500); });
    child.once('error', reject);
    child.stdin.once('error', error => {
      if ((error as NodeJS.ErrnoException).code !== 'EPIPE') reject(error);
    });
    child.once('close', code => {
      if (ctx.signal?.aborted) return reject(ctx.signal.reason);
      const finalText = typeof result?.response === 'string' ? result.response.trim() : '';
      if (code !== 0 || result?.status !== 'SUCCESS' || !finalText) {
        const reason = String(result?.error || diagnostics.trim() || '未收到完整结果').slice(-1500);
        const hint = /authenticat|sign[ -]?in|log[ -]?in/i.test(reason) ? '请在「设置 → 通道与凭据」登录 Antigravity。' : '';
        return reject(new Error(`Antigravity CLI 调用失败：${hint}${reason}`));
      }
      usage.text(finalText);
      ctx.onDelta?.(finalText);
      const counts = result.usage;
      if (counts && (counts.input_tokens || counts.output_tokens || counts.total_tokens)) {
        usage.record({
          inputTokens: tokenCount(counts.input_tokens), cachedInputTokens: tokenCount(counts.cache_read_tokens),
          outputTokens: tokenCount(counts.output_tokens), reasoningTokens: tokenCount(counts.thinking_tokens),
          totalTokens: tokenCount(counts.total_tokens),
        }, 'reported');
      } else usage.estimate(prompt, finalText);
      resolve({ finalText, usage: usage.finish() });
    });
    child.stdin.end(JSON.stringify({ event: 'user', message: { content: prompt } }) + '\n', 'utf8');
  });
}
