import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import healthHandler from './api/health.js';
import assessmentHandler from './api/assessment/evaluate.js';
import evaluateHandler from './api/tutor/evaluate.js';
import solutionHandler from './api/tutor/solution.js';

function mentorXApiPlugin(): Plugin {
  return {
    name: 'mentor-x-api-middleware',
    configureServer(server) {
      server.middlewares.use('/api/health', (req, res) => {
        healthHandler(req, res);
      });
      server.middlewares.use('/api/tutor/evaluate', (req, res) => {
        void evaluateHandler(req, res);
      });
      server.middlewares.use('/api/tutor/solution', (req, res) => {
        void solutionHandler(req, res);
      });
      server.middlewares.use('/api/assessment/evaluate', (req, res) => {
        void assessmentHandler(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), mentorXApiPlugin()],
  server: {
    port: 5173,
  },
});
