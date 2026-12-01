'use strict';
/* Chạy như Vercel trên máy: node tests/dev-server.js -> http://localhost:5173
   In ra các dòng sẽ được ghi vào Google Sheet. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ROUTES = { '/api/register': 'register', '/api/score': 'score',
                 '/api/leaderboard': 'leaderboard', '/api/health': 'health',
                 '/api/photo': 'photo' };

if (!process.env.GAS_URL) {
  /* Apps Script giả: in row ra terminal, giữ sẵn bảng xếp hạng trong RAM. */
  const rows = [];
  const fake = http.createServer((req, res) => {
    let b = ''; req.on('data', c => b += c);
    req.on('end', () => {
      const p = JSON.parse(b || '{}');
      let out = { ok: true };
      const dem = sdt => rows.filter(x => x.sheet === 'DiemSo' && x.r[2] === sdt).length;

      if (p.action === 'luot') out.daChoi = dem(p.sdt);

      if (p.action === 'append') {
        const g = p.gioiHan;
        let boQua = false;
        if (g && g.sheet) {
          const da = dem(g.giaTri);
          if (g.max && da >= g.max) { boQua = true; out.boQua = true; out.daChoi = da; }
        }
        if (!boQua) {
          p.rows.forEach(r => { rows.push({ sheet: p.sheet, r });
            console.log('  [' + p.sheet + '] ' +
              r.map(c => String(c).length > 60 ? String(c).slice(0, 40) + '…' : c).join(' | ')); });
          if (g && g.sheet) out.daChoi = dem(g.giaTri);
        }
      }
      if (p.action === 'top') {
        const best = {};
        rows.filter(x => x.sheet === 'DiemSo').forEach(x => {
          const sdt = x.r[2], diem = Number(x.r[3]) || 0;
          if (!best[sdt] || diem > best[sdt].diem)
            best[sdt] = { ten: x.r[1], sdt, diem, dao: Number(x.r[5]) || 0 };
        });
        const list = Object.values(best).sort((a, b) => b.diem - a.diem).slice(0, 50);
        /* gắn ảnh cho 3 hạng đầu, giống withPhotos_ trong Code.gs */
        list.slice(0, 3).forEach(r => {
          const anh = rows.filter(x => x.sheet === 'Anh' && x.r[2] === r.sdt).pop();
          if (anh && String(anh.r[3]).indexOf('data:image/') === 0) r.anh = anh.r[3];
        });
        out.top = list;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    });
  });
  fake.listen(0, () => {
    process.env.GAS_URL = 'http://127.0.0.1:' + fake.address().port;
    process.env.GAS_SECRET = 'dev';
    process.env.PLAYER_SECRET = 'dev';
    console.log('Apps Script giả: đang chạy (dữ liệu chỉ trong RAM)');
    start();
  });
} else { start(); }

function start() {
  http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    const route = ROUTES[url];
    if (route) {
      try { await require('../api/' + route + '.js')(req, res); }
      catch (e) { res.writeHead(500); res.end(JSON.stringify({ ok: false, error: String(e.message) })); }
      return;
    }
    const file = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
    const full = path.join(ROOT, path.normalize(file).replace(/^(\.\.(\/|\\|$))+/, ''));
    fs.readFile(full, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': ext === '.html' ? 'text/html; charset=utf-8'
        : ext === '.js' ? 'text/javascript' : 'application/octet-stream' });
      res.end(data);
    });
  }).listen(5173, () => console.log('http://localhost:5173'));
}
