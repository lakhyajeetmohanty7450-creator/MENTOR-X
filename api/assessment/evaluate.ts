import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJsonBody, sendJson } from '../../server/httpUtils.js';
import {
  EvaluateAssessmentRequestSchema,
  evaluateAssessmentSubmission,
  getPublicAssessmentQuestions,
} from '../../server/learningEvaluation.js';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method === 'GET') {
    const rawUrl = req.url || '';
    const queryIdx = rawUrl.indexOf('?');
    const search = queryIdx >= 0 ? new URLSearchParams(rawUrl.slice(queryIdx + 1)) : null;
    const phaseParam = search?.get('phase') === 'post' ? 'post' : 'pre';
    sendJson(res, 200, {
      ok: true,
      phase: phaseParam,
      questions: getPublicAssessmentQuestions(phaseParam),
    });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, {
      ok: false,
      error: 'Method not allowed',
      code: 'INVALID_REQUEST',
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
    });
    return;
  }

  const parsed = EvaluateAssessmentRequestSchema.safeParse(body);
  if (!parsed.success) {
    sendJson(res, 400, {
      ok: false,
      error: 'Invalid assessment submission.',
      code: 'INVALID_REQUEST',
    });
    return;
  }

  const result = evaluateAssessmentSubmission(parsed.data);
  sendJson(res, 200, { ok: true, evaluation: result });
}
