'use strict';
/*
 * POST /api/photo — người lọt top 3 chọn ảnh đại diện.
 * Body: { ten, sdt, anh, token }
 *   anh = data:image/jpeg;base64,... (ảnh đã thu nhỏ ở máy người chơi), hoặc ''
 *   anh rỗng = dùng hình bóng mặc định, không lưu ảnh nào cả.
 *
 * Ảnh này sẽ hiện công khai trên bảng xếp hạng, nên trang web phải hỏi ý
 * người chơi trước khi gọi endpoint này.
 */
const L = require('./_lib');

/* Một ô Google Sheets chứa tối đa 50.000 ký tự. Vượt là Sheets CẮT CỤT âm thầm,
   ảnh lưu xuống sẽ hỏng chứ không báo lỗi — nên chặn ở dưới ngưỡng đó. */
const MAX_ANH = 48000;

module.exports = async (req, res) => {
  L.cors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') return L.send(res, 405, { ok: false, error: 'method' });

  const ip = L.clientIp(req);
  if (!L.rateLimit('photo:' + ip, 12, 60000)) return L.send(res, 429, { ok: false, error: 'rate_limited' });

  let b;
  try { b = await L.readJson(req, 256 * 1024); }
  catch (e) { return L.send(res, e.status || 400, { ok: false, error: 'bad_json' }); }

  const ten = L.name(b.ten);
  const sdt = L.phone(b.sdt);
  if (!ten) return L.send(res, 400, { ok: false, error: 'ten' });
  if (!sdt) return L.send(res, 400, { ok: false, error: 'sdt' });

  let anh = String(b.anh || '');
  if (anh) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(anh))
      return L.send(res, 400, { ok: false, error: 'anh_khong_hop_le' });
    if (anh.length > MAX_ANH) return L.send(res, 413, { ok: false, error: 'anh_qua_lon' });
  }

  const xacThuc = L.verifyToken(b.token, ten, sdt) ? 'Có' : 'Không';
  const row = [L.nowVN(), L.cell(ten, 40), L.cell(sdt, 15), anh || '(dùng ảnh Minh Cương)',
               xacThuc, L.ipHash(ip)];

  const r = await L.callGas({
    action: 'append', sheet: 'Anh', header: L.SHEETS.Anh, rows: [row], bust: 'top',
  }, 20000);

  if (!r.ok) return L.send(res, r.status || 502, { ok: false, error: r.error || 'gas_error' });
  return L.send(res, 200, { ok: true, macDinh: !anh });
};
