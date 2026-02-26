import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline';
import type {
  ChatMessage,
  ReadThreadResponse,
  StreamEvent,
  ThreadListResponse,
  ThreadSummary,
} from '../../shared/ipcSchemas';

type JsonRecord = Record<string, unknown>;

type PendingRequest = {
  resolve: (value: JsonRecord) => void;
  reject: (reason?: unknown) => void;
  timeout: ReturnType<typeof setTimeout>;
};

type ActiveTurnContext = {
  streamId: string;
  threadId: string;
  turnId: string | null;
  emit: (event: StreamEvent) => void;
  done: boolean;
  interruptRequested: boolean;
};

type PrepareTurnParams = {
  streamId: string;
  cwd: string;
  threadId: string | null;
  emit: (event: StreamEvent) => void;
};

type RunTurnParams = {
  streamId: string;
  prompt: string;
  cwd: string;
};

function asRecord(value: unknown): JsonRecord | null {
  if (!value || typeof value !== 'object') return null;
  return value as JsonRecord;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function shortText(value: string, max = 120): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max)}...`;
}

function summarizeItem(item: JsonRecord | null): { itemId: string | null; itemType: string | null; summary: string } {
  if (!item) {
    return {
      itemId: null,
      itemType: null,
      summary: 'Item update',
    };
  }

  const itemId = asString(item.id);
  const itemType = asString(item.type);

  if (itemType === 'agentMessage') {
    const text = asString(item.text);
    return {
      itemId,
      itemType,
      summary: text ? `Assistant: ${shortText(text)}` : 'Assistant message',
    };
  }

  if (itemType === 'reasoning') {
    return {
      itemId,
      itemType,
      summary: 'Reasoning update',
    };
  }

  if (itemType === 'commandExecution') {
    const command = asString(item.command) ?? 'command';
    const status = asString(item.status);
    return {
      itemId,
      itemType,
      summary: status ? `Command (${status}): ${shortText(command, 80)}` : `Command: ${shortText(command, 80)}`,
    };
  }

  if (itemType === 'fileChange') {
    const changes = Array.isArray(item.changes) ? item.changes.length : 0;
    const status = asString(item.status);
    return {
      itemId,
      itemType,
      summary: status ? `File change (${status})${changes > 0 ? ` • ${changes} file(s)` : ''}` : 'File change',
    };
  }

  if (itemType === 'mcpToolCall') {
    const server = asString(item.server) ?? 'mcp';
    const tool = asString(item.tool) ?? 'tool';
    const status = asString(item.status);
    return {
      itemId,
      itemType,
      summary: status ? `${server}/${tool} (${status})` : `${server}/${tool}`,
    };
  }

  if (itemType === 'plan') {
    const text = asString(item.text);
    return {
      itemId,
      itemType,
      summary: text ? `Plan: ${shortText(text, 90)}` : 'Plan updated',
    };
  }

  return {
    itemId,
    itemType,
    summary: itemType ? `${itemType} update` : 'Item update',
  };
}

export class CodexAppServerService {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private rl: Interface | null = null;
  private connecting: Promise<void> | null = null;
  private nextId = 1;

  private readonly pending = new Map<string, PendingRequest>();
  private readonly activeTurnsByStreamId = new Map<string, ActiveTurnContext>();
  private readonly activeTurnsByThreadId = new Map<string, ActiveTurnContext>();

  private readonly appServerArgs = [
    'app-server',
    '-c',
    'mcp_servers.context7.enabled=false',
    '-c',
    'mcp_servers.sequentialthinking.enabled=false',
    '-c',
    'mcp_servers.shadcn.enabled=false',
  ];

  private makeId(prefix: string): string {
    const id = `${prefix}-${Date.now()}-${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  private sendRaw(payload: JsonRecord): void {
    if (!this.proc) {
      throw new Error('Codex app-server is not running');
    }
    this.proc.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  private handleLine(line: string): void {
    let message: JsonRecord;
    try {
      message = JSON.parse(line) as JsonRecord;
    } catch {
      return;
    }

    const method = asString(message.method);
    if (method) {
      this.handleNotification(method, asRecord(message.params));
      return;
    }

    const id = asString(message.id) ?? String(message.id ?? '');
    if (!id) return;

    const pending = this.pending.get(id);
    if (!pending) return;

    this.pending.delete(id);
    clearTimeout(pending.timeout);

    const errorPayload = asRecord(message.error);
    if (errorPayload) {
      const errorMessage = asString(errorPayload.message) ?? 'Codex app-server request failed';
      pending.reject(new Error(errorMessage));
      return;
    }

    const result = asRecord(message.result);
    pending.resolve(result ?? {});
  }

  private handleNotification(method: string, params: JsonRecord | null): void {
    if (!params) return;

    if (method === 'error') {
      const message = asString(params.message) ?? 'Codex app-server error';
      this.failAllActiveTurns(message);
      return;
    }

    const threadId = asString(params.threadId);
    if (!threadId) return;

    const context = this.activeTurnsByThreadId.get(threadId);
    if (!context || context.done) return;

    if (method === 'turn/started') {
      const turn = asRecord(params.turn);
      const turnId = asString(turn?.id);
      if (turnId) {
        context.turnId = turnId;
      }
      context.emit({
        type: 'activity',
        method,
        message: turnId ? `Turn started (${turnId})` : 'Turn started',
      });
      context.emit({
        type: 'turn_started',
        turnId: turnId ?? undefined,
      });
      if (context.interruptRequested) {
        this.sendInterrupt(context);
      }
      return;
    }

    if (method === 'item/started') {
      const item = asRecord(params.item);
      const { itemId, itemType, summary } = summarizeItem(item);
      if (!itemId || !itemType) return;
      context.emit({
        type: 'item_started',
        itemId,
        itemType,
        summary,
      });
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType,
        message: summary,
      });
      return;
    }

    if (method === 'item/agentMessage/delta') {
      const itemId = asString(params.itemId);
      const delta = asString(params.delta);
      if (!itemId || delta === null) return;
      context.emit({
        type: 'assistant_delta',
        itemId,
        delta,
      });
      return;
    }

    if (method === 'item/plan/delta') {
      const itemId = asString(params.itemId);
      const delta = asString(params.delta);
      if (!itemId || delta === null) return;
      context.emit({
        type: 'plan_delta',
        itemId,
        delta,
      });
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType: 'plan',
        message: `Plan: ${shortText(delta, 110)}`,
      });
      return;
    }

    if (method === 'item/reasoning/summaryTextDelta') {
      const itemId = asString(params.itemId);
      const delta = asString(params.delta);
      const summaryIndex = asNumber(params.summaryIndex);
      if (!itemId || delta === null || summaryIndex === null) return;
      context.emit({
        type: 'reasoning_summary_delta',
        itemId,
        delta,
        summaryIndex: Math.floor(summaryIndex),
      });
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType: 'reasoning',
        message: `Reasoning: ${shortText(delta, 110)}`,
      });
      return;
    }

    if (method === 'item/reasoning/summaryPartAdded') {
      const itemId = asString(params.itemId);
      const summaryIndex = asNumber(params.summaryIndex);
      if (!itemId || summaryIndex === null) return;
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType: 'reasoning',
        message: `Reasoning section ${Math.floor(summaryIndex) + 1}`,
      });
      return;
    }

    if (method === 'item/reasoning/textDelta') {
      const itemId = asString(params.itemId);
      const delta = asString(params.delta);
      if (!itemId || delta === null) return;
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType: 'reasoning',
        message: `Reasoning (raw): ${shortText(delta, 110)}`,
      });
      return;
    }

    if (method === 'item/commandExecution/outputDelta') {
      const itemId = asString(params.itemId);
      const delta = asString(params.delta);
      if (!itemId || delta === null) return;
      context.emit({
        type: 'command_output_delta',
        itemId,
        delta,
      });
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType: 'commandExecution',
        message: `Command output: ${shortText(delta, 110)}`,
      });
      return;
    }

    if (method === 'item/fileChange/outputDelta') {
      const itemId = asString(params.itemId);
      const delta = asString(params.delta);
      if (!itemId || delta === null) return;
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType: 'fileChange',
        message: `File change output: ${shortText(delta, 110)}`,
      });
      return;
    }

    if (method === 'turn/plan/updated') {
      const explanation = asString(params.explanation);
      const plan = Array.isArray(params.plan) ? params.plan : [];
      context.emit({
        type: 'activity',
        method,
        message: explanation
          ? `Plan update: ${shortText(explanation, 120)}`
          : `Plan update (${plan.length} step${plan.length === 1 ? '' : 's'})`,
      });
      return;
    }

    if (method === 'turn/diff/updated') {
      const diff = asString(params.diff);
      const summary = diff ? shortText(diff, 110) : 'Diff updated';
      context.emit({
        type: 'activity',
        method,
        message: `Diff: ${summary}`,
      });
      return;
    }

    if (method === 'thread/tokenUsage/updated') {
      context.emit({
        type: 'activity',
        method,
        message: 'Token usage updated',
      });
      return;
    }

    if (method === 'item/completed') {
      const item = asRecord(params.item);
      if (!item) return;
      const { itemId, itemType, summary } = summarizeItem(item);
      if (!itemId || !itemType) return;
      if (itemType === 'agentMessage') {
        const text = asString(item.text);
        if (text !== null) {
          context.emit({
            type: 'assistant_final',
            itemId,
            text,
          });
        }
      }
      context.emit({
        type: 'item_completed',
        itemId,
        itemType,
        summary,
      });
      context.emit({
        type: 'activity',
        method,
        itemId,
        itemType,
        message: summary,
      });
      return;
    }

    if (method === 'turn/completed') {
      const turn = asRecord(params.turn);
      const status = asString(turn?.status);
      const errorInfo = asRecord(turn?.error);
      const errorMessage = asString(errorInfo?.message);
      context.emit({
        type: 'activity',
        method,
        message: status ? `Turn ${status}` : 'Turn completed',
      });

      if (status === 'failed') {
        context.emit({
          type: 'turn_failed',
          message: errorMessage ?? 'Turn failed',
        });
      } else {
        context.emit({
          type: 'turn_completed',
          status: status === 'interrupted' ? 'interrupted' : 'completed',
        });
      }

      this.finishContext(context);
    }
  }

  private failAllActiveTurns(message: string): void {
    for (const context of this.activeTurnsByStreamId.values()) {
      context.emit({
        type: 'error',
        message,
      });
      context.emit({
        type: 'turn_failed',
        message,
      });
      this.finishContext(context);
    }
  }

  private onProcessClosed(code: number | null, signal: NodeJS.Signals | null): void {
    const reason = signal
      ? `codex app-server exited by signal ${signal}`
      : `codex app-server exited with code ${code ?? 1}`;

    for (const [id, pending] of this.pending) {
      this.pending.delete(id);
      clearTimeout(pending.timeout);
      pending.reject(new Error(reason));
    }

    this.failAllActiveTurns(reason);
    this.proc = null;
    this.rl?.close();
    this.rl = null;
  }

  private async ensureConnected(): Promise<void> {
    if (this.proc) return;
    if (this.connecting) {
      await this.connecting;
      return;
    }

    this.connecting = (async () => {
      const proc = spawn('codex', this.appServerArgs, {
        stdio: ['pipe', 'pipe', 'pipe'],
        cwd: '/tmp',
      });
      this.proc = proc;

      this.rl = createInterface({
        input: proc.stdout,
        crlfDelay: Number.POSITIVE_INFINITY,
      });

      this.rl.on('line', (line) => {
        this.handleLine(line);
      });

      proc.once('close', (code, signal) => {
        this.onProcessClosed(code, signal);
      });

      proc.once('error', (error) => {
        this.onProcessClosed(null, null);
        this.failAllActiveTurns(`Failed to spawn codex app-server: ${error.message}`);
      });

      await this.requestRaw('initialize', {
        clientInfo: {
          name: 'code-helm',
          title: 'Code Helm',
          version: '1.0.0',
        },
        capabilities: {
          experimentalApi: true,
          optOutNotificationMethods: null,
        },
      });

      this.sendRaw({ method: 'initialized' });
    })();

    try {
      await this.connecting;
    } finally {
      this.connecting = null;
    }
  }

  private async requestRaw(method: string, params?: JsonRecord): Promise<JsonRecord> {
    if (!this.proc) {
      throw new Error('Codex app-server is not running');
    }

    const id = this.makeId(method.replaceAll('/', '_'));

    return await new Promise<JsonRecord>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timed out calling ${method}`));
      }, 20_000);

      this.pending.set(id, { resolve, reject, timeout });

      this.sendRaw(params === undefined ? { id, method } : { id, method, params });
    });
  }

  private async request(method: string, params?: JsonRecord): Promise<JsonRecord> {
    await this.ensureConnected();
    return await this.requestRaw(method, params);
  }

  private finishContext(context: ActiveTurnContext): void {
    if (context.done) return;
    context.done = true;

    this.activeTurnsByStreamId.delete(context.streamId);
    this.activeTurnsByThreadId.delete(context.threadId);

    context.emit({ type: 'stream_closed' });
  }

  private sendInterrupt(context: ActiveTurnContext): void {
    if (!context.threadId || !context.turnId || !this.proc) {
      return;
    }

    try {
      this.sendRaw({
        id: this.makeId('turn_interrupt'),
        method: 'turn/interrupt',
        params: {
          threadId: context.threadId,
          turnId: context.turnId,
        },
      });
    } catch {
      // Best effort only.
    }
  }

  async warmup(): Promise<void> {
    try {
      await this.ensureConnected();
    } catch {
      // Best-effort startup warmup; normal request flow will retry.
    }
  }

  dispose(): void {
    this.rl?.close();
    this.rl = null;

    if (this.proc && !this.proc.killed) {
      this.proc.kill('SIGTERM');
    }

    this.proc = null;
  }

  async listThreadsByCwd(cwd: string, cursor: string | null): Promise<ThreadListResponse> {
    const result = await this.request('thread/list', {
      cwd,
      archived: false,
      sourceKinds: ['appServer'],
      sortKey: 'updated_at',
      limit: 50,
      cursor,
    });

    const data = Array.isArray(result.data)
      ? result.data
          .map((entry): ThreadSummary | null => {
            const thread = asRecord(entry);
            if (!thread) return null;

            const id = asString(thread.id);
            if (!id) return null;

            const createdAt = asNumber(thread.createdAt);
            const updatedAt = asNumber(thread.updatedAt);

            return {
              id,
              preview: asString(thread.preview) ?? 'New thread',
              createdAt: Math.floor(createdAt ?? Date.now() / 1000),
              updatedAt: Math.floor(updatedAt ?? Date.now() / 1000),
            };
          })
          .filter((thread): thread is ThreadSummary => thread !== null)
      : [];

    return {
      data,
      nextCursor: asString(result.nextCursor),
    };
  }

  async readThread(threadId: string): Promise<ReadThreadResponse> {
    const result = await this.request('thread/read', {
      threadId,
      includeTurns: true,
    });

    const thread = asRecord(result.thread);
    const turns = Array.isArray(thread?.turns) ? thread.turns : [];
    const messages: ChatMessage[] = [];

    for (const turnValue of turns) {
      const turn = asRecord(turnValue);
      if (!turn) continue;

      const items = Array.isArray(turn.items) ? turn.items : [];

      for (const itemValue of items) {
        const item = asRecord(itemValue);
        if (!item) continue;

        const itemType = asString(item.type);
        if (itemType === 'userMessage') {
          const textParts: string[] = [];
          const content = Array.isArray(item.content) ? item.content : [];
          for (const inputValue of content) {
            const input = asRecord(inputValue);
            if (!input) continue;
            if (asString(input.type) !== 'text') continue;
            const text = asString(input.text);
            if (text) {
              textParts.push(text);
            }
          }

          const text = textParts.join('\n').trim();
          if (!text) continue;

          messages.push({
            id: asString(item.id) ?? `user-${messages.length + 1}`,
            role: 'user',
            text,
          });
          continue;
        }

        if (itemType === 'agentMessage') {
          const text = asString(item.text) ?? '';
          if (!text.trim()) continue;

          messages.push({
            id: asString(item.id) ?? `assistant-${messages.length + 1}`,
            role: 'assistant',
            text,
          });
        }
      }
    }

    return {
      threadId,
      messages,
    };
  }

  async prepareTurn({ streamId, cwd, threadId, emit }: PrepareTurnParams): Promise<{ threadId: string }> {
    if (this.activeTurnsByStreamId.has(streamId)) {
      throw new Error('A stream with this id already exists');
    }

    await this.ensureConnected();

    const normalizedThreadId = threadId?.trim() ?? '';
    let activeThreadId = normalizedThreadId;

    if (!activeThreadId) {
      const result = await this.request('thread/start', {
        experimentalRawEvents: false,
        persistExtendedHistory: true,
        cwd,
        sandbox: 'workspace-write',
        approvalPolicy: 'on-request',
      });
      const thread = asRecord(result.thread);
      const createdThreadId = asString(thread?.id);
      if (!createdThreadId) {
        throw new Error('Missing threadId from thread/start');
      }
      activeThreadId = createdThreadId;
    } else {
      await this.request('thread/resume', {
        threadId: activeThreadId,
        cwd,
        sandbox: 'workspace-write',
        approvalPolicy: 'on-request',
      });
    }

    const context: ActiveTurnContext = {
      streamId,
      threadId: activeThreadId,
      turnId: null,
      emit,
      done: false,
      interruptRequested: false,
    };

    this.activeTurnsByStreamId.set(streamId, context);
    this.activeTurnsByThreadId.set(activeThreadId, context);

    emit({
      type: 'thread_started',
      threadId: activeThreadId,
    });

    return { threadId: activeThreadId };
  }

  async runTurn({ streamId, prompt, cwd }: RunTurnParams): Promise<void> {
    const context = this.activeTurnsByStreamId.get(streamId);
    if (!context) {
      return;
    }

    try {
      const turnStartResult = await this.request('turn/start', {
        threadId: context.threadId,
        input: [{ type: 'text', text: prompt, text_elements: [] }],
        effort: 'low',
        approvalPolicy: 'on-request',
        cwd,
      });

      const turn = asRecord(turnStartResult.turn);
      const startedTurnId = asString(turn?.id);
      if (startedTurnId) {
        context.turnId = startedTurnId;
      }

      if (context.interruptRequested) {
        this.sendInterrupt(context);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to start Codex turn';
      context.emit({
        type: 'error',
        message,
      });
      context.emit({
        type: 'turn_failed',
        message,
      });
      this.finishContext(context);
    }
  }

  interrupt(streamId: string): boolean {
    const context = this.activeTurnsByStreamId.get(streamId);
    if (!context) {
      return false;
    }

    context.interruptRequested = true;
    this.sendInterrupt(context);
    return true;
  }
}
