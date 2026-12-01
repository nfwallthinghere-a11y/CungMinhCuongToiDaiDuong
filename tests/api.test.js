'use strict';
/* Test API với một Apps Script giả. Chạy: node tests/api.test.js */
const http = require('http');
const assert = require('assert');

const JPEG = 'data:image/jpeg;base64,' + Buffer.alloc(900, 'A').toString();
let appended = [];          // các lần gọi action=append
let failNext = false;
let luot = {};              // số lượt đã ghi vào DiemSo, theo số điện thoại

const gas = http.createServer((req, res) => {
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    const p = JSON.parse(body || '{}');
    const reply = o => { res.writeHead(200, { 'Content-Type': 'application/json' });
                         res.end(JSON.stringify(o)); };
    if (p.secret !== 'S3CRET') return reply({ ok: false, error: 'unauthorized' });
    if (failNext) { failNext = false; return reply({ ok: false, error: 'gas_boom' }); }
    if (p.action === 'ping') return reply({ ok: true });
    if (p.action === 'luot') return reply({ ok: true, daChoi: luot[p.sdt] || 0 });
    if (p.action === 'append') {
      const g = p.gioiHan;
      if (g && g.sheet) {
        const da = luot[g.giaTri] || 0;
        if (g.max && da >= g.max) return reply({ ok: true, boQua: true, daChoi: da });
        appended.push(p);
        if (p.sheet === g.sheet) luot[g.giaTri] = da + 1;
        return reply({ ok: true, n: p.rows.length, daChoi: luot[g.giaTri] || da });
      }
      appended.push(p); return reply({ ok: true, n: p.rows.length });
    }
    if (p.action === 'top') return reply({ ok: true, top: [
      { ten: 'Ngọc Anh', sdt: '0912345678', diem: 4200, dao: 5, anh: JPEG },
      { ten: 'Minh',     sdt: '0987654321', diem: 3100, dao: 4, anh: 'javascript:alert(1)' },
      { ten: 'Lan',      sdt: '0905111222', diem: 2900, dao: 3 },
      { ten: 'Tú',       sdt: '0905111333', diem: 2000, dao: 2, anh: JPEG },
    ] });
    reply({ ok: false, error: 'bad_action' });
  });
});

function mockRes() {
  return { statusCode: 0, _h: {}, _b: '',
    setHeader(k, v) { this._h[k] = v; }, writeHead(s) { this.statusCode = s; },
    end(s) { this._b = s || ''; this.done = true; },
    json() { return JSON.parse(this._b || '{}'); } };
}
function mockReq(method, body, url) {
  return { method, url: url || '/', headers: { 'user-agent': 'test-agent',
    'x-forwarded-for': '203.0.113.' + Math.floor(Math.random() * 250) }, body,
    socket: { remoteAddress: '203.0.113.9' } };
}
const run = (h, req) => { const res = mockRes(); return h(req, res).then(() => res); };

let pass = 0, fail = 0;
function t(name, fn) {
  return fn().then(() => { pass++; console.log('  ok   ' + name); },
                   e => { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); });
}

gas.listen(0, async () => {
  process.env.GAS_URL = 'http://127.0.0.1:' + gas.address().port;
  process.env.GAS_SECRET = 'S3CRET';
  process.env.PLAYER_SECRET = 'P-SECRET';
  process.env.IP_SALT = 'salt';

  const reg = require('../api/register.js');
  const score = require('../api/score.js');
  const lb = require('../api/leaderboard.js');
  const photo = require('../api/photo.js');
  const health = require('../api/health.js');
  const L = require('../api/_lib.js');

  console.log('\nCướp Biển Giữ Táo — API tests\n');

  await t('register: từ chối số điện thoại sai', async () => {
    const r = await run(reg, mockReq('POST', { ten: 'Ngọc Anh', sdt: '0212345678', dongY: true }));
    assert.strictEqual(r.statusCode, 400);
    assert.strictEqual(r.json().error, 'sdt');
  });

  await t('register: từ chối khi chưa tích đồng ý', async () => {
    const r = await run(reg, mockReq('POST', { ten: 'Ngọc Anh', sdt: '0912345678' }));
    assert.strictEqual(r.json().error, 'chua_dong_y');
  });

  await t('register: từ chối tên quá ngắn', async () => {
    const r = await run(reg, mockReq('POST', { ten: 'A', sdt: '0912345678', dongY: true }));
    assert.strictEqual(r.json().error, 'ten');
  });

  await t('register: ghi NguoiChoi + trả token, không lưu link Zalo', async () => {
    appended = [];
    const r = await run(reg, mockReq('POST', { ten: '  Ngọc   Anh ', sdt: '+84 912 345 678', dongY: true }));
    const j = r.json();
    assert.ok(j.ok && j.token, 'phải có token');
    assert.strictEqual(appended.length, 1);
    const row = appended[0].rows[0];
    assert.strictEqual(appended[0].sheet, 'NguoiChoi');
    assert.strictEqual(row[1], 'Ngọc Anh', 'tên phải được chuẩn hoá khoảng trắng');
    assert.strictEqual(row[2], '0912345678', 'số +84 phải đổi về 0…');
    assert.strictEqual(row[3], 'Có', 'cột sau số là Đồng ý liên hệ, không còn link Zalo');
    assert.ok(/^[0-9a-f]{12}$/.test(row[4]), 'IP phải được băm, không lưu thô');
    assert.ok(!row.some(c => String(c).includes('zalo.me')), 'không lưu link Zalo nữa');
  });

  await t('register: chặn formula injection trong tên', async () => {
    appended = [];
    await run(reg, mockReq('POST', { ten: '=HYPERLINK("http://x")', sdt: '0912345670', dongY: true }));
    assert.ok(appended[0].rows[0][1].startsWith("'="), 'ô phải có dấu nháy dẫn');
  });

  await t('score: ghi DiemSo, tính độ chính xác, xác thực token', async () => {
    appended = [];
    const token = L.signToken('Ngọc Anh', '0912345678');
    const r = await run(score, mockReq('POST', { ten: 'Ngọc Anh', sdt: '0912345678', diem: 4200,
      tao: 6, dao: 5, giay: 240, hits: 150, shots: 300, combo: 5, ketThuc: 'het_tao',
      luc: 1764500000000, token }));
    assert.ok(r.json().ok);
    const row = appended[0].rows[0];
    assert.strictEqual(appended[0].sheet, 'DiemSo');
    assert.strictEqual(row[3], 4200);
    assert.strictEqual(row[7], 50, 'độ chính xác 150/300 = 50%');
    assert.strictEqual(row[11], '', 'không cảnh báo');
    assert.strictEqual(row[12], 'Có', 'token hợp lệ');
  });

  await t('score: token giả -> Xác thực = Không', async () => {
    appended = [];
    await run(score, mockReq('POST', { ten: 'Ngọc Anh', sdt: '0912345678', diem: 100, tao: 8,
      dao: 0, giay: 30, hits: 5, shots: 9, combo: 2, token: 'abc.def', luc: 1 }));
    assert.strictEqual(appended[0].rows[0][12], 'Không');
  });

  await t('score: điểm vô lý vẫn ghi nhưng bị đánh dấu cảnh báo', async () => {
    appended = [];
    const r = await run(score, mockReq('POST', { ten: 'Minh', sdt: '0987654321', diem: 999999,
      tao: 8, dao: 0, giay: 10, hits: 2, shots: 1, combo: 5, luc: 2 }));
    assert.ok(r.json().ok, 'vẫn nhận');
    const warn = appended[0].rows[0][11];
    assert.ok(/điểm cao bất thường/.test(warn), warn);
    assert.ok(/số phát trúng/.test(warn), warn);
  });

  await t('score: từ chối số liệu không phải số', async () => {
    const r = await run(score, mockReq('POST', { ten: 'Minh', sdt: '0987654321', diem: 'nhiều',
      tao: 1, dao: 1, giay: 1, hits: 1, shots: 1, combo: 1 }));
    assert.strictEqual(r.json().error, 'so_lieu');
  });

  await t('leaderboard: không trả về số điện thoại dưới bất kỳ dạng nào', async () => {
    const r = await run(lb, mockReq('GET', null, '/api/leaderboard?n=4'));
    const j = r.json(), raw = JSON.stringify(j);
    assert.strictEqual(j.top.length, 4);
    assert.strictEqual(j.top[0].sdt, undefined, 'không còn trường sdt');
    assert.ok(!raw.includes('0912345678'), 'số đầy đủ không được lọt ra');
    assert.ok(!raw.includes('0912'), 'kể cả bốn số đầu cũng không');
    assert.ok(!raw.includes('•'), 'không còn dạng che 0912•••678');
    assert.ok(j.top[0].diem > j.top[1].diem, 'phải sắp giảm dần');
  });

  await t('leaderboard: mã ẩn danh ổn định và không suy ngược ra số', async () => {
    const r = await run(lb, mockReq('GET', null, '/api/leaderboard?n=4'));
    const j = r.json();
    assert.ok(/^[0-9a-f]{10}$/.test(j.top[0].id), 'id phải là băm hex');
    assert.notStrictEqual(j.top[0].id, j.top[1].id, 'hai số khác nhau cho id khác nhau');
    assert.strictEqual(j.top[0].id, L.idChoi('0912345678'), 'cùng số thì cùng id, để tự nhận ra mình');
    assert.ok(!Buffer.from(j.top[0].id, 'hex').toString().includes('0912'), 'không chứa số gốc');
  });

  await t('leaderboard: ảnh chỉ cho 3 hạng đầu, loại data URL giả', async () => {
    const r = await run(lb, mockReq('GET', null, '/api/leaderboard?n=4'));
    const j = r.json();
    assert.ok(j.top[0].anh && j.top[0].anh.startsWith('data:image/jpeg'), 'hạng 1 có ảnh');
    assert.strictEqual(j.top[1].anh, undefined, 'javascript: phải bị loại');
    assert.strictEqual(j.top[2].anh, undefined, 'hạng 3 không gửi ảnh thì bỏ trống');
    assert.strictEqual(j.top[3].anh, undefined, 'hạng 4 không được kèm ảnh');
  });

  await t('photo: lưu ảnh của người lọt top', async () => {
    appended = [];
    const token = L.signToken('Ngọc Anh', '0912345678');
    const r = await run(photo, mockReq('POST', { ten: 'Ngọc Anh', sdt: '0912345678',
      anh: JPEG, token }));
    assert.ok(r.json().ok);
    assert.strictEqual(appended[0].sheet, 'Anh');
    assert.strictEqual(appended[0].bust, 'top', 'phải xoá cache bảng xếp hạng');
    const row = appended[0].rows[0];
    assert.strictEqual(row[2], '0912345678');
    assert.ok(row[3].startsWith('data:image/jpeg'));
    assert.strictEqual(row[4], 'Có', 'token hợp lệ');
  });

  await t('photo: không gửi ảnh -> khung dùng ảnh Minh Cương', async () => {
    appended = [];
    const r = await run(photo, mockReq('POST', { ten: 'Minh', sdt: '0987654321', anh: '' }));
    assert.strictEqual(r.json().macDinh, true);
    assert.strictEqual(appended[0].rows[0][3], '(dùng ảnh Minh Cương)');
  });

  await t('photo: từ chối data URL không phải ảnh', async () => {
    const r = await run(photo, mockReq('POST', { ten: 'Minh', sdt: '0987654321',
      anh: 'data:text/html;base64,PHNjcmlwdD4=' }));
    assert.strictEqual(r.statusCode, 400);
    assert.strictEqual(r.json().error, 'anh_khong_hop_le');
  });

  await t('photo: từ chối ảnh quá lớn', async () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(61000);
    const r = await run(photo, mockReq('POST', { ten: 'Minh', sdt: '0987654321', anh: big }));
    assert.strictEqual(r.statusCode, 413);
    assert.strictEqual(r.json().error, 'anh_qua_lon');
  });

  await t('photo: chặn ở dưới trần 50.000 ký tự của một ô Google Sheets', async () => {
    /* Trên 50.000 là Sheets cắt cụt âm thầm, ảnh lưu xuống hỏng mà không báo gì. */
    const sat = 'data:image/jpeg;base64,' + 'A'.repeat(49500);
    const r = await run(photo, mockReq('POST', { ten: 'Minh', sdt: '0987654321', anh: sat }));
    assert.strictEqual(r.statusCode, 413, 'ảnh 49.5k vẫn phải bị chặn');
    const vua = 'data:image/jpeg;base64,' + 'A'.repeat(40000);
    const r2 = await run(photo, mockReq('POST', { ten: 'Minh', sdt: '0987654321', anh: vua }));
    assert.ok(r2.json().ok, 'ảnh 40k thì nhận');
  });

  await t('id ẩn danh: số mất số 0 đầu vẫn ra cùng một mã', async () => {
    /* Sheets cắt số 0 đầu, nên dòng cũ trong sheet là 912345678 còn trình duyệt
       gửi lên 0912345678. Hai bên phải ra cùng id, nếu không người chơi không
       bao giờ thấy dòng của mình được tô đậm. */
    assert.strictEqual(L.idChoi('0912345678'), L.idChoi('912345678'));
    assert.strictEqual(L.idChoi('0912345678'), L.idChoi(912345678));
    assert.notStrictEqual(L.idChoi('0912345678'), L.idChoi('0987654321'));
    assert.strictEqual(L.chuanSdt('0912345678'), '912345678');
  });

  await t('health: báo đã nối Sheets', async () => {
    const r = await run(health, mockReq('GET', null, '/api/health'));
    const j = r.json();
    assert.strictEqual(j.sheets, true);
    assert.strictEqual(j.thieu, undefined, 'đủ biến thì không liệt kê gì');
  });

  await t('health: chỉ ra đúng biến môi trường đang thiếu', async () => {
    const url = process.env.GAS_URL, sec = process.env.GAS_SECRET;
    delete process.env.GAS_SECRET;
    let j = (await run(health, mockReq('GET', null, '/api/health'))).json();
    assert.strictEqual(j.error, 'chua_cau_hinh');
    assert.deepStrictEqual(j.thieu, ['GAS_SECRET'], 'phải nêu đúng biến thiếu');
    assert.ok(/Redeploy/i.test(j.mach), 'phải nhắc redeploy');

    delete process.env.GAS_URL;
    j = (await run(health, mockReq('GET', null, '/api/health'))).json();
    assert.deepStrictEqual(j.thieu, ['GAS_URL', 'GAS_SECRET']);

    process.env.GAS_URL = url; process.env.GAS_SECRET = sec;
  });

  await t('health: GAS_SECRET sai -> mách đúng chỗ', async () => {
    const sec = process.env.GAS_SECRET;
    process.env.GAS_SECRET = 'SAI-ROI';
    const j = (await run(health, mockReq('GET', null, '/api/health'))).json();
    assert.strictEqual(j.sheets, false);
    assert.strictEqual(j.error, 'unauthorized');
    assert.ok(/GAS_SECRET/.test(j.mach), j.mach);
    process.env.GAS_SECRET = sec;
  });

  await t('health: GAS_URL không phải link /exec -> mách đúng chỗ', async () => {
    const url = process.env.GAS_URL;
    process.env.GAS_URL = 'https://docs.google.com/spreadsheets/d/abc/edit';
    const j = (await run(health, mockReq('GET', null, '/api/health'))).json();
    assert.strictEqual(j.sheets, false);
    assert.ok(/\/exec/.test(j.mach), j.mach);
    process.env.GAS_URL = url;
  });

  await t('lỗi Apps Script -> 502, không làm sập API', async () => {
    failNext = true;
    const r = await run(score, mockReq('POST', { ten: 'Minh', sdt: '0987654321', diem: 10,
      tao: 1, dao: 0, giay: 10, hits: 1, shots: 1, combo: 1, luc: 3 }));
    assert.strictEqual(r.statusCode, 502);
    assert.strictEqual(r.json().ok, false);
  });

  await t('giới hạn 3 lượt: register trả về số lượt còn lại', async () => {
    luot = {}; appended = [];
    const r = await run(reg, mockReq('POST', { ten: 'Người Mới', sdt: '0901112223', dongY: true }));
    const j = r.json();
    assert.ok(j.ok, 'số mới phải vào được');
    assert.strictEqual(j.conLuot, 3, 'chưa chơi lần nào thì còn đủ 3 lượt');
    assert.strictEqual(j.gioiHan, 3);
    assert.ok(/^[0-9a-f]{10}$/.test(j.id), 'trả kèm id ẩn danh');
  });

  await t('giới hạn 3 lượt: lượt 1-3 ghi được, mỗi lượt trừ một', async () => {
    luot = {}; appended = [];
    const sdt = '0901112224';
    const token = L.signToken('Ba Lượt', sdt);
    for (let i = 1; i <= 3; i++) {
      const r = await run(score, mockReq('POST', { ten: 'Ba Lượt', sdt, diem: 100 * i, tao: 2,
        dao: 2, giay: 90, hits: 10, shots: 30, combo: 3, ketThuc: 'het_tao', luc: i, token }));
      const j = r.json();
      assert.ok(j.ok, 'lượt ' + i + ' phải ghi được');
      assert.strictEqual(j.conLuot, 3 - i, 'sau lượt ' + i + ' còn ' + (3 - i));
    }
    assert.strictEqual(appended.length, 3, 'đúng 3 dòng vào DiemSo');
  });

  await t('giới hạn 3 lượt: lượt thứ 4 bị từ chối và KHÔNG ghi vào Sheet', async () => {
    const sdt = '0901112224';          // nối tiếp bài trên, đã đủ 3 lượt
    appended = [];
    const r = await run(score, mockReq('POST', { ten: 'Ba Lượt', sdt, diem: 99999, tao: 8,
      dao: 4, giay: 240, hits: 90, shots: 200, combo: 5, ketThuc: 've_dich', luc: 4 }));
    const j = r.json();
    assert.strictEqual(j.ok, false);
    assert.strictEqual(j.error, 'het_luot');
    assert.strictEqual(j.conLuot, 0);
    assert.strictEqual(appended.length, 0, 'không được ghi thêm dòng nào');
  });

  await t('giới hạn 3 lượt: hết lượt thì register cũng chặn, không ghi NguoiChoi', async () => {
    appended = [];
    const r = await run(reg, mockReq('POST', { ten: 'Ba Lượt', sdt: '0901112224', dongY: true }));
    const j = r.json();
    assert.strictEqual(j.ok, false);
    assert.strictEqual(j.error, 'het_luot');
    assert.strictEqual(j.daChoi, 3);
    assert.strictEqual(appended.length, 0, 'không ghi dòng đăng ký nào nữa');
    assert.strictEqual(j.token, undefined, 'không phát token cho người hết lượt');
  });

  await t('giới hạn 3 lượt: số khác không bị ảnh hưởng', async () => {
    appended = [];
    const r = await run(score, mockReq('POST', { ten: 'Người Khác', sdt: '0901112225', diem: 500,
      tao: 1, dao: 1, giay: 60, hits: 5, shots: 20, combo: 2, ketThuc: 'het_tao', luc: 9 }));
    assert.ok(r.json().ok, 'số khác vẫn chơi bình thường');
    assert.strictEqual(r.json().conLuot, 2);
  });

  await t('register: rate limit theo IP', async () => {
    let limited = false;
    for (let i = 0; i < 24; i++) {
      const req = mockReq('POST', { ten: 'Ngọc Anh', sdt: '0912345678', dongY: true });
      req.headers['x-forwarded-for'] = '198.51.100.7';
      const r = await run(reg, req);
      if (r.statusCode === 429) { limited = true; break; }
    }
    assert.ok(limited, 'phải chặn sau ~20 lần/phút');
  });

  console.log('\n' + pass + ' ok, ' + fail + ' fail\n');
  gas.close();
  process.exit(fail ? 1 : 0);
});
