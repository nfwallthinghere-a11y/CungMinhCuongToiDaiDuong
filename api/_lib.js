'use strict';
/*
 * Helper chung cho API serverless trên Vercel.
 * File bắt đầu bằng "_" trong /api không thành route.
 *
 * Biến môi trường (Vercel > Project > Settings > Environment Variables):
 *   GAS_URL        URL web app của Google Apps Script (…/exec)      [bắt buộc]
 *   GAS_SECRET     Trùng script property SECRET trong Apps Script   [bắt buộc]
 *   PLAYER_SECRET  Khoá ký token người chơi (thiếu thì dùng GAS_SECRET)
 *   IP_SALT        Muối để băm IP trong sheet
 */
const crypto = require('crypto');

/* Apps Script tạo tab với đúng header này lần đầu ghi. */
const SHEETS = {
  NguoiChoi: ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Đồng ý liên hệ',
              'IP (băm)', 'Trình duyệt'],
  DiemSo:    ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Điểm', 'Táo còn', 'Vòng đã qua',
              'Số giây', 'Độ chính xác (%)', 'Combo', 'Mòng hạ', 'Kết thúc',
              'Cảnh báo', 'Xác thực', 'IP (băm)'],
  Anh:       ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Ảnh', 'Xác thực', 'IP (băm)'],
};

/* ---------- rate limit (theo instance, best effort) ---------- */
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now - b.start > windowMs) { b = { start: now, n: 0 }; buckets.set(key, b); }
  b.n++;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
  }
  return b.n <= max;
}

function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || String(req.headers['x-real-ip'] || '') || (req.socket && req.socket.remoteAddress) || 'unknown';
}
function ipHash(ip) {
  return crypto.createHash('sha256').update((process.env.IP_SALT || 'cbgt') + '|' + ip)
    .digest('hex').slice(0, 12);
}

/* Ô văn bản cho sheet: bỏ ký tự điều khiển, giới hạn độ dài, chặn formula
   injection (ô bắt đầu bằng = + - @ sẽ bị Sheets chạy như công thức). */
function cell(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return s;
}
function int(v, min, max) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

/* ---------- số điện thoại Zalo (di động Việt Nam) ---------- */
function phone(v) {
  let s = String(v || '').replace(/[\s.\-()]/g, '');
  if (/^\+840?\d{9,10}$/.test(s)) s = '0' + s.replace(/^\+840?/, '');
  else if (/^840?\d{9,10}$/.test(s)) s = '0' + s.replace(/^840?/, '');
  return /^0[35789]\d{8}$/.test(s) ? s : null;
}
/* Bảng xếp hạng công khai không bao giờ nhận số đầy đủ.
   Giữ hàm này cho log nội bộ; API công khai dùng idChoi() bên dưới. */
function maskPhone(s) {
  s = String(s || '');
  return s.length < 7 ? '•••' : s.slice(0, 4) + '•••' + s.slice(-3);
}
/* Dạng chuẩn của một số để ĐỐI CHIẾU (không phải để hiển thị).
   Google Sheets coi "0912345678" là số nên tự cắt mất số 0 đầu; dòng cũ trong sheet
   vì thế là "912345678". Bỏ hết ký tự không phải chữ số và bỏ số 0 đầu thì hai dạng
   gặp nhau, nên đếm lượt và dò ảnh vẫn đúng với cả dòng cũ lẫn dòng mới. */
function chuanSdt(v) {
  return String(v == null ? '' : v).replace(/[^0-9]/g, '').replace(/^0+/, '');
}
/* Mã ẩn danh của một số điện thoại: chỉ để trình duyệt tự nhận ra dòng của mình
   trên bảng xếp hạng. Không suy ngược ra số được, và hai số khác nhau cho mã khác nhau.
   Băm trên dạng chuẩn, nếu không thì cùng một người mà dòng cũ và dòng mới ra hai mã. */
function idChoi(sdt) {
  return crypto.createHash('sha256')
    .update((process.env.IP_SALT || 'cbgt') + '|id|' + chuanSdt(sdt))
    .digest('hex').slice(0, 10);
}
function name(v) {
  const s = String(v || '').replace(/\s+/g, ' ').trim();
  return s.length >= 2 && s.length <= 40 ? s : null;
}

/* ---------- token người chơi (chống mạo danh đơn giản) ---------- */
function secret() { return process.env.PLAYER_SECRET || process.env.GAS_SECRET || ''; }
function b64u(buf) { return Buffer.from(buf).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function signToken(ten, sdt, ttlMs) {
  const k = secret();
  if (!k) return null;
  const body = b64u(JSON.stringify({ t: ten, s: sdt, e: Date.now() + (ttlMs || 6 * 3600e3) }));
  const mac = b64u(crypto.createHmac('sha256', k).update(body).digest());
  return body + '.' + mac;
}
function verifyToken(tok, ten, sdt) {
  const k = secret();
  if (!k || typeof tok !== 'string' || tok.length > 400) return false;
  const i = tok.indexOf('.');
  if (i < 1) return false;
  const body = tok.slice(0, i), mac = tok.slice(i + 1);
  const want = b64u(crypto.createHmac('sha256', k).update(body).digest());
  if (mac.length !== want.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return false;
  let p;
  try { p = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); }
  catch (e) { return false; }
  return p && p.e > Date.now() && p.s === sdt && p.t === ten;
}

/* Giờ Việt Nam dạng chữ, ví dụ 2026-11-30 14:03:22 */
function nowVN() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}
function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}
async function readJson(req, maxBytes) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > maxBytes) throw Object.assign(new Error('too_large'), { status: 413 });
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

/* Gọi Apps Script. Apps Script trả 302 sang googleusercontent.com cho POST;
   fetch đi theo bằng GET, đúng như nó mong đợi. */
async function callGas(payload, timeoutMs) {
  const url = process.env.GAS_URL, sec = process.env.GAS_SECRET;
  if (!url || !sec) return { ok: false, error: 'chua_cau_hinh', status: 503 };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs || 25000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, payload, { secret: sec })),
      redirect: 'follow',
      signal: ctl.signal,
    });
    const text = await r.text();
    let j = null; try { j = JSON.parse(text); } catch (e) { /* trang lỗi HTML */ }
    if (!j) return { ok: false, error: 'gas_bad_response', status: 502 };
    return j.ok ? Object.assign({ status: 200 }, j) : Object.assign({ status: 502 }, j);
  } catch (e) {
    return { ok: false, error: e.name === 'AbortError' ? 'gas_timeout' : 'gas_unreachable', status: 504 };
  } finally {
    clearTimeout(t);
  }
}

/* Mỗi số Zalo được chơi tối đa bấy nhiêu lượt. Đổi ở đây là đổi cả hệ thống. */
const GIOI_HAN_LUOT = 3;

module.exports = { SHEETS, GIOI_HAN_LUOT, rateLimit, clientIp, ipHash, cell, int, phone,
                   maskPhone, chuanSdt, idChoi, name, signToken, verifyToken, nowVN, cors,
                   send, readJson, callGas };
