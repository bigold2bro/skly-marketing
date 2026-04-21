/**
 * 首科智慧服务 · 官网服务器
 *
 * 职责：
 *   1. 静态文件服务（public/）
 *   2. POST /api/register — 接收注册表单，转发到内部管理系统
 */
import { createServer } from 'http';
import { readFileSync, existsSync } from 'fs';
import { extname, join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dir  = dirname(fileURLToPath(import.meta.url));
const PORT   = process.env.PORT ?? 3000;
const CRM_URL = process.env.CRM_URL ?? 'http://localhost:3100';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.json': 'application/json',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.woff2':'font/woff2',
};

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch { reject(new Error('invalid JSON')); }
    });
  });
}

createServer(async (req, res) => {
  const method = req.method;
  const url    = new URL(req.url, 'http://localhost');
  const path   = url.pathname;

  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  // ── 注册接口 ──────────────────────────────────────────────────────────
  if (method === 'POST' && path === '/api/register') {
    try {
      const body = await parseBody(req);
      const { company_name, contact_name, contact_email, contact_phone, company_size, device_interest, notes } = body;

      if (!company_name || !contact_email) {
        return json(res, 400, { ok: false, error: '请填写公司名称和联系邮箱' });
      }

      // 转发到内部管理系统
      const resp = await fetch(`${CRM_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name:          company_name,
          contact_name,
          contact_email,
          contact_phone: contact_phone ?? '',
          notes: [
            company_size   ? `规模：${company_size}`       : '',
            device_interest ? `意向产品：${device_interest}` : '',
            notes          ? `备注：${notes}`              : '',
          ].filter(Boolean).join(' | '),
        }),
      });

      const data = await resp.json();
      if (!data.ok) {
        // 已存在视为成功（防止重复提交时报错）
        if (resp.status === 409) {
          return json(res, 200, { ok: true, message: '您的申请已登记，我们将尽快与您联系' });
        }
        return json(res, 400, { ok: false, error: data.error ?? '注册失败，请稍后重试' });
      }

      return json(res, 200, { ok: true, message: '注册申请已提交！我们的销售顾问将在 1 个工作日内与您联系。' });

    } catch (e) {
      console.error('register error:', e.message);
      return json(res, 500, { ok: false, error: '服务暂时不可用，请稍后重试' });
    }
  }

  // ── 静态文件服务 ──────────────────────────────────────────────────────
  let filePath = path === '/' ? '/index.html' : path;
  filePath = join(__dir, 'public', filePath);

  if (!existsSync(filePath)) {
    // SPA fallback
    filePath = join(__dir, 'public', 'index.html');
  }

  try {
    const ext = extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
    res.end(readFileSync(filePath));
  } catch {
    json(res, 404, { error: 'not found' });
  }

}).listen(PORT, () => {
  console.log(`\n首科智慧官网 http://0.0.0.0:${PORT}`);
  console.log(`内部管理系统: ${CRM_URL}\n`);
});
