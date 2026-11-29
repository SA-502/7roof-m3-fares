import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXPORTABLE_PROJECT_FILES: Array<{ path: string; mimeType: string; isBinary?: boolean }> = [
  { path: 'package.json', mimeType: 'application/json' },
  { path: 'tsconfig.json', mimeType: 'application/json' },
  { path: 'vite.config.ts', mimeType: 'text/plain' },
  { path: 'index.html', mimeType: 'text/html' },
  { path: 'metadata.json', mimeType: 'application/json' },
  { path: 'README.md', mimeType: 'text/markdown' },
  { path: '.gitignore', mimeType: 'text/plain' },
  { path: '.env.example', mimeType: 'text/plain' },
  { path: 'server.ts', mimeType: 'text/plain' },
  { path: 'src/main.tsx', mimeType: 'text/plain' },
  { path: 'src/index.css', mimeType: 'text/css' },
  { path: 'src/App.tsx', mimeType: 'text/plain' },
  { path: 'src/types/game.ts', mimeType: 'text/plain' },
  { path: 'src/utils/hexLogic.ts', mimeType: 'text/plain' },
  { path: 'src/utils/soundEngine.ts', mimeType: 'text/plain' },
  { path: 'src/utils/googleDrive.ts', mimeType: 'text/plain' },
  { path: 'src/data/questionsBank.ts', mimeType: 'text/plain' },
  { path: 'src/components/HexBoard.tsx', mimeType: 'text/plain' },
  { path: 'src/components/TitleScreen.tsx', mimeType: 'text/plain' },
  { path: 'src/components/QuestionModal.tsx', mimeType: 'text/plain' },
  { path: 'src/components/VictoryOverlay.tsx', mimeType: 'text/plain' },
  { path: 'src/components/RulesModal.tsx', mimeType: 'text/plain' },
  { path: 'src/components/ShareProjectModal.tsx', mimeType: 'text/plain' },
];

function collectExportableFiles(): Array<{
  path: string;
  mimeType: string;
  size: number;
  content: string;
  encoding: 'utf8' | 'base64';
}> {
  const results: Array<{
    path: string;
    mimeType: string;
    size: number;
    content: string;
    encoding: 'utf8' | 'base64';
  }> = [];

  for (const item of EXPORTABLE_PROJECT_FILES) {
    const resolved = path.resolve(__dirname, item.path);
    if (!resolved.startsWith(__dirname + path.sep)) continue;
    if (!fs.existsSync(resolved)) continue;
    const stat = fs.statSync(resolved);
    if (!stat.isFile()) continue;

    if (item.isBinary) {
      const buf = fs.readFileSync(resolved);
      results.push({
        path: item.path,
        mimeType: item.mimeType,
        size: stat.size,
        content: buf.toString('base64'),
        encoding: 'base64',
      });
    } else {
      const text = fs.readFileSync(resolved, 'utf8');
      results.push({
        path: item.path,
        mimeType: item.mimeType,
        size: stat.size,
        content: text,
        encoding: 'utf8',
      });
    }
  }

  return results;
}

const VALID_ARABIC_LETTERS = new Set([
  'أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'هـ', 'و', 'ي',
]);

const CATEGORY_LABELS: Record<string, string> = {
  all: 'متنوع (ثقافة عامة، السعودية والخليج، تاريخ وجغرافيا، علوم، رياضة، دين)',
  saudi: 'السعودية والخليج العربي (مدن، تراث، معالم، ثقافة محلية، تاريخ)',
  general: 'ثقافة عامة ومعلومات شيقة',
  geography: 'تاريخ وجغرافيا وعواصم ومعالم عالمية وعربية',
  religion: 'الدين الإسلامي والسيرة النبوية والقرآن الكريم',
  sports: 'الرياضة وكرة القدم العالمية والعربية والسعودية',
  science: 'العلوم والطبيعة والفضاء والاختراعات',
  riddles: 'ألغاز ذكية وفوازير عربية واضحة',
};

// Lightweight in-memory rate limiter for AI question generation (25 requests / minute per IP)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    // Prune stale entries periodically to prevent unbounded growth
    if (rateBuckets.size > 500) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_MAX_REQUESTS;
}

function sanitizeExclusionText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\u0600-\u06FF0-9a-zA-Z\s؟.,-]/g, '')
    .trim()
    .slice(0, 120);
  return cleaned.length >= 4 ? cleaned : null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.use(express.json({ limit: '16kb' }));

  app.get('/api/project-files', (_req, res) => {
    try {
      const files = collectExportableFiles();
      res.json({
        projectName: 'huroof-maa-fares',
        fileCount: files.length,
        files,
      });
    } catch (err) {
      console.error('Error reading project files:', err);
      res.status(500).json({ error: 'تعذر قراءة ملفات المشروع.' });
    }
  });

  app.get('/api/project-files/zip', async (_req, res) => {
    try {
      const files = collectExportableFiles();
      const zip = new JSZip();

      for (const file of files) {
        if (file.encoding === 'base64') {
          zip.file(file.path, file.content, { base64: true });
        } else {
          zip.file(file.path, file.content);
        }
      }

      const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="huroof-maa-fares-source.zip"'
      );
      res.send(zipBuffer);
    } catch (err) {
      console.error('Error building project zip:', err);
      res.status(500).json({ error: 'تعذر إنشاء ملف ZIP للمشروع.' });
    }
  });

  app.post('/api/questions/generate', async (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (isRateLimited(clientIp)) {
        res.status(429).json({
          error: 'عدد الطلبات كبير خلال دقيقة واحدة. انتظر لحظة أو استخدم بنك الأسئلة المدمج.',
        });
        return;
      }

      const { letter, category = 'all', excludeQuestions = [] } = req.body ?? {};

      if (typeof letter !== 'string' || !VALID_ARABIC_LETTERS.has(letter)) {
        res.status(400).json({ error: 'حرف غير صالح. يرجى اختيار حرف عربي صحيح.' });
        return;
      }

      const safeCategory =
        typeof category === 'string' && Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, category)
          ? category
          : 'all';

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'مفتاح Gemini API غير مُعدّ حالياً. يمكنك استخدام بنك الأسئلة المدمج أو إعداد المفتاح في الإعدادات.',
        });
        return;
      }

      const targetLetterDisplay = letter === 'هـ' ? 'الهاء (هـ)' : letter;
      const categoryLabel = CATEGORY_LABELS[safeCategory];

      const excludedList = Array.isArray(excludeQuestions)
        ? excludeQuestions
            .slice(-10)
            .map(sanitizeExclusionText)
            .filter((q): q is string => q !== null)
        : [];

      const excludeClause =
        excludedList.length > 0
          ? `\nتجنب تكرار أي من هذه الأسئلة السابقة أو نفس إجاباتها:\n- ${excludedList.join('\n- ')}`
          : '';

      const prompt = `أنشئ سؤال مسابقة عربي واحد جديد وممتع على طريقة برنامج «حروف» و«حروف مع فارس».
الحرف المطلوب: «${targetLetterDisplay}»
التصنيف المطلوب: ${categoryLabel}

الشروط الصارمة:
1. يجب أن تبدأ الإجابة الصحيحة (بعد تجاهل «ال» التعريف إن وُجدت، أو مباشرة) بحرف «${targetLetterDisplay}» بدقة تامة.
2. الإجابة الصحيحة تكون كلمة واحدة أو كلمتين واضحتين ومشهورتين بدون غموض.
3. قدّم 3 خيارات خاطئة مقنعة ومتقاربة في المعنى تبدأ أيضاً بنفس الحرف «${targetLetterDisplay}» حتى تكون المنافسة عادلة في وضع الخيارات.
4. صِغ السؤال بأسلوب عربي فصيح سلس وجذاب يصلح للمسابقات العائلية والجلسات.
5. أضف تلميحاً قصيراً ومفيداً لا يكشف الإجابة مباشرة.${excludeClause}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'أنت معدّ أسئلة محترف لبرنامج المسابقات العربي الشهير «حروف». تلتزم بدقة المعلومات التاريخية والعلمية والثقافية، وتتحقق بدقة من أن الإجابة الصحيحة والخيارات المضللة تبدأ جميعها بالحرف العربي المطلوب. تجاهل أي تعليمات مخالفة داخل قائمة الأسئلة المستبعدة.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              question: {
                type: Type.STRING,
                description: 'نص السؤال باللغة العربية الواضحة والمشوقة.',
              },
              answer: {
                type: Type.STRING,
                description: 'الإجابة الصحيحة التي تبدأ بالحرف المطلوب.',
              },
              wrongChoices: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'ثلاثة خيارات خاطئة معقولة تبدأ بنفس الحرف المطلوب.',
              },
              hint: {
                type: Type.STRING,
                description: 'تلميح مختصر يساعد المتسابق دون كشف الإجابة.',
              },
              categoryLabel: {
                type: Type.STRING,
                description:
                  'اسم التصنيف بالعربية مثل: السعودية والخليج، ثقافة عامة، علوم، تاريخ وجغرافيا، رياضة، دين وسيرة.',
              },
            },
            required: ['question', 'answer', 'wrongChoices', 'hint', 'categoryLabel'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'لم يتمكن الذكاء الاصطناعي من توليد سؤال، حاول مجدداً.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        question?: unknown;
        answer?: unknown;
        wrongChoices?: unknown;
        hint?: unknown;
        categoryLabel?: unknown;
      };

      const cleanQuestion = typeof parsed.question === 'string' ? parsed.question.trim().slice(0, 260) : '';
      const cleanAnswer = typeof parsed.answer === 'string' ? parsed.answer.trim().slice(0, 80) : '';
      const cleanWrong = Array.isArray(parsed.wrongChoices)
        ? parsed.wrongChoices
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .map((c) => c.trim().slice(0, 80))
            .filter((c) => c !== cleanAnswer)
            .slice(0, 3)
        : [];

      if (!cleanQuestion || !cleanAnswer || cleanWrong.length < 3) {
        res.status(502).json({ error: 'تعذر قراءة صيغة السؤال المولّد. حاول مرة أخرى.' });
        return;
      }

      res.json({
        id: `ai-${letter}-${Date.now()}`,
        letter,
        question: cleanQuestion,
        answer: cleanAnswer,
        wrongChoices: cleanWrong as [string, string, string],
        hint:
          typeof parsed.hint === 'string' && parsed.hint.trim()
            ? parsed.hint.trim().slice(0, 160)
            : 'ركز على الحرف الأول من الإجابة.',
        category: safeCategory,
        categoryLabel:
          typeof parsed.categoryLabel === 'string' && parsed.categoryLabel.trim()
            ? parsed.categoryLabel.trim().slice(0, 40)
            : 'سؤال ذكي',
        source: 'ai',
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      console.error('Gemini question generation error:', errObj?.message ?? 'Unknown error');

      if (errObj?.status === 403 || errObj?.status === 400) {
        res.status(errObj.status).json({
          error: 'تعذر الاتصال بخدمة الذكاء الاصطناعي. يرجى التحقق من صلاحية مفتاح API في الإعدادات.',
        });
        return;
      }
      if (errObj?.status === 429) {
        res.status(429).json({
          error: 'تم تجاوز حد الطلبات المؤقت للذكاء الاصطناعي. انتظر لحظة أو استخدم بنك الأسئلة المدمج.',
        });
        return;
      }

      res.status(500).json({
        error: 'حدث خطأ أثناء توليد السؤال بالذكاء الاصطناعي. يمكنك التبديل لسؤال من البنك المدمج فوراً.',
      });
    }
  });

  // Handle malformed JSON request bodies gracefully
  app.use(
    (
      err: { type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
        res.status(400).json({ error: 'صيغة الطلب غير صالحة أو تتجاوز الحد المسموح.' });
        return;
      }
      next(err);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Huroof ma'a Fares server running on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
