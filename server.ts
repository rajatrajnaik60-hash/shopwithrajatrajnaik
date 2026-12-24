import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------
interface CustomerAccountRecord {
  id: string;
  customerRef: string;
  fullName: string;
  email: string;
  mobile: string;
  passwordHash: string;
  createdAt: string;
}

interface AuthStoreData {
  adminPasscodeHash: string | null;
  users: CustomerAccountRecord[];
  nextOrderNumber: number;
}

interface SessionPayload {
  sub: string;
  role: 'customer' | 'admin';
  customerRef?: string;
  email?: string;
  fullName?: string;
  mobile?: string;
  exp: number;
}

interface LoginAttemptTracker {
  failures: number;
  lockedUntil: number | null;
  lastAttemptAt: number;
}

interface InvoiceItemInput {
  productName: string;
  variation?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface InvoiceOrderInput {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerMobile: string;
  customerEmail?: string;
  shippingAddress: {
    houseFlat: string;
    areaStreet: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: InvoiceItemInput[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  gstAmount: number;
  shippingCharge: number;
  totalAmount: number;
  paymentMethod: string;
  paymentReference: string;
  paymentStatus: string;
  orderStatus: string;
}

// -----------------------------------------------------------------------------
// Configuration & Secrets
// -----------------------------------------------------------------------------
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'auth-store.json');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readAuthStore(): AuthStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { adminPasscodeHash: null, users: [], nextOrderNumber: 1 };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
    return {
      adminPasscodeHash: typeof parsed.adminPasscodeHash === 'string' ? parsed.adminPasscodeHash : null,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      nextOrderNumber:
        typeof parsed.nextOrderNumber === 'number' &&
        Number.isInteger(parsed.nextOrderNumber) &&
        parsed.nextOrderNumber >= 1
          ? parsed.nextOrderNumber
          : 1,
    };
  } catch {
    return { adminPasscodeHash: null, users: [], nextOrderNumber: 1 };
  }
}

function formatOrderNumber(seq: number): string {
  return `SRN-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

function writeAuthStore(data: AuthStoreData): void {
  const tempPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempPath, STORE_PATH);
}

// -----------------------------------------------------------------------------
// Cryptography & Token Helpers
// -----------------------------------------------------------------------------
function hashScrypt(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScrypt(secret: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

// -----------------------------------------------------------------------------
// Rate Limiting & Lockout Trackers
// -----------------------------------------------------------------------------
const adminAttempts = new Map<string, LoginAttemptTracker>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

const MAX_ADMIN_FAILURES = 5;
const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;

function getClientKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkCustomerRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 20) {
    return false;
  }
  entry.count += 1;
  return true;
}

function requireAdminToken(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authorization required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  (req as Request & { adminSession?: SessionPayload }).adminSession = payload;
  next();
}

function requireCustomerToken(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sign in required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload || payload.role !== 'customer') {
    res.status(403).json({ error: 'Invalid or expired session.' });
    return;
  }
  (req as Request & { customerSession?: SessionPayload }).customerSession = payload;
  next();
}

// -----------------------------------------------------------------------------
// Upload Configuration (Multer)
// -----------------------------------------------------------------------------
const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    if (ALLOWED_MIME_EXT[mime]) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, WebP, GIF, and AVIF images up to 10MB are allowed.'));
    }
  },
});

// -----------------------------------------------------------------------------
// Validation Helpers
// -----------------------------------------------------------------------------
function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim()) && val.trim().length <= 160;
}

function isValidIndianMobile(val: unknown): val is string {
  return typeof val === 'string' && /^[6-9][0-9]{9}$/.test(val.trim());
}

function isValidUpiId(val: unknown): val is string {
  return typeof val === 'string' && /^[a-zA-Z0-9._\-]{2,80}@[a-zA-Z0-9]{2,40}$/.test(val.trim());
}

function sanitizeText(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen);
}

// -----------------------------------------------------------------------------
// Express App Setup
// -----------------------------------------------------------------------------
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/uploads',
    (_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      next();
    },
    express.static(UPLOADS_DIR),
    (_req: Request, res: Response) => {
      res.status(404).json({ error: 'Uploaded image not found.' });
    }
  );

  // Health Check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'shop-rajatraj-naik' });
  });

  // ---------------------------------------------------------------------------
  // Customer Email + Password Auth (No OTP, Immediate Activation)
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const clientIp = getClientKey(req);
    if (!checkCustomerRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes.' });
      return;
    }

    const fullName = sanitizeText(req.body?.fullName, 120);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!isValidIndianMobile(mobile)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const store = readAuthStore();
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const id = crypto.randomUUID();
    const customerRef = `cust_${id.replace(/-/g, '').slice(0, 16)}`;
    const newUser: CustomerAccountRecord = {
      id,
      customerRef,
      fullName,
      email,
      mobile,
      passwordHash: hashScrypt(password),
      createdAt: new Date().toISOString(),
    };

    store.users.push(newUser);
    writeAuthStore(store);

    const token = signSessionToken({
      sub: newUser.id,
      role: 'customer',
      customerRef: newUser.customerRef,
      email: newUser.email,
      fullName: newUser.fullName,
      mobile: newUser.mobile,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      token,
      user: {
        id: newUser.id,
        customerRef: newUser.customerRef,
        fullName: newUser.fullName,
        email: newUser.email,
        mobile: newUser.mobile,
        createdAt: newUser.createdAt,
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const clientIp = getClientKey(req);
    if (!checkCustomerRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const store = readAuthStore();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyScrypt(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken({
      sub: user.id,
      role: 'customer',
      customerRef: user.customerRef,
      email: user.email,
      fullName: user.fullName,
      mobile: user.mobile,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      token,
      user: {
        id: user.id,
        customerRef: user.customerRef,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        createdAt: user.createdAt,
      },
    });
  });

  app.get('/api/auth/me', requireCustomerToken, (req: Request, res: Response) => {
    const session = (req as Request & { customerSession?: SessionPayload }).customerSession;
    if (!session) {
      res.status(401).json({ error: 'Session unavailable.' });
      return;
    }
    const store = readAuthStore();
    const user = store.users.find((u) => u.id === session.sub);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({
      user: {
        id: user.id,
        customerRef: user.customerRef,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        createdAt: user.createdAt,
      },
    });
  });

  app.post('/api/auth/change-password', requireCustomerToken, (req: Request, res: Response) => {
    const session = (req as Request & { customerSession?: SessionPayload }).customerSession;
    if (!session) {
      res.status(401).json({ error: 'Session unavailable.' });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    const store = readAuthStore();
    const userIndex = store.users.findIndex((u) => u.id === session.sub);
    if (userIndex < 0) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (!verifyScrypt(currentPassword, store.users[userIndex].passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    store.users[userIndex].passwordHash = hashScrypt(newPassword);
    writeAuthStore(store);

    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Admin Passcode Auth (Env Var Override + First-Run Setup + 5-Attempt Lockout)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/auth/status', (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const store = readAuthStore();
    const clientIp = getClientKey(req);
    const tracker = adminAttempts.get(clientIp);
    const now = Date.now();
    const lockedUntil = tracker?.lockedUntil && tracker.lockedUntil > now ? tracker.lockedUntil : null;

    res.json({
      configured: envPasscode.length > 0,
      claimed: Boolean(store.adminPasscodeHash),
      requiresSetup: envPasscode.length === 0 && !store.adminPasscodeHash,
      lockedUntil,
      remainingAttempts: lockedUntil ? 0 : Math.max(0, MAX_ADMIN_FAILURES - (tracker?.failures || 0)),
    });
  });

  app.post('/api/admin/auth/setup', (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(403).json({ error: 'Admin passcode is already managed via server configuration.' });
      return;
    }

    const store = readAuthStore();
    if (store.adminPasscodeHash) {
      res.status(409).json({ error: 'Admin passcode has already been claimed.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be between 8 and 128 characters.' });
      return;
    }

    store.adminPasscodeHash = hashScrypt(passcode);
    writeAuthStore(store);

    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const token = signSessionToken({
      sub: 'store-admin',
      role: 'admin',
      exp,
    });

    res.status(201).json({ token, expiresAt: exp });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const clientIp = getClientKey(req);
    const now = Date.now();
    const tracker = adminAttempts.get(clientIp) || { failures: 0, lockedUntil: null, lastAttemptAt: now };

    if (tracker.lockedUntil && tracker.lockedUntil > now) {
      res.status(429).json({
        error: 'Too many failed passcode attempts. Admin login is temporarily locked for 15 minutes.',
        lockedUntil: tracker.lockedUntil,
      });
      return;
    }

    if (tracker.lockedUntil && tracker.lockedUntil <= now) {
      tracker.failures = 0;
      tracker.lockedUntil = null;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }

    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const store = readAuthStore();

    let valid = false;
    if (store.adminPasscodeHash) {
      valid = verifyScrypt(passcode, store.adminPasscodeHash);
    } else if (envPasscode.length > 0) {
      valid = constantTimeStringEqual(passcode, envPasscode);
    } else {
      res.status(400).json({ error: 'Admin passcode is not set up yet. Complete first-run setup.' });
      return;
    }

    if (!valid) {
      tracker.failures += 1;
      tracker.lastAttemptAt = now;
      if (tracker.failures >= MAX_ADMIN_FAILURES) {
        tracker.lockedUntil = now + ADMIN_LOCKOUT_MS;
      }
      adminAttempts.set(clientIp, tracker);
      res.status(401).json({
        error: tracker.lockedUntil
          ? '5 failed attempts reached. Admin login locked for 15 minutes.'
          : `Invalid admin passcode. ${MAX_ADMIN_FAILURES - tracker.failures} attempt(s) remaining.`,
        lockedUntil: tracker.lockedUntil,
        remainingAttempts: Math.max(0, MAX_ADMIN_FAILURES - tracker.failures),
      });
      return;
    }

    adminAttempts.delete(clientIp);
    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const token = signSessionToken({
      sub: 'store-admin',
      role: 'admin',
      exp,
    });

    res.json({ token, expiresAt: exp });
  });

  app.get('/api/admin/auth/verify', requireAdminToken, (req: Request, res: Response) => {
    const session = (req as Request & { adminSession?: SessionPayload }).adminSession;
    res.json({ ok: true, expiresAt: session?.exp || null });
  });

  app.post('/api/admin/auth/change-passcode', requireAdminToken, (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const currentPasscode =
      typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode.trim() : '';
    const newPasscode =
      typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';

    if (!currentPasscode || newPasscode.length < 8 || newPasscode.length > 128) {
      res.status(400).json({ error: 'New passcode must be between 8 and 128 characters.' });
      return;
    }

    const store = readAuthStore();
    let matchesCurrent = false;
    if (store.adminPasscodeHash) {
      matchesCurrent = verifyScrypt(currentPasscode, store.adminPasscodeHash);
    } else if (envPasscode.length > 0) {
      matchesCurrent = constantTimeStringEqual(currentPasscode, envPasscode);
    }

    if (!matchesCurrent) {
      res.status(401).json({ error: 'Current admin passcode is incorrect.' });
      return;
    }

    store.adminPasscodeHash = hashScrypt(newPasscode);
    writeAuthStore(store);

    const exp = Date.now() + 12 * 60 * 60 * 1000;
    const token = signSessionToken({
      sub: 'store-admin',
      role: 'admin',
      exp,
    });

    res.json({ ok: true, token, expiresAt: exp, claimed: true });
  });

  app.post('/api/admin/auth/reset-passcode-default', requireAdminToken, (_req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (!envPasscode) {
      res.status(400).json({ error: 'No environment default passcode is configured to revert to.' });
      return;
    }
    const store = readAuthStore();
    store.adminPasscodeHash = null;
    writeAuthStore(store);
    res.json({ ok: true, claimed: false });
  });

  // ---------------------------------------------------------------------------
  // Admin Customer Account Password Management
  // ---------------------------------------------------------------------------
  app.get('/api/admin/customers/accounts', requireAdminToken, (_req: Request, res: Response) => {
    const store = readAuthStore();
    res.json({
      accounts: store.users.map((u) => ({
        id: u.id,
        customerRef: u.customerRef,
        fullName: u.fullName,
        email: u.email,
        mobile: u.mobile,
        createdAt: u.createdAt,
      })),
    });
  });

  app.post('/api/admin/customers/reset-password', requireAdminToken, (req: Request, res: Response) => {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!userId || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'A valid user and a new password (8–128 characters) are required.' });
      return;
    }

    const store = readAuthStore();
    const idx = store.users.findIndex((u) => u.id === userId);
    if (idx < 0) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }

    store.users[idx].passwordHash = hashScrypt(newPassword);
    writeAuthStore(store);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Order Number Sequence & Reset Endpoints
  // ---------------------------------------------------------------------------
  app.post('/api/orders/next-number', (req: Request, res: Response) => {
    const clientIp = getClientKey(req);
    if (!checkCustomerRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const store = readAuthStore();
    const seq = store.nextOrderNumber;
    store.nextOrderNumber = seq + 1;
    writeAuthStore(store);
    res.json({
      sequenceNumber: seq,
      orderNumber: formatOrderNumber(seq),
    });
  });

  app.get('/api/admin/order-sequence', requireAdminToken, (_req: Request, res: Response) => {
    const store = readAuthStore();
    res.json({
      nextNumber: store.nextOrderNumber,
      nextOrderNumber: formatOrderNumber(store.nextOrderNumber),
    });
  });

  app.post('/api/admin/order-sequence/reset', requireAdminToken, (req: Request, res: Response) => {
    const rawStart = req.body?.startAt;
    const startAt =
      rawStart === undefined || rawStart === null || rawStart === ''
        ? 1
        : Number(rawStart);
    if (!Number.isInteger(startAt) || startAt < 1 || startAt > 999999) {
      res.status(400).json({ error: 'Starting order number must be an integer between 1 and 999999.' });
      return;
    }
    const store = readAuthStore();
    store.nextOrderNumber = startAt;
    writeAuthStore(store);
    res.json({
      ok: true,
      nextNumber: startAt,
      nextOrderNumber: formatOrderNumber(startAt),
    });
  });

  // ---------------------------------------------------------------------------
  // Admin Direct Image Upload
  // ---------------------------------------------------------------------------
  app.post('/api/admin/upload', requireAdminToken, (req: Request, res: Response) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      const ext = ALLOWED_MIME_EXT[file.mimetype];
      if (!ext) {
        res.status(400).json({ error: 'Unsupported image format.' });
        return;
      }
      const filename = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, filename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file destination.' });
        return;
      }
      fs.writeFileSync(resolvedPath, file.buffer);
      res.status(201).json({ url: `/uploads/${filename}` });
    });
  });

  // ---------------------------------------------------------------------------
  // Dynamic UPI QR Generation
  // ---------------------------------------------------------------------------
  app.post('/api/upi/qr', async (req: Request, res: Response) => {
    try {
      const upiId = sanitizeText(req.body?.upiId, 120);
      const payeeName = sanitizeText(req.body?.payeeName || 'Shop with Rajatraj Naik', 80);
      const amountNum = Number(req.body?.amount);
      const orderNumber = sanitizeText(req.body?.orderNumber || 'ORDER', 40);
      const paymentReference = sanitizeText(req.body?.paymentReference || orderNumber, 64);

      if (!isValidUpiId(upiId)) {
        res.status(400).json({ error: 'Invalid UPI ID format.' });
        return;
      }
      if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 10000000) {
        res.status(400).json({ error: 'Invalid payment amount.' });
        return;
      }

      const params = new URLSearchParams({
        pa: upiId,
        pn: payeeName,
        am: amountNum.toFixed(2),
        cu: 'INR',
        tr: paymentReference,
        tn: `Order ${orderNumber}`,
      });
      const upiUri = `upi://pay?${params.toString()}`;
      const qrDataUrl = await QRCode.toDataURL(upiUri, {
        width: 320,
        margin: 2,
        color: { dark: '#14365D', light: '#FFFFFF' },
      });

      res.json({ upiUri, qrDataUrl });
    } catch {
      res.status(500).json({ error: 'Failed to generate UPI QR code.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Optional Gateway Endpoints (Active Only If Keys Are Configured)
  // ---------------------------------------------------------------------------
  app.get('/api/payments/gateway-status', (_req: Request, res: Response) => {
    const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    const hasCashfree = Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);
    res.json({
      configured: hasRazorpay || hasCashfree,
      provider: hasRazorpay ? 'razorpay' : hasCashfree ? 'cashfree' : null,
    });
  });

  app.post('/api/payments/gateway-order', async (req: Request, res: Response) => {
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID;
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!razorpayKeyId || !razorpayKeySecret) {
      res.status(501).json({ error: 'Automated UPI gateway is not configured on this server.' });
      return;
    }

    const amount = Number(req.body?.amount);
    const orderNumber = sanitizeText(req.body?.orderNumber, 40);
    if (!Number.isFinite(amount) || amount <= 0 || !orderNumber) {
      res.status(400).json({ error: 'Valid amount and order number are required.' });
      return;
    }

    try {
      const auth = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(amount * 100),
          currency: 'INR',
          receipt: orderNumber,
          payment_capture: 1,
        }),
      });
      const data = await rzpRes.json();
      if (!rzpRes.ok) {
        res.status(502).json({ error: 'Gateway order creation failed.' });
        return;
      }
      res.json({
        provider: 'razorpay',
        keyId: razorpayKeyId,
        gatewayOrderId: data.id,
        amount: data.amount,
        currency: data.currency,
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach payment gateway.' });
    }
  });

  app.post('/api/payments/webhook', (req: Request, res: Response) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      res.status(501).json({ error: 'Webhook secret not configured.' });
      return;
    }
    const signature = typeof req.headers['x-razorpay-signature'] === 'string' ? req.headers['x-razorpay-signature'] : '';
    const expected = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(req.body)).digest('hex');
    if (!signature || !constantTimeStringEqual(signature, expected)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ received: true });
  });

  // ---------------------------------------------------------------------------
  // PDF Invoice Generation Route
  // ---------------------------------------------------------------------------
  app.post('/api/invoices/pdf', (req: Request, res: Response) => {
    const order = req.body as Partial<InvoiceOrderInput>;
    const orderNumber = sanitizeText(order?.orderNumber, 40);
    const customerName = sanitizeText(order?.customerName, 120);
    const customerMobile = sanitizeText(order?.customerMobile, 20);
    const items = Array.isArray(order?.items) ? order.items.slice(0, 50) : [];

    if (!orderNumber || !customerName || !customerMobile || items.length === 0) {
      res.status(400).json({ error: 'Complete order summary is required to generate an invoice.' });
      return;
    }

    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const safeFilename = orderNumber.replace(/[^A-Za-z0-9\-_]/g, '');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Invoice-${safeFilename}.pdf"`);
    doc.pipe(res);

    // Header
    doc.fillColor('#14365D').fontSize(20).font('Helvetica-Bold').text('Shop with Rajatraj Naik', 48, 48);
    doc.fillColor('#475569').fontSize(10).font('Helvetica').text('Tax Invoice & Prepaid UPI Order Summary', 48, 74);
    doc.text('Delivery across India · Prepaid UPI Only', 48, 88);

    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text(`Invoice #${orderNumber}`, 360, 48, { align: 'right' });
    doc.fillColor('#475569').fontSize(9.5).font('Helvetica')
      .text(`Date: ${sanitizeText(order.createdAt, 40)}`, 360, 66, { align: 'right' })
      .text(`Order Status: ${sanitizeText(order.orderStatus, 40)}`, 360, 80, { align: 'right' })
      .text(`Payment Status: ${sanitizeText(order.paymentStatus, 30).toUpperCase()}`, 360, 94, { align: 'right' });

    doc.moveTo(48, 118).lineTo(547, 118).strokeColor('#E2E8F0').stroke();

    // Billing / Shipping Address
    const addr = order.shippingAddress;
    doc.fillColor('#14365D').fontSize(10).font('Helvetica-Bold').text('Deliver To', 48, 134);
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica')
      .text(customerName, 48, 150)
      .text(`Mobile: +91 ${customerMobile}`, 48, 165)
      .text(
        addr
          ? `${sanitizeText(addr.houseFlat, 160)}, ${sanitizeText(addr.areaStreet, 160)}`
          : '',
        48,
        180
      )
      .text(
        addr
          ? `${sanitizeText(addr.city, 80)}, ${sanitizeText(addr.state, 80)} - ${sanitizeText(addr.pincode, 10)}`
          : '',
        48,
        195
      );

    doc.fillColor('#14365D').fontSize(10).font('Helvetica-Bold').text('Payment Reference', 330, 134);
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica')
      .text('Method: Prepaid UPI', 330, 150)
      .text(`Ref: ${sanitizeText(order.paymentReference, 64)}`, 330, 165);

    // Table Header
    let y = 235;
    doc.rect(48, y, 499, 24).fill('#F7F8FA');
    doc.fillColor('#334155').fontSize(9.5).font('Helvetica-Bold')
      .text('Item', 56, y + 7)
      .text('Qty', 340, y + 7, { width: 40, align: 'right' })
      .text('Unit Price', 390, y + 7, { width: 70, align: 'right' })
      .text('Amount', 468, y + 7, { width: 72, align: 'right' });

    y += 32;
    doc.font('Helvetica').fillColor('#0F172A').fontSize(9.5);

    for (const item of items) {
      if (y > 700) {
        doc.addPage();
        y = 48;
      }
      const label = item.variation
        ? `${sanitizeText(item.productName, 120)} (${sanitizeText(item.variation, 40)})`
        : sanitizeText(item.productName, 120);
      doc.text(label, 56, y, { width: 270 });
      doc.text(String(Number(item.quantity) || 1), 340, y, { width: 40, align: 'right' });
      doc.text(`INR ${Number(item.unitPrice || 0).toFixed(2)}`, 390, y, { width: 70, align: 'right' });
      doc.text(`INR ${Number(item.lineTotal || 0).toFixed(2)}`, 468, y, { width: 72, align: 'right' });
      y += 24;
      doc.moveTo(48, y - 6).lineTo(547, y - 6).strokeColor('#F1F5F9').stroke();
    }

    // Totals
    y += 12;
    const drawSummaryRow = (label: string, value: string, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fillColor(bold ? '#14365D' : '#334155')
        .fontSize(bold ? 11 : 9.5)
        .text(label, 340, y, { width: 120, align: 'right' })
        .text(value, 468, y, { width: 72, align: 'right' });
      y += bold ? 22 : 18;
    };

    drawSummaryRow('Subtotal:', `INR ${Number(order.subtotal || 0).toFixed(2)}`);
    if (Number(order.discount || 0) > 0) {
      drawSummaryRow(
        `Discount${order.couponCode ? ` (${sanitizeText(order.couponCode, 24)})` : ''}:`,
        `- INR ${Number(order.discount || 0).toFixed(2)}`
      );
    }
    if (Number(order.gstAmount || 0) > 0) {
      drawSummaryRow('GST:', `INR ${Number(order.gstAmount || 0).toFixed(2)}`);
    }
    drawSummaryRow(
      'Shipping & Extra Fees:',
      Number(order.shippingCharge || 0) === 0 ? 'FREE (INR 0.00)' : `INR ${Number(order.shippingCharge || 0).toFixed(2)}`
    );
    doc.moveTo(340, y - 4).lineTo(547, y - 4).strokeColor('#CBD5E1').stroke();
    y += 6;
    drawSummaryRow('Total Amount:', `INR ${Number(order.totalAmount || 0).toFixed(2)}`, true);

    // Policy Footer
    doc.fillColor('#64748B').fontSize(8.5).font('Helvetica')
      .text('Policy Note: Delivery within India only (5–10 working days). Prepaid UPI payments only. No return or exchange once shipped.', 48, 760, {
        width: 499,
        align: 'center',
      });

    doc.end();
  });

  // ---------------------------------------------------------------------------
  // Vite Dev Middleware or Production Static Serving
  // ---------------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
