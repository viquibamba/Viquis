import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

const MODEL_ID = 'gemini-helium';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('La clave GEMINI_API_KEY no está configurada en el servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getPersonaInstruction(persona: string): string {
  switch (persona) {
    case 'tutor':
      return 'Actúa como un tutor claro y paciente: explica paso a paso con analogías sencillas y ejemplos prácticos.';
    case 'programador':
      return 'Actúa como un ingeniero de software senior: ofrece código limpio, bien estructurado, explicaciones técnicas directas y buenas prácticas.';
    case 'creativo':
      return 'Actúa como un director creativo e escritor experto: aporta ideas originales, narrativas vívidas y enfoques inesperados.';
    default:
      return 'Actúa como un asistente cercano, inteligente, claro y directo.';
  }
}

function mapThinkingLevel(mode: string): 'low' | 'medium' | 'high' {
  if (mode === 'rapido') return 'low';
  if (mode === 'profundo') return 'high';
  return 'medium';
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingAttachment {
  name: string;
  mimeType: string;
  base64Data: string;
}

function buildSystemInstruction(opts: {
  greetingName?: string;
  persona?: string;
  memories?: string[];
  safetyEnabled?: boolean;
}): string {
  const name = typeof opts.greetingName === 'string' && opts.greetingName.trim()
    ? opts.greetingName.trim().slice(0, 40)
    : 'usuario';

  const parts: string[] = [
    `Eres Viquis, un asistente de inteligencia artificial en español diseñado para ayudar de forma clara, amable y precisa.`,
    `Dirígete al usuario como "${name}" cuando sea natural hacerlo.`,
    getPersonaInstruction(opts.persona || 'asistente'),
    'Responde siempre en español salvo que el usuario pida otro idioma. Usa formato Markdown limpio cuando ayude a la lectura.',
  ];

  if (opts.safetyEnabled !== false) {
    parts.push(
      'Lineamientos de seguridad activos: mantén respuestas respetuosas, seguras, veraces y evita generar contenido dañino, peligroso o ilegal.',
    );
  }

  if (Array.isArray(opts.memories) && opts.memories.length > 0) {
    const cleanMemories = opts.memories
      .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
      .slice(0, 25)
      .map((m) => `- ${m.trim().slice(0, 500)}`);
    if (cleanMemories.length > 0) {
      parts.push(`Memoria persistente del usuario (úsalas de forma natural sin mencionar explícitamente esta lista):\n${cleanMemories.join('\n')}`);
    }
  }

  return parts.join('\n\n');
}

function extractSourcesFromSteps(steps: unknown): Array<{ url: string; title?: string }> {
  const found = new Map<string, { url: string; title?: string }>();
  if (!Array.isArray(steps)) return [];

  for (const step of steps) {
    if (step && typeof step === 'object' && 'type' in step && step.type === 'model_output') {
      const content = 'content' in step && Array.isArray(step.content) ? step.content : [];
      for (const block of content) {
        if (block && typeof block === 'object' && block.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann && ann.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
              if (!found.has(ann.url)) {
                found.set(ann.url, {
                  url: ann.url,
                  title: typeof ann.title === 'string' ? ann.title : undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(found.values()).slice(0, 8);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, name: 'Viquis API' });
});

app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    const {
      messages,
      prompt,
      mode = 'equilibrado',
      persona = 'asistente',
      greetingName = 'Viquis',
      memories = [],
      safetyEnabled = true,
      webSearchEnabled = false,
      urlContextEnabled = false,
      attachments = [],
    } = req.body ?? {};

    const cleanPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 12000) : '';
    const cleanAttachments: IncomingAttachment[] = Array.isArray(attachments)
      ? attachments
          .slice(0, 6)
          .filter(
            (a): a is IncomingAttachment =>
              a &&
              typeof a.mimeType === 'string' &&
              typeof a.base64Data === 'string' &&
              a.base64Data.length > 0,
          )
      : [];

    if (!cleanPrompt && cleanAttachments.length === 0) {
      res.status(400).json({ error: 'Escribe una pregunta o adjunta un archivo para continuar.' });
      return;
    }

    const history: IncomingMessage[] = Array.isArray(messages)
      ? messages
          .slice(-16)
          .filter(
            (m): m is IncomingMessage =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.text === 'string' &&
              m.text.trim().length > 0,
          )
          .map((m) => ({ role: m.role, text: m.text.slice(0, 8000) }))
      : [];

    const userContentBlocks: Array<Record<string, unknown>> = [];
    for (const att of cleanAttachments) {
      if (att.mimeType.startsWith('image/')) {
        userContentBlocks.push({
          type: 'image',
          mime_type: att.mimeType,
          data: att.base64Data,
        });
      } else if (att.mimeType === 'application/pdf') {
        userContentBlocks.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: att.base64Data,
        });
      } else if (att.mimeType.startsWith('text/')) {
        try {
          const decoded = Buffer.from(att.base64Data, 'base64').toString('utf-8').slice(0, 16000);
          userContentBlocks.push({
            type: 'text',
            text: `Archivo adjunto (${att.name.slice(0, 80)}):\n${decoded}`,
          });
        } catch {
          // ignore malformed text attachment
        }
      }
    }

    if (cleanPrompt) {
      userContentBlocks.push({ type: 'text', text: cleanPrompt });
    } else {
      userContentBlocks.push({ type: 'text', text: 'Analiza el archivo adjunto y explícame lo más importante.' });
    }

    const inputSteps: Array<Record<string, unknown>> = [];
    for (const msg of history) {
      inputSteps.push({
        type: msg.role === 'user' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: msg.text }],
      });
    }
    inputSteps.push({
      type: 'user_input',
      content: userContentBlocks,
    });

    const tools: Array<Record<string, unknown>> = [];
    if (webSearchEnabled) tools.push({ type: 'google_search' });
    if (urlContextEnabled) tools.push({ type: 'url_context' });

    const systemInstruction = buildSystemInstruction({
      greetingName,
      persona,
      memories,
      safetyEnabled,
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const runStream = async (withTools: boolean) => {
      const stream = await ai.interactions.create({
        model: MODEL_ID,
        input: inputSteps as never,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: mapThinkingLevel(mode),
        },
        ...(withTools && tools.length > 0 ? { tools: tools as never } : {}),
        stream: true,
        store: false,
      });

      let emittedAny = false;
      let sources: Array<{ url: string; title?: string }> = [];

      for await (const event of stream) {
        if (event.event_type === 'step.delta') {
          if (event.delta?.type === 'text' && event.delta.text) {
            emittedAny = true;
            res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
          }
        } else if (event.event_type === 'interaction.completed') {
          const completedSteps = (event as { interaction?: { steps?: unknown } }).interaction?.steps;
          sources = extractSourcesFromSteps(completedSteps);
          if (!emittedAny && Array.isArray(completedSteps)) {
            const fallbackText = (event as { interaction?: { output_text?: string } }).interaction?.output_text;
            if (fallbackText) {
              emittedAny = true;
              res.write(`data: ${JSON.stringify({ type: 'delta', text: fallbackText })}\n\n`);
            }
          }
        }
      }
      return sources;
    };

    let sources: Array<{ url: string; title?: string }> = [];
    try {
      sources = await runStream(tools.length > 0);
    } catch (toolErr) {
      const msg = toolErr instanceof Error ? toolErr.message : String(toolErr);
      const isQuotaOrToolError =
        tools.length > 0 &&
        (msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('INVALID_ARGUMENT') ||
          msg.includes('too_many_requests'));
      if (isQuotaOrToolError) {
        console.warn('Viquis: optional grounding tool unavailable (retrying direct Gemini call).');
        sources = await runStream(false);
      } else {
        throw toolErr;
      }
    }

    if (sources.length > 0) {
      res.write(`data: ${JSON.stringify({ type: 'sources', sources })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : 'Error al conectar con Viquis.';
    console.error('Viquis /api/chat error:', rawMsg);
    let friendly = 'No se pudo completar la respuesta de Viquis en este momento.';
    if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('GEMINI_API_KEY')) {
      friendly = 'Verifica tu clave de API en Settings > Secrets para activar las respuestas de Viquis.';
    } else if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
      friendly = 'Se alcanzó el límite temporal de consultas. Intenta de nuevo en unos momentos.';
    }
    if (!res.headersSent) {
      res.status(500).json({ error: friendly });
    } else {
      res.write(`data: ${JSON.stringify({ type: 'error', message: friendly })}\n\n`);
      res.end();
    }
  }
});

app.post('/api/storyboard', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    const {
      title = 'Video de mi galería',
      style = 'Cinematográfico',
      duration = '30 segundos',
      notes = '',
      images = [],
    } = req.body ?? {};

    const cleanImages: IncomingAttachment[] = Array.isArray(images)
      ? images
          .slice(0, 6)
          .filter(
            (img): img is IncomingAttachment =>
              img && typeof img.mimeType === 'string' && img.mimeType.startsWith('image/') && typeof img.base64Data === 'string',
          )
      : [];

    const contentBlocks: Array<Record<string, unknown>> = [];
    cleanImages.forEach((img, index) => {
      contentBlocks.push({
        type: 'text',
        text: `Imagen ${index + 1} (${img.name?.slice(0, 60) || `foto_${index + 1}`}):`,
      });
      contentBlocks.push({
        type: 'image',
        mime_type: img.mimeType,
        data: img.base64Data,
      });
    });

    contentBlocks.push({
      type: 'text',
      text: `Crea un guión visual (storyboard) completo en español para convertir estas imágenes en un video corto.
Título sugerido: ${String(title).slice(0, 100)}
Estilo visual: ${String(style).slice(0, 60)}
Duración objetivo: ${String(duration).slice(0, 40)}
Notas del usuario: ${String(notes).slice(0, 500)}
Número de imágenes recibidas: ${cleanImages.length || 3} (si es 0, diseña 4 escenas inspiradas en el título y estilo).`,
    });

    const interaction = await ai.interactions.create({
      model: MODEL_ID,
      input: contentBlocks as never,
      system_instruction:
        'Eres un director de video experto en Reels, TikTok y cortometrajes. Devuelve únicamente JSON válido siguiendo el esquema pedido, en español natural.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            totalDuration: { type: 'string' },
            summary: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sceneNumber: { type: 'integer' },
                  title: { type: 'string' },
                  durationSec: { type: 'integer' },
                  cameraMovement: { type: 'string' },
                  transition: { type: 'string' },
                  narration: { type: 'string' },
                  visualDirection: { type: 'string' },
                  musicMood: { type: 'string' },
                  imageIndex: { type: 'integer' },
                },
                required: [
                  'sceneNumber',
                  'title',
                  'durationSec',
                  'cameraMovement',
                  'transition',
                  'narration',
                  'visualDirection',
                  'musicMood',
                ],
              },
            },
          },
          required: ['title', 'totalDuration', 'summary', 'scenes'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (error) {
    console.error('Viquis /api/storyboard error:', error);
    res.status(500).json({
      error: 'No se pudo generar el guión desde la galería. Revisa tu conexión e intenta nuevamente.',
    });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) return next();
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in AI Studio preview */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return undefined;',
          )
          .replace('wsTransport.send(data);', '/* HMR send disabled */');
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Viquis server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Viquis server:', err);
  process.exit(1);
});
