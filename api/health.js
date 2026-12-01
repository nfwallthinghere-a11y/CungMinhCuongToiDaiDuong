'use strict';
/* GET /api/health — kiểm tra đã nối Google Sheets chưa.
   Chỉ báo biến môi trường nào đang THIẾU, không bao giờ in ra giá trị. */
const L = require('./_lib');

module.exports = async (req, res) => {
  L.cors(res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }

  const url = process.env.GAS_URL || '';
  const sec = process.env.GAS_SECRET || '';
  const thieu = [];
  if (!url) thieu.push('GAS_URL');
  if (!sec) thieu.push('GAS_SECRET');

  if (thieu.length) {
    return L.send(res, 200, {
      ok: true, sheets: false, error: 'chua_cau_hinh', thieu: thieu,
      mach: 'Đặt biến còn thiếu ở Vercel > Settings > Environment Variables '
          + '(nhớ tích cả Production), rồi Deployments > … > Redeploy. '
          + 'Biến chỉ có hiệu lực với bản build mới.',
    });
  }

  /* Có đủ biến rồi thì soi thêm dạng URL — nhầm link /dev hoặc link Sheet là lỗi hay gặp. */
  const dangUrl = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim());
  const r = await L.callGas({ action: 'ping' }, 10000);
  if (r.ok) return L.send(res, 200, { ok: true, sheets: true });

  /* Xét 'unauthorized' trước: script đã trả lời được nghĩa là URL chắc chắn đúng,
     chỉ sai khoá. Soi dạng URL sau, khi script không hề trả lời. */
  const mach = r.error === 'unauthorized'
    ? 'GAS_SECRET trên Vercel không khớp thuộc tính SECRET trong Apps Script '
      + '(Cài đặt dự án > Thuộc tính tập lệnh).'
    : !dangUrl
      ? 'GAS_URL phải là link kết thúc bằng /exec của Apps Script web app '
        + '(Triển khai > Bản triển khai mới > Ứng dụng web), không phải link /dev hay link Google Sheet.'
      : r.error === 'gas_bad_response'
        ? 'Apps Script trả về HTML chứ không phải JSON — thường là do web app đang để '
          + '"Chỉ mình tôi" nên bị chuyển sang trang đăng nhập. Đổi sang "Bất kỳ ai".'
        : 'Không gọi được Apps Script. Kiểm tra web app còn hoạt động và đã Triển khai.';

  return L.send(res, 200, { ok: true, sheets: false, error: r.error, mach: mach });
};
