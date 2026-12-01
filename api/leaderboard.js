'use strict';
/*
 * GET /api/leaderboard?n=20 — điểm cao nhất của mỗi số điện thoại.
 * Số điện thoại KHÔNG BAO GIỜ rời khỏi máy chủ, kể cả dạng đã che.
 * Mỗi dòng chỉ kèm một mã băm ẩn danh để trình duyệt tự nhận ra dòng của mình.
 */
const L = require('./_lib');

module.exports = async (req, res) => {
  L.cors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'GET') return L.send(res, 405, { ok: false, error: 'method' });

  const ip = L.clientIp(req);
  if (!L.rateLimit('lb:' + ip, 60, 60000)) return L.send(res, 429, { ok: false, error: 'rate_limited' });

  const q = new URL(req.url, 'http://x').searchParams;
  const n = Math.min(Math.max(parseInt(q.get('n') || '20', 10) || 20, 1), 50);

  const r = await L.callGas({ action: 'top', sheet: 'DiemSo', n }, 20000);
  if (!r.ok) return L.send(res, r.status || 502, { ok: false, error: r.error || 'gas_error' });

  /* Ảnh chỉ trả về cho 3 người đầu — đó là chỗ duy nhất trang chủ hiển thị ảnh. */
  const top = (Array.isArray(r.top) ? r.top : []).map((x, i) => {
    const o = {
      ten: L.cell(x.ten, 40),
      id: L.idChoi(x.sdt),
      diem: Number(x.diem) || 0,
      dao: Number(x.dao) || 0,
    };
    if (i < 3 && typeof x.anh === 'string' &&
        /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.anh)) o.anh = x.anh;
    return o;
  });
  return L.send(res, 200, { ok: true, top });
};
