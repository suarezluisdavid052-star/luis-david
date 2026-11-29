import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import crypto from 'node:crypto';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ReceiptExtractionPayload {
  imageBase64?: string;
  mimeType?: string;
}

interface ExtractedReceipt {
  senderName: string;
  confirmationCode: string;
  amountUsd: number;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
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

interface FirebaseServerConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function readConfiguredFirebaseConfig(): FirebaseServerConfig {
  let projectId = '';
  let firestoreDatabaseId = '(default)';
  let apiKey = '';
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: unknown;
        firestoreDatabaseId?: unknown;
        apiKey?: unknown;
      };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        projectId = parsed.projectId.trim();
      }
      if (
        typeof parsed.firestoreDatabaseId === 'string' &&
        parsed.firestoreDatabaseId.trim()
      ) {
        firestoreDatabaseId = parsed.firestoreDatabaseId.trim();
      }
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        apiKey = parsed.apiKey.trim();
      }
    }
  } catch {
    // Ignore read error
  }
  return {
    projectId: projectId || (process.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    firestoreDatabaseId:
      firestoreDatabaseId ||
      (process.env.VITE_FIREBASE_DATABASE_ID || '(default)').trim(),
    apiKey: apiKey || (process.env.VITE_FIREBASE_API_KEY || '').trim(),
  };
}

async function startServer() {
  const app = express();
  const firebaseConfig = readConfiguredFirebaseConfig();
  const firebaseProjectId = firebaseConfig.projectId;

  // Scoped proxy for Firebase Firestore REST & WebChannel fallback
  app.use((req: Request, res: Response, next) => {
    const isWebChannelPath = req.path.startsWith('/google.firestore.v1.Firestore/');
    const isScopedRestPath =
      Boolean(firebaseProjectId) &&
      req.path.startsWith(`/v1/projects/${firebaseProjectId}/`);

    if (!isWebChannelPath && !isScopedRestPath) {
      next();
      return;
    }

    if (isWebChannelPath && firebaseProjectId) {
      const dbQuery = typeof req.query.database === 'string' ? req.query.database : '';
      if (dbQuery && !dbQuery.startsWith(`projects/${firebaseProjectId}/`)) {
        res.status(403).json({ error: 'Proyecto de Firestore no permitido.' });
        return;
      }
    }

    const allowedHeaderNames = new Set([
      'accept',
      'authorization',
      'content-type',
      'google-cloud-resource-prefix',
      'x-firebase-appcheck',
      'x-firebase-gmpid',
      'x-goog-api-client',
      'x-goog-api-key',
      'x-goog-request-params',
    ]);

    const cleanHeaders: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (!value) continue;
      const lower = key.toLowerCase();
      if (allowedHeaderNames.has(lower)) {
        cleanHeaders[lower] = Array.isArray(value) ? value.join(', ') : value;
      }
    }

    if (isScopedRestPath) {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        const bodyBuf = Buffer.concat(chunks);
        const targetUrl = `https://firestore.googleapis.com${req.originalUrl}`;
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && bodyBuf.length > 0;
        fetch(targetUrl, {
          method: req.method,
          headers: cleanHeaders,
          ...(hasBody ? { body: bodyBuf } : {}),
        })
          .then(async (upstreamRes) => {
            const respBuf = Buffer.from(await upstreamRes.arrayBuffer());
            const contentType =
              upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8';
            res.status(upstreamRes.status);
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'no-store');
            res.send(respBuf);
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            console.error('Firestore REST proxy error:', msg);
            if (!res.headersSent) {
              res.status(502).json({ error: 'Firestore upstream unavailable' });
            }
          });
      });
      return;
    }

    cleanHeaders.host = 'firestore.googleapis.com';
    const upstreamReq = https.request(
      {
        hostname: 'firestore.googleapis.com',
        port: 443,
        path: req.originalUrl,
        method: req.method,
        headers: cleanHeaders,
      },
      (upstreamRes) => {
        const respHeaders: Record<string, string | string[]> = {};
        for (const [key, value] of Object.entries(upstreamRes.headers)) {
          if (value === undefined) continue;
          const lower = key.toLowerCase();
          if (lower === 'connection' || lower === 'keep-alive' || lower === 'transfer-encoding') {
            continue;
          }
          respHeaders[key] = value;
        }
        respHeaders['x-accel-buffering'] = 'no';
        respHeaders['cache-control'] = 'no-cache, no-transform';

        res.writeHead(upstreamRes.statusCode || 502, respHeaders);
        upstreamRes.pipe(res);
      },
    );

    upstreamReq.on('error', (err) => {
      console.error('Firestore proxy error:', err.message);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Firestore upstream unavailable' });
      } else {
        res.end();
      }
    });

    res.on('close', () => {
      if (!upstreamReq.destroyed) {
        upstreamReq.destroy();
      }
    });

    req.pipe(upstreamReq);
  });

  app.use(express.json({ limit: '15mb' }));

  app.post('/api/extract-receipt', async (req: Request, res: Response) => {
    try {
      const body = req.body as ReceiptExtractionPayload;
      const rawBase64 = body?.imageBase64?.trim();
      const mimeType = body?.mimeType?.trim() || 'image/jpeg';

      if (!rawBase64) {
        res.status(400).json({
          error: 'No se recibió ninguna imagen del comprobante.',
        });
        return;
      }

      const cleanBase64 = rawBase64.includes(',')
        ? rawBase64.split(',')[1]
        : rawBase64;

      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: [
                'Eres un sistema preciso de lectura de comprobantes bancarios y transferencias en dólares (USD) como Zelle, Cash App, PayPal, transferencias bancarias o billeteras digitales.',
                'Analiza la imagen proporcionada y extrae exactamente los siguientes 3 campos:',
                '1. senderName: Nombre completo de la persona que realizó o envió la transferencia (remitente). Si aparece "From", "De", "Sent by", "Remitente" o el nombre del pagador, extráelo limpio.',
                '2. confirmationCode: Código de confirmación, número de referencia, Transaction ID o código de verificación.',
                '3. amountUsd: Monto numérico de la transferencia expresado en USD (ej. 150.50). Devuelve únicamente el número sin símbolos de moneda.',
                'Si un campo no es legible en la imagen, usa "" para texto o 0 para el monto.',
              ].join('\n'),
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              senderName: {
                type: Type.STRING,
                description: 'Nombre de la persona que realizó la transferencia.',
              },
              confirmationCode: {
                type: Type.STRING,
                description: 'Código de confirmación o referencia de la transacción.',
              },
              amountUsd: {
                type: Type.NUMBER,
                description: 'Monto de la transferencia en USD como número.',
              },
            },
            required: ['senderName', 'confirmationCode', 'amountUsd'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'La IA no devolvió datos legibles del comprobante.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<ExtractedReceipt>;
      const result: ExtractedReceipt = {
        senderName: typeof parsed.senderName === 'string' ? parsed.senderName.trim() : '',
        confirmationCode:
          typeof parsed.confirmationCode === 'string' ? parsed.confirmationCode.trim() : '',
        amountUsd:
          typeof parsed.amountUsd === 'number' && Number.isFinite(parsed.amountUsd)
            ? Math.max(0, Number(parsed.amountUsd.toFixed(2)))
            : 0,
      };

      res.json(result);
    } catch (error: unknown) {
      const errMessage = error instanceof Error ? error.message : String(error);
      if (errMessage === 'GEMINI_API_KEY_MISSING') {
        res.status(500).json({
          error:
            'La variable GEMINI_API_KEY no está configurada en el servidor. Verifica la configuración de secretos.',
        });
        return;
      }
      console.error('Error al analizar comprobante con Gemini Vision:', error);
      res.status(500).json({
        error:
          'No se pudo procesar el comprobante con Gemini Vision. Verifica que la imagen sea clara e inténtalo de nuevo.',
      });
    }
  });

  interface ServerInviteRecord {
    token: string;
    createdAt: string;
    createdBy: string;
    used: boolean;
    usedAt?: string;
    usedByUsername?: string;
  }

  const inviteStore = new Map<string, ServerInviteRecord>();
  const TOKEN_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

  app.post('/api/invites', (req: Request, res: Response) => {
    const body = req.body as { token?: string; createdBy?: string };
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const createdBy =
      typeof body?.createdBy === 'string' ? body.createdBy.trim().slice(0, 80) : 'Manager';

    if (!TOKEN_REGEX.test(token)) {
      res.status(400).json({ error: 'Formato de token inválido.' });
      return;
    }

    if (!inviteStore.has(token)) {
      inviteStore.set(token, {
        token,
        createdAt: new Date().toISOString(),
        createdBy: createdBy || 'Manager',
        used: false,
      });
    }

    res.status(201).json(inviteStore.get(token));
  });

  app.get('/api/invites/:token', (req: Request, res: Response) => {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
    if (!TOKEN_REGEX.test(token)) {
      res.status(400).json({ exists: false, used: false });
      return;
    }
    const record = inviteStore.get(token);
    if (!record) {
      res.status(404).json({ exists: false, used: false });
      return;
    }
    res.json({
      exists: true,
      used: record.used,
      usedAt: record.usedAt,
      createdAt: record.createdAt,
    });
  });

  app.post('/api/invites/:token/consume', (req: Request, res: Response) => {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
    const body = req.body as { username?: string };
    const username =
      typeof body?.username === 'string' ? body.username.trim().slice(0, 60) : '';

    if (!TOKEN_REGEX.test(token)) {
      res.status(400).json({ error: 'Token inválido.' });
      return;
    }

    const record = inviteStore.get(token);
    if (record && record.used) {
      res.status(409).json({ error: 'Este enlace de invitación ya fue utilizado.' });
      return;
    }

    const updated: ServerInviteRecord = {
      token,
      createdAt: record?.createdAt ?? new Date().toISOString(),
      createdBy: record?.createdBy ?? 'Manager',
      used: true,
      usedAt: new Date().toISOString(),
      usedByUsername: username || undefined,
    };
    inviteStore.set(token, updated);
    res.json(updated);
  });

  // Exclusive Landlord / Owner Authentication (separate from Manager & User auth)
  const DEFAULT_LANDLORD_EMAIL = 'suarezluisdavid052@gmail.com';
  const LANDLORD_SCRYPT_SALT = 'f8a3c19d4e207b61a5c90e84d31f27b6';
  const LANDLORD_SCRYPT_HASH =
    'b45f6196e287d0ff750b4011f308317372f55aa7980ac428eee2b37834ed02110bb0e631219097f4c7037602492ed15a9db4e877ba83174be21a7124fc227b74';
  const LANDLORD_AUDIT_PROOF_HASH = (
    process.env.LANDLORD_PROOF_HASH ||
    'ec6d2ab0b1fbef0c3c1435f58bf968259a0ee07616c427d094831cbd7f28bebf'
  )
    .trim()
    .toLowerCase();

  interface LandlordSessionRecord {
    email: string;
    expiresAtMs: number;
  }
  const landlordSessions = new Map<string, LandlordSessionRecord>();

  function timingSafeEqualUtf8(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }

  function hashLandlordPassword(password: string, salt: string): string {
    return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
  }

  type CloudLandlordLookup =
    | {
        status: 'found';
        email: string;
        passwordSalt: string;
        passwordHash: string;
      }
    | { status: 'not_found' }
    | { status: 'error' };

  async function fetchLandlordAuthFromFirestore(): Promise<CloudLandlordLookup> {
    if (!firebaseConfig.projectId || !firebaseConfig.apiKey) {
      return { status: 'not_found' };
    }
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId,
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId || '(default)',
    )}/documents/landlord_auth/primary?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

    try {
      const response = await fetch(docUrl, { method: 'GET' });
      if (response.status === 404) {
        return { status: 'not_found' };
      }
      if (!response.ok) {
        return { status: 'error' };
      }
      const docJson = (await response.json()) as {
        fields?: {
          email?: { stringValue?: string };
          passwordSalt?: { stringValue?: string };
          passwordHash?: { stringValue?: string };
        };
      };
      const email = docJson.fields?.email?.stringValue?.trim().toLowerCase() || '';
      const passwordSalt = docJson.fields?.passwordSalt?.stringValue?.trim() || '';
      const passwordHash = docJson.fields?.passwordHash?.stringValue?.trim().toLowerCase() || '';
      if (!email || !passwordSalt || !/^[a-f0-9]{64}$/.test(passwordHash)) {
        return { status: 'error' };
      }
      return {
        status: 'found',
        email,
        passwordSalt,
        passwordHash,
      };
    } catch {
      return { status: 'error' };
    }
  }

  function verifyDefaultLandlordCredentials(emailInput: string, passwordInput: string): boolean {
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !timingSafeEqualUtf8(cleanEmail, DEFAULT_LANDLORD_EMAIL)) {
      return false;
    }

    const derived = crypto.scryptSync(passwordInput, LANDLORD_SCRYPT_SALT, 64);
    const expected = Buffer.from(LANDLORD_SCRYPT_HASH, 'hex');
    if (derived.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, expected);
  }

  app.post('/api/landlord/login', async (req: Request, res: Response) => {
    const body = req.body as { email?: unknown; password?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({
        error: 'Ingresa el correo electrónico y la contraseña de arrendador.',
      });
      return;
    }

    const cloudLookup = await fetchLandlordAuthFromFirestore();
    if (cloudLookup.status === 'error') {
      res.status(503).json({
        error: 'No se pudo verificar las credenciales de arrendador en Firestore. Intenta nuevamente.',
      });
      return;
    }

    let isValid = false;
    if (cloudLookup.status === 'found') {
      const emailOk = timingSafeEqualUtf8(email, cloudLookup.email);
      const computedHash = hashLandlordPassword(password, cloudLookup.passwordSalt);
      const passOk = timingSafeEqualUtf8(computedHash, cloudLookup.passwordHash);
      isValid = emailOk && passOk;
    } else {
      isValid = verifyDefaultLandlordCredentials(email, password);
    }

    if (!isValid) {
      res.status(401).json({
        error:
          'Acceso denegado. Solo el correo y la contraseña autorizados del arrendador pueden acceder al Control de Licencia.',
      });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    landlordSessions.set(token, {
      email,
      expiresAtMs: Date.now() + 12 * 60 * 60 * 1000,
    });

    res.json({
      ok: true,
      email,
      token,
      proofHash: LANDLORD_AUDIT_PROOF_HASH,
    });
  });

  app.post('/api/landlord/credentials/prepare', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = token ? landlordSessions.get(token) : undefined;
    if (!session || Date.now() > session.expiresAtMs) {
      if (token) landlordSessions.delete(token);
      res.status(401).json({
        error: 'Tu sesión de arrendador expiró. Inicia sesión nuevamente.',
      });
      return;
    }

    const body = req.body as { newEmail?: unknown; newPassword?: unknown };
    const newEmail = typeof body?.newEmail === 'string' ? body.newEmail.trim().toLowerCase() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 160) {
      res.status(400).json({
        error: 'Ingresa un correo electrónico válido para la puerta trasera de arrendador.',
      });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({
        error: 'La nueva contraseña de arrendador debe tener entre 6 y 128 caracteres.',
      });
      return;
    }

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashLandlordPassword(newPassword, passwordSalt);
    session.email = newEmail;

    res.json({
      ok: true,
      email: newEmail,
      passwordSalt,
      passwordHash,
      proofHash: LANDLORD_AUDIT_PROOF_HASH,
    });
  });

  app.post('/api/landlord/manager-access/prepare', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = token ? landlordSessions.get(token) : undefined;
    if (!session || Date.now() > session.expiresAtMs) {
      if (token) landlordSessions.delete(token);
      res.status(401).json({
        error: 'Tu sesión de arrendador expiró. Inicia sesión nuevamente.',
      });
      return;
    }

    const body = req.body as {
      mode?: unknown;
      email?: unknown;
      tempPassword?: unknown;
    };
    const mode = body?.mode === 'temp_password' ? 'temp_password' : body?.mode === 'open' ? 'open' : null;
    if (!mode) {
      res.status(400).json({ error: 'Modo de restablecimiento no válido.' });
      return;
    }

    if (mode === 'open') {
      const placeholderSalt = crypto.randomBytes(16).toString('hex');
      const placeholderSecret = crypto.randomBytes(24).toString('hex');
      const placeholderHash = hashLandlordPassword(placeholderSecret, placeholderSalt);
      res.json({
        ok: true,
        mode: 'open',
        passwordSalt: placeholderSalt,
        passwordHash: placeholderHash,
        proofHash: LANDLORD_AUDIT_PROOF_HASH,
      });
      return;
    }

    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({
        error: 'Ingresa un correo electrónico válido para el Manager.',
      });
      return;
    }

    let tempPassword =
      typeof body?.tempPassword === 'string' ? body.tempPassword.trim() : '';
    if (!tempPassword) {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes = crypto.randomBytes(8);
      const part1 = Array.from(bytes.subarray(0, 4))
        .map((b) => alphabet[b % alphabet.length])
        .join('');
      const part2 = Array.from(bytes.subarray(4, 8))
        .map((b) => alphabet[b % alphabet.length])
        .join('');
      tempPassword = `RB-${part1}-${part2}`;
    } else if (tempPassword.length < 4 || tempPassword.length > 128) {
      res.status(400).json({
        error: 'La contraseña temporal debe tener entre 4 y 128 caracteres.',
      });
      return;
    }

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashLandlordPassword(tempPassword, passwordSalt);

    res.json({
      ok: true,
      mode: 'temp_password',
      email,
      tempPassword,
      passwordSalt,
      passwordHash,
      proofHash: LANDLORD_AUDIT_PROOF_HASH,
    });
  });

  app.get('/api/landlord/session', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = token ? landlordSessions.get(token) : undefined;
    if (!session || Date.now() > session.expiresAtMs) {
      if (token) landlordSessions.delete(token);
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, email: session.email });
  });

  app.post('/api/landlord/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      landlordSessions.delete(token);
    }
    res.json({ ok: true });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Remittance Business server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
