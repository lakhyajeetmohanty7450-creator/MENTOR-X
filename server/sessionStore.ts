import type { EvaluateResponse } from '../shared/types.js';

export interface RunProgress {
  turnCount: number;
  completed: boolean;
}

export interface EvalSessionRecord {
  evalSessionId: string;
  preScore: number;
  preSubmitted: boolean;
  postSubmitted: boolean;
  linkedRunId: string | null;
  expiresAt: number;
}

export interface SessionStore {
  acquireLock(runId: string, lockToken: string, ttlMs: number): Promise<boolean>;
  releaseLock(runId: string, lockToken: string): Promise<void>;
  getProgress(runId: string): Promise<RunProgress | null>;
  setProgress(
    runId: string,
    turnCount: number,
    completed: boolean,
    ttlSeconds: number,
  ): Promise<void>;
  getIdempotency(runId: string, submissionId: string): Promise<EvaluateResponse | null>;
  setIdempotency(
    runId: string,
    submissionId: string,
    response: EvaluateResponse,
    ttlSeconds: number,
  ): Promise<void>;
  getEvalSession(evalSessionId: string): Promise<EvalSessionRecord | null>;
  setEvalSession(record: EvalSessionRecord, ttlSeconds: number): Promise<void>;
  claimPostAssessment(
    evalSessionId: string,
    linkedRunId: string,
    ttlSeconds: number,
  ): Promise<EvalSessionRecord | null>;
  claimRunForEval(
    runId: string,
    evalSessionId: string,
    ttlSeconds: number,
  ): Promise<boolean>;
}

export class SessionStoreError extends Error {
  readonly code: 'STATE_STORE_UNCONFIGURED' | 'STATE_STORE_UNAVAILABLE';

  constructor(
    message: string,
    code: 'STATE_STORE_UNCONFIGURED' | 'STATE_STORE_UNAVAILABLE',
  ) {
    super(message);
    this.name = 'SessionStoreError';
    this.code = code;
  }
}

export class InMemorySessionStore implements SessionStore {
  private readonly locks = new Map<string, { token: string; expiresAt: number }>();
  private readonly progress = new Map<string, { turnCount: number; completed: boolean; expiresAt: number }>();
  private readonly idempotency = new Map<string, { response: EvaluateResponse; expiresAt: number }>();
  private readonly evalSessions = new Map<string, { record: EvalSessionRecord; expiresAt: number }>();
  private readonly evalRunClaims = new Map<string, { evalSessionId: string; expiresAt: number }>();

  async acquireLock(runId: string, lockToken: string, ttlMs: number): Promise<boolean> {
    const now = Date.now();
    const existing = this.locks.get(runId);
    if (existing && existing.expiresAt > now) {
      return false;
    }
    this.locks.set(runId, { token: lockToken, expiresAt: now + ttlMs });
    return true;
  }

  async releaseLock(runId: string, lockToken: string): Promise<void> {
    const existing = this.locks.get(runId);
    if (existing && existing.token === lockToken) {
      this.locks.delete(runId);
    }
  }

  async getProgress(runId: string): Promise<RunProgress | null> {
    const entry = this.progress.get(runId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.progress.delete(runId);
      return null;
    }
    return { turnCount: entry.turnCount, completed: entry.completed };
  }

  async setProgress(
    runId: string,
    turnCount: number,
    completed: boolean,
    ttlSeconds: number,
  ): Promise<void> {
    const existing = this.progress.get(runId);
    const nextTurn = existing ? Math.max(existing.turnCount, turnCount) : turnCount;
    const nextCompleted = existing ? existing.completed || completed : completed;
    this.progress.set(runId, {
      turnCount: nextTurn,
      completed: nextCompleted,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async getIdempotency(
    runId: string,
    submissionId: string,
  ): Promise<EvaluateResponse | null> {
    const key = `${runId}:${submissionId}`;
    const entry = this.idempotency.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.idempotency.delete(key);
      return null;
    }
    return entry.response;
  }

  async setIdempotency(
    runId: string,
    submissionId: string,
    response: EvaluateResponse,
    ttlSeconds: number,
  ): Promise<void> {
    if (this.idempotency.size > 1000) {
      const firstKey = this.idempotency.keys().next().value;
      if (firstKey) this.idempotency.delete(firstKey);
    }
    this.idempotency.set(`${runId}:${submissionId}`, {
      response,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async getEvalSession(evalSessionId: string): Promise<EvalSessionRecord | null> {
    const entry = this.evalSessions.get(evalSessionId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.evalSessions.delete(evalSessionId);
      return null;
    }
    return entry.record;
  }

  async setEvalSession(record: EvalSessionRecord, ttlSeconds: number): Promise<void> {
    this.evalSessions.set(record.evalSessionId, {
      record,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async claimPostAssessment(
    evalSessionId: string,
    linkedRunId: string,
    ttlSeconds: number,
  ): Promise<EvalSessionRecord | null> {
    const entry = this.evalSessions.get(evalSessionId);
    const now = Date.now();
    if (!entry || now > entry.expiresAt || now > entry.record.expiresAt) {
      this.evalSessions.delete(evalSessionId);
      return null;
    }
    const rec = entry.record;
    if (!rec.preSubmitted || rec.postSubmitted) {
      return null;
    }
    if (rec.linkedRunId && rec.linkedRunId !== linkedRunId) {
      return null;
    }
    const updated: EvalSessionRecord = {
      ...rec,
      postSubmitted: true,
      linkedRunId,
    };
    this.evalSessions.set(evalSessionId, {
      record: updated,
      expiresAt: now + ttlSeconds * 1000,
    });
    return updated;
  }

  async claimRunForEval(
    runId: string,
    evalSessionId: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    const existing = this.evalRunClaims.get(runId);
    if (existing && existing.expiresAt > Date.now() && existing.evalSessionId !== evalSessionId) {
      return false;
    }
    this.evalRunClaims.set(runId, {
      evalSessionId,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }
}

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`.trim();

const CLAIM_EVAL_POST_LUA = `
local raw = redis.call("get", KEYS[1])
if not raw then
  return nil
end
local rec = cjson.decode(raw)
if not rec.preSubmitted or rec.postSubmitted then
  return nil
end
if tonumber(rec.expiresAt) <= tonumber(ARGV[2]) then
  return nil
end
if rec.linkedRunId ~= cjson.null and rec.linkedRunId ~= nil and rec.linkedRunId ~= ARGV[1] then
  return nil
end
rec.postSubmitted = true
rec.linkedRunId = ARGV[1]
local encoded = cjson.encode(rec)
redis.call("set", KEYS[1], encoded, "EX", tonumber(ARGV[3]))
return encoded
`.trim();

export class UpstashRedisSessionStore implements SessionStore {
  private readonly url: string;
  private readonly token: string;

  constructor(url: string, token: string) {
    this.url = url.replace(/\/+$/, '');
    this.token = token;
  }

  private async command<T = unknown>(args: (string | number)[]): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(this.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(args),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new SessionStoreError(
          'Session state store is temporarily unavailable. Your turn was not consumed — please retry.',
          'STATE_STORE_UNAVAILABLE',
        );
      }

      const data = (await res.json()) as { result?: T; error?: string };
      if (data.error) {
        throw new SessionStoreError(
          'Session state store returned an error. Your turn was not consumed — please retry.',
          'STATE_STORE_UNAVAILABLE',
        );
      }
      return data.result as T;
    } catch (err) {
      if (err instanceof SessionStoreError) throw err;
      throw new SessionStoreError(
        'Unable to reach session state store. Your turn was not consumed — please retry.',
        'STATE_STORE_UNAVAILABLE',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async acquireLock(runId: string, lockToken: string, ttlMs: number): Promise<boolean> {
    const key = `mx:lock:${runId}`;
    const result = await this.command<string | null>([
      'SET',
      key,
      lockToken,
      'NX',
      'PX',
      ttlMs,
    ]);
    return result === 'OK';
  }

  async releaseLock(runId: string, lockToken: string): Promise<void> {
    const key = `mx:lock:${runId}`;
    await this.command<number>([
      'EVAL',
      RELEASE_LOCK_LUA,
      1,
      key,
      lockToken,
    ]).catch(() => undefined);
  }

  async getProgress(runId: string): Promise<RunProgress | null> {
    const raw = await this.command<string | null>(['GET', `mx:prog:${runId}`]);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as RunProgress;
      if (typeof parsed.turnCount === 'number' && typeof parsed.completed === 'boolean') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  async setProgress(
    runId: string,
    turnCount: number,
    completed: boolean,
    ttlSeconds: number,
  ): Promise<void> {
    const existing = await this.getProgress(runId);
    const nextTurn = existing ? Math.max(existing.turnCount, turnCount) : turnCount;
    const nextCompleted = existing ? existing.completed || completed : completed;
    await this.command([
      'SET',
      `mx:prog:${runId}`,
      JSON.stringify({ turnCount: nextTurn, completed: nextCompleted }),
      'EX',
      ttlSeconds,
    ]);
  }

  async getIdempotency(
    runId: string,
    submissionId: string,
  ): Promise<EvaluateResponse | null> {
    const raw = await this.command<string | null>([
      'GET',
      `mx:idem:${runId}:${submissionId}`,
    ]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as EvaluateResponse;
    } catch {
      return null;
    }
  }

  async setIdempotency(
    runId: string,
    submissionId: string,
    response: EvaluateResponse,
    ttlSeconds: number,
  ): Promise<void> {
    await this.command([
      'SET',
      `mx:idem:${runId}:${submissionId}`,
      JSON.stringify(response),
      'EX',
      ttlSeconds,
    ]);
  }

  async getEvalSession(evalSessionId: string): Promise<EvalSessionRecord | null> {
    const raw = await this.command<string | null>(['GET', `mx:eval:${evalSessionId}`]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as EvalSessionRecord;
    } catch {
      return null;
    }
  }

  async setEvalSession(record: EvalSessionRecord, ttlSeconds: number): Promise<void> {
    await this.command([
      'SET',
      `mx:eval:${record.evalSessionId}`,
      JSON.stringify(record),
      'EX',
      ttlSeconds,
    ]);
  }

  async claimPostAssessment(
    evalSessionId: string,
    linkedRunId: string,
    ttlSeconds: number,
  ): Promise<EvalSessionRecord | null> {
    const raw = await this.command<string | null>([
      'EVAL',
      CLAIM_EVAL_POST_LUA,
      1,
      `mx:eval:${evalSessionId}`,
      linkedRunId,
      Date.now(),
      ttlSeconds,
    ]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as EvalSessionRecord;
    } catch {
      return null;
    }
  }

  async claimRunForEval(
    runId: string,
    evalSessionId: string,
    ttlSeconds: number,
  ): Promise<boolean> {
    const key = `mx:evalrun:${runId}`;
    const claimed = await this.command<string | null>([
      'SET',
      key,
      evalSessionId,
      'NX',
      'EX',
      ttlSeconds,
    ]);
    if (claimed === 'OK') return true;
    const current = await this.command<string | null>(['GET', key]);
    return current === evalSessionId;
  }
}

const localFallbackStore = new InMemorySessionStore();

export function getSessionStore(): SessionStore {
  const redisUrl =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const redisToken =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();

  if (redisUrl && redisToken) {
    return new UpstashRedisSessionStore(redisUrl, redisToken);
  }

  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  if (isProd) {
    throw new SessionStoreError(
      'Persistent session store is not configured in production (missing UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).',
      'STATE_STORE_UNCONFIGURED',
    );
  }

  return localFallbackStore;
}
