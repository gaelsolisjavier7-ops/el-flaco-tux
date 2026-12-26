const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.resolve(__dirname);

app.disable('x-powered-by');

const BASE_CSP = [
  "default-src 'self'",
  "script-src 'self' https://www.gstatic.com https://apis.google.com https://www.google.com https://www.recaptcha.net",
  "style-src 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://www.gstatic.com https://firebaseinstallations.googleapis.com https://content-firebaseappcheck.googleapis.com https://firebaseappcheck.googleapis.com https://www.google.com https://www.recaptcha.net",
  "frame-src 'self' https://entre3-finanzas.firebaseapp.com https://accounts.google.com https://www.google.com https://www.recaptcha.net",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

const ALLOWED_ROOT_FILES = new Set([
  '/index.html',
  '/control.html',
  '/404.html',
  '/manifest.json',
  '/sw.js',
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml'
]);

const ALLOWED_PREFIXES = ['/assets/', '/css/', '/js/'];

// Cabeceras de seguridad sincronizadas con vercel.json y firebase.json
app.use((req, res, next) => {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Content-Security-Policy', isHttps ? BASE_CSP + '; upgrade-insecure-requests' : BASE_CSP);
  next();
});

// Redirección heredada /v2 -> /
app.get(['/v2', '/v2/*'], (req, res) => {
  res.redirect(302, '/');
});

// Página principal sin caché agresivo
app.get(['/', '/index.html'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, max-age=0');
  res.sendFile(path.join(ROOT, 'index.html'));
});

app.get(['/control', '/control/'], (req, res) => {
  res.setHeader('Cache-Control', 'no-cache, max-age=0');
  res.sendFile(path.join(ROOT, 'control.html'));
});

// Lista blanca estricta de archivos públicos (sin directory listing ni path traversal)
app.get('*', (req, res) => {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).sendFile(path.join(ROOT, '404.html'));
  }

  const normalized = path.posix.normalize(decodedPath);
  const allowed = ALLOWED_ROOT_FILES.has(normalized) ||
    ALLOWED_PREFIXES.some(prefix => normalized.startsWith(prefix));

  if (!allowed || normalized.includes('..')) {
    return res.status(404).sendFile(path.join(ROOT, '404.html'));
  }

  const absPath = path.resolve(ROOT, '.' + normalized);
  if (!absPath.startsWith(ROOT + path.sep)) {
    return res.status(404).sendFile(path.join(ROOT, '404.html'));
  }

  fs.stat(absPath, (err, stat) => {
    if (err || !stat.isFile()) {
      return res.status(404).sendFile(path.join(ROOT, '404.html'));
    }
    if (
      normalized === '/sw.js' ||
      normalized === '/control.html' ||
      normalized === '/css/control.css' ||
      normalized.startsWith('/js/control')
    ) {
      res.setHeader('Cache-Control', 'no-cache, max-age=0');
    } else if (/^\/assets\/fonts\/.+\.(?:woff2|ttf)$/i.test(normalized)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=7200');
    }
    res.sendFile(absPath);
  });
});

app.listen(PORT, HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
});
