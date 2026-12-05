import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, sendJson } from '../../server/httpUtils.js';
import { handleEvaluate } from '../../server/tutorEngine.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, {
      ok: false,
      error: 'Method not allowed',
      code: 'INVALID_REQUEST',
      retryable: false,
    });
    return;
  }

  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, {
      ok: false,
      error: msg === 'PAYLOAD_TOO_LARGE' ? 'Request payload too large.' : 'Malformed JSON body.',
      code: 'INVALID_REQUEST',
      retryable: false,
    });
    return;
  }

  if (!body || typeof body !== 'object') {
    sendJson(res, 400, {
      ok: false,
      error: 'Request body must be a JSON object.',
      code: 'INVALID_REQUEST',
      retryable: false,
    });
    return;
  }

  const payload = body as Record<string, unknown>;
  try {
    const result = await handleEvaluate({
      runToken: typeof payload.runToken === 'string' ? payload.runToken : null,
      submissionId: typeof payload.submissionId === 'string' ? payload.submissionId : '',
      learnerMessage: typeof payload.learnerMessage === 'string' ? payload.learnerMessage : '',
    });
    sendJson(res, result.status, result.body);
  } catch {
    sendJson(res, 500, {
      ok: false,
      error: 'Unexpected server error. Your turn was not consumed — please retry.',
      code: 'INTERNAL_ERROR',
      retryable: true,
    });
  }
}
