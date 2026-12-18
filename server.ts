import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('not configured')) {
    return {
      status: 400,
      message: 'Invalid or missing Gemini API key. Please configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please try again shortly or check Settings > Secrets.',
    };
  }
  return { status: 500, message: rawMessage || 'Unexpected server error during AI analysis.' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/energy/predict', async (req: Request, res: Response) => {
    try {
      const { readings, appliances, settings, regressionBaseline } = req.body ?? {};
      if (!Array.isArray(readings) || readings.length < 2) {
        res.status(400).json({ error: 'At least 2 monthly consumption readings are required for AI forecasting.' });
        return;
      }

      const ai = getGeminiClient();

      const prompt = [
        'Analyze this household electricity consumption history, tariff structure, and appliance profile.',
        'Provide a realistic next-month electricity prediction and practical savings plan.',
        '',
        `Regression Baseline: ${JSON.stringify(regressionBaseline)}`,
        `Tariff Settings: ${JSON.stringify(settings)}`,
        `Monthly Readings (chronological): ${JSON.stringify(readings.slice(-18))}`,
        `Appliances: ${JSON.stringify(Array.isArray(appliances) ? appliances.slice(0, 20) : [])}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        system_instruction:
          'You are an analytical residential energy engineer. Given monthly Units (kWh) history, seasonal tags (including Indian Summer/Monsoon/Winter patterns), appliance loads, and a statistical linear regression baseline, produce an accurate next-month forecast and clear, actionable energy-saving recommendations. Use the exact currency symbol from Tariff Settings (such as ₹ for Indian Rupees), mention slab transitions where relevant, and keep the explanation concise and easy to explain in a presentation.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              predictedKwh: {
                type: 'number',
                description: 'AI-adjusted predicted electricity consumption in kWh for the next month.',
              },
              confidenceLowKwh: {
                type: 'number',
                description: 'Lower bound of expected next-month consumption in kWh.',
              },
              confidenceHighKwh: {
                type: 'number',
                description: 'Upper bound of expected next-month consumption in kWh.',
              },
              trendDirection: {
                type: 'string',
                enum: ['increasing', 'decreasing', 'stable'],
                description: 'Overall consumption trajectory.',
              },
              primaryDriver: {
                type: 'string',
                description: 'Short 1-sentence explanation of the main factor driving the next-month forecast.',
              },
              summary: {
                type: 'string',
                description: 'Clear 2-3 sentence narrative explaining the prediction logic and seasonal/usage pattern.',
              },
              recommendations: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 4 concrete, quantified actions to reduce the next electricity bill.',
              },
            },
            required: [
              'predictedKwh',
              'confidenceLowKwh',
              'confidenceHighKwh',
              'trendDirection',
              'primaryDriver',
              'summary',
              'recommendations',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Gemini returned an empty prediction payload.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({ prediction: parsed });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/energy/coach', async (req: Request, res: Response) => {
    try {
      const { question, readings, appliances, settings } = req.body ?? {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question for the AI Energy Advisor.' });
        return;
      }

      const ai = getGeminiClient();

      const prompt = [
        `User Question: ${question.trim().slice(0, 600)}`,
        '',
        `Tariff Settings: ${JSON.stringify(settings ?? {})}`,
        `Recent Monthly Readings: ${JSON.stringify(Array.isArray(readings) ? readings.slice(-12) : [])}`,
        `Tracked Appliances: ${JSON.stringify(Array.isArray(appliances) ? appliances.slice(0, 20) : [])}`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        system_instruction:
          'You are VoltSense Energy Advisor, a practical electrical consumption analyst. Answer the user question concisely using their real monthly Units (kWh) readings, progressive tariff slabs, and appliances. Always format costs in their configured currency (e.g. ₹ for Indian Rupees) and give practical advice suitable for Indian households (such as AC at 24°C, geyser timers, BLDC fans, and avoiding high tariff slabs). Keep answers under 180 words.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Gemini returned an empty advisor response.' });
        return;
      }

      res.json({ answer });
    } catch (err) {
      const { status, message } = extractErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.get('/{*splat}', async (req: Request, res: Response, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoltSense server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
