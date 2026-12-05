import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from '../server/httpUtils.js';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  const configured = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() !== '' &&
      process.env.GEMINI_API_KEY.trim() !== 'your_actual_secret',
  );

  sendJson(res, 200, {
    ok: true,
    service: 'MENTOR-X',
    status: 'healthy',
    aiConfigured: configured,
    model: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
    timestamp: new Date().toISOString(),
  });
}
