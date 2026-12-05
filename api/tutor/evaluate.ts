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
  const customInputRaw =
    payload.customExerciseInput && typeof payload.customExerciseInput === 'object'
      ? (payload.customExerciseInput as Record<string, unknown>)
      : undefined;

  try {
    const result = await handleEvaluate({
      mode: payload.mode === 'custom' ? 'custom' : 'official',
      customExerciseInput: customInputRaw
        ? {
            arrayInput:
              typeof customInputRaw.arrayInput === 'string'
                ? customInputRaw.arrayInput
                : '',
            targetInput:
              typeof customInputRaw.targetInput === 'string' ||
              typeof customInputRaw.targetInput === 'number'
                ? customInputRaw.targetInput
                : '',
          }
        : undefined,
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
