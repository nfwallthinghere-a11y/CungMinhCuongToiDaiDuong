'use strict';
/*
 * POST /api/score — gửi kết quả một lượt chơi.
 * Body: { ten, sdt, diem, tao, dao, giay, hits, shots, combo, ketThuc, luc, token }
 * Điểm quá cao so với thời gian chơi vẫn được ghi, nhưng cột "Cảnh báo" đánh dấu
 * để ban tổ chức xem lại — điểm do máy người chơi gửi nên không thể tin tuyệt đối.
 */
const L = require('./_lib');

module.exports = async (req, res) => {
  L.cors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') return L.send(res, 405, { ok: false, error: 'method' });

  const ip = L.clientIp(req);
  if (!L.rateLimit('score:' + ip, 40, 60000)) return L.send(res, 429, { ok: false, error: 'rate_limited' });

  let b;
  try { b = await L.readJson(req, 16 * 1024); }
  catch (e) { return L.send(res, e.status || 400, { ok: false, error: 'bad_json' }); }

  const ten = L.name(b.ten);
  const sdt = L.phone(b.sdt);
  if (!ten) return L.send(res, 400, { ok: false, error: 'ten' });
  if (!sdt) return L.send(res, 400, { ok: false, error: 'sdt' });

  const diem  = L.int(b.diem, 0, 5000000);
  const giay  = L.int(b.giay, 0, 36000);
  const dao   = L.int(b.dao, 0, 999);
  const tao   = L.int(b.tao, 0, 99);
  const hits  = L.int(b.hits, 0, 200000);
  const shots = L.int(b.shots, 0, 200000);
  const combo = L.int(b.combo, 0, 5);
  if (diem === null || giay === null || dao === null || tao === null ||
      hits === null || shots === null || combo === null) {
    return L.send(res, 400, { ok: false, error: 'so_lieu' });
  }

  /* Trần hợp lý: nạp đạn 0,42 s -> tối đa ~2,4 phát/giây, mỗi phát cao nhất 500 điểm
     (chim vàng 100 x combo 5), cộng thêm thưởng qua vòng. Trần này nằm ngay trên mức
     tối đa về mặt vật lý, nên chỉ điểm không thể có thật mới vượt.
     Vượt trần thì chỉ đánh dấu, không chặn. */
  const tran = 1400 * giay + 200 * dao * dao + 5000;
  const warn = [];
  if (diem > tran) warn.push('điểm cao bất thường');
  if (hits > shots) warn.push('số phát trúng > số phát bắn');
  if (giay < 5 && diem > 2000) warn.push('lượt quá ngắn');

  const xacThuc = L.verifyToken(b.token, ten, sdt) ? 'Có' : 'Không';
  const acc = shots ? Math.round(hits / shots * 100) : 0;
  const ketThuc = b.ketThuc === 'tu_dung' ? 'Tự dừng'
                : b.ketThuc === 've_dich' ? 'Về đích' : 'Hết táo';

  const row = [L.nowVN(), L.cell(ten, 40), L.cell(sdt, 15), diem, tao, dao, giay, acc,
               combo, hits, ketThuc, warn.join(', '), xacThuc, L.ipHash(ip)];

  /* Chốt giới hạn lượt ở đây nữa: trình duyệt có thể bị sửa, Sheet thì không. */
  const r = await L.callGas({
    action: 'append', sheet: 'DiemSo', header: L.SHEETS.DiemSo, rows: [row],
    dedupeKey: 'sc-' + sdt + '-' + (L.int(b.luc, 0, 9e15) || 0),
    gioiHan: { sheet: 'DiemSo', cot: 'SĐT Zalo', giaTri: sdt, max: L.GIOI_HAN_LUOT },
    bust: 'top',
  }, 20000);

  if (r.ok && r.boQua) {
    return L.send(res, 200, { ok: false, error: 'het_luot',
      daChoi: r.daChoi, conLuot: 0, gioiHan: L.GIOI_HAN_LUOT });
  }
  if (!r.ok) return L.send(res, r.status || 502, { ok: false, error: r.error || 'gas_error' });

  const daChoi = Number.isFinite(r.daChoi) ? r.daChoi : null;
  return L.send(res, 200, { ok: true, diem,
    daChoi, conLuot: daChoi === null ? null : Math.max(0, L.GIOI_HAN_LUOT - daChoi),
    gioiHan: L.GIOI_HAN_LUOT,
    canhBao: warn.length ? warn : undefined });
};
