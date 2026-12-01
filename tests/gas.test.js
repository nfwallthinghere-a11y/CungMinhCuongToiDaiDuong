'use strict';
/* Test gas/Code.gs bằng một bộ Apps Script giả. Chạy: node tests/gas.test.js
   Bắt các lỗi chỉ lộ ra khi chạy thật trên Google, ví dụ bảng xếp hạng lấy từ
   cache thì mất ảnh. */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ANH1 = 'data:image/jpeg;base64,' + 'A'.repeat(200);
const ANH2 = 'data:image/jpeg;base64,' + 'B'.repeat(200);

function moiTruong(tabs) {
  const store = {};                       // CacheService
  const sheets = {};
  for (const ten in tabs) sheets[ten] = tabs[ten].map(r => r.slice());

  const dinhDangCot = {};
  function tab(ten) {
    if (!sheets[ten]) return null;
    const rows = sheets[ten];
    const dinhDang = dinhDangCot[ten] || (dinhDangCot[ten] = {});
    const api = {
      getLastRow: () => rows.length,
      getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
      getMaxRows: () => Math.max(rows.length, 1000),
      setFrozenRows() {},
      getRange(r, c, nr, nc) {
        nr = nr || 1; nc = nc || 1;
        const rng = {
          getValues() {
            const out = [];
            for (let i = 0; i < nr; i++) {
              const src = rows[r - 1 + i] || [];
              const line = [];
              for (let j = 0; j < nc; j++) line.push(src[c - 1 + j] === undefined ? '' : src[c - 1 + j]);
              out.push(line);
            }
            return out;
          },
          getValue() { return (rows[r - 1] || [])[c - 1] || ''; },
          setValues(v) {
            for (let i = 0; i < v.length; i++) {
              while (rows.length < r - 1 + i + 1) rows.push([]);
              for (let j = 0; j < v[i].length; j++) rows[r - 1 + i][c - 1 + j] = v[i][j];
            }
            return rng;
          },
          setFontWeight() { return rng; },
          setNumberFormat(f) { dinhDang[c] = f; return rng; },
          clearContent() {
            for (let j = 0; j < nc; j++) if (rows[r - 1]) rows[r - 1][c - 1 + j] = '';
          },
        };
        return rng;
      },
    };
    return api;
  }

  const ss = {
    getSheetByName: ten => tab(ten),
    insertSheet(ten) { sheets[ten] = []; return tab(ten); },
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    CacheService: {
      getScriptCache: () => ({
        get: k => (k in store ? store[k] : null),
        put: (k, v) => { store[k] = String(v); },
        remove: k => { delete store[k]; },
      }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'S3CRET' }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: t => ({ _t: t, setMimeType() { return this; }, getContent() { return this._t; } }),
    },
    Logger: { log() {} },
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'gas', 'Code.gs'), 'utf8'), ctx);
  ctx.__sheets = sheets;
  ctx.__dinhDang = dinhDangCot;
  ctx.__store = store;
  ctx.goi = payload => JSON.parse(
    ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: 'S3CRET' }, payload)) } })._t);
  return ctx;
}

const HEAD_DIEM = ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Điểm', 'Táo còn', 'Vòng đã qua',
  'Số giây', 'Độ chính xác (%)', 'Combo', 'Mòng hạ', 'Kết thúc', 'Cảnh báo', 'Xác thực', 'IP (băm)'];
const HEAD_ANH = ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Ảnh', 'Xác thực', 'IP (băm)'];
const HEAD_NC = ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Đồng ý liên hệ', 'IP (băm)', 'Trình duyệt'];

function diem(ten, sdt, d, vong) {
  return ['2026-12-01 10:00:00', ten, sdt, d, 3, vong || 2, 120, 40, 3, 20, 'Hết táo', '', 'Có', 'abc'];
}

let pass = 0, fail = 0;
function T(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
console.log('\nCướp Biển Giữ Táo — gas/Code.gs\n');

T('top: sắp giảm dần, mỗi số chỉ một dòng với điểm cao nhất', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM,
    diem('Anh', '0911', 100), diem('Anh', '0911', 900), diem('Bình', '0922', 500)] });
  const r = E.goi({ action: 'top', n: 20 });
  assert.strictEqual(r.top.length, 2);
  assert.strictEqual(r.top[0].sdt, '911', 'trả về dạng chuẩn, đã bỏ số 0 đầu');
  assert.strictEqual(r.top[0].diem, 900, 'lấy điểm cao nhất, không phải dòng cuối');
  assert.strictEqual(r.top[1].diem, 500);
});

T('top: gắn ảnh cho 3 hạng đầu', () => {
  const E = moiTruong({
    DiemSo: [HEAD_DIEM, diem('Anh', '0911', 900), diem('Bình', '0922', 500)],
    Anh: [HEAD_ANH, ['t', 'Anh', '0911', ANH1, 'Có', 'x']],
  });
  const r = E.goi({ action: 'top', n: 20 });
  assert.strictEqual(r.top[0].anh, ANH1);
  assert.strictEqual(r.top[1].anh, undefined, 'ai không gửi ảnh thì bỏ trống');
});

T('top: lấy từ cache VẪN phải có ảnh — đây là lỗi đã từng lọt', () => {
  const E = moiTruong({
    DiemSo: [HEAD_DIEM, diem('Anh', '0911', 900)],
    Anh: [HEAD_ANH, ['t', 'Anh', '0911', ANH1, 'Có', 'x']],
  });
  const lan1 = E.goi({ action: 'top', n: 20 });
  assert.strictEqual(lan1.anh || lan1.top[0].anh, ANH1, 'lần đầu phải có ảnh');
  assert.ok(E.__store['cbgt-top'], 'đã cache bảng điểm');
  assert.ok(!E.__store['cbgt-top'].includes(ANH1), 'cache không ôm theo ảnh cho nhẹ');
  const lan2 = E.goi({ action: 'top', n: 20 });
  assert.strictEqual(lan2.top[0].anh, ANH1,
    'lần hai lấy từ cache mà mất ảnh thì bảng xếp hạng sẽ trống ảnh suốt 60 giây');
});

T('top: ảnh mới nhất của một số sẽ thắng ảnh cũ', () => {
  const E = moiTruong({
    DiemSo: [HEAD_DIEM, diem('Anh', '0911', 900)],
    Anh: [HEAD_ANH, ['t', 'Anh', '0911', ANH1, 'Có', 'x'], ['t', 'Anh', '0911', ANH2, 'Có', 'x']],
  });
  assert.strictEqual(E.goi({ action: 'top', n: 20 }).top[0].anh, ANH2);
});

T('lưu ảnh xong là bảng xếp hạng thấy ngay, không phải chờ cache hết hạn', () => {
  const E = moiTruong({
    DiemSo: [HEAD_DIEM, diem('Anh', '0911', 900)],
    Anh: [HEAD_ANH],
  });
  assert.strictEqual(E.goi({ action: 'top', n: 20 }).top[0].anh, undefined, 'chưa có ảnh');
  E.goi({ action: 'append', sheet: 'Anh', header: HEAD_ANH,
    rows: [['t', 'Anh', '0911', ANH1, 'Có', 'x']], bust: 'top' });
  assert.strictEqual(E.goi({ action: 'top', n: 20 }).top[0].anh, ANH1, 'phải thấy ngay lượt sau');
});

/* ---- Sheets cắt mất số 0 đầu của số điện thoại ----
   "0912345678" bị Sheets coi là số nên lưu thành 912345678. Nếu đối chiếu theo
   chuỗi thô thì đếm lượt ra 0 và dò ảnh trượt hết — giới hạn 3 lượt âm thầm vô hiệu. */

T('số 0 đầu bị Sheets cắt: đếm lượt vẫn đúng', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM,
    diem('Anh', 912345678, 100),      // dòng cũ: Sheets đã nuốt số 0, lưu dạng số
    diem('Anh', 912345678, 200),
    diem('Anh', '0912345678', 300)] });  // dòng mới: lưu dạng chữ, còn số 0
  assert.strictEqual(E.goi({ action: 'luot', sdt: '0912345678' }).daChoi, 3,
    'phải gộp cả dòng cũ lẫn dòng mới');
  const r = E.goi({ action: 'append', sheet: 'DiemSo', header: HEAD_DIEM,
    rows: [diem('Anh', '0912345678', 999)],
    gioiHan: { sheet: 'DiemSo', cot: 'SĐT Zalo', giaTri: '0912345678', max: 3 } });
  assert.strictEqual(r.boQua, true, 'đủ 3 lượt thì phải chặn, không được ghi tiếp');
  assert.strictEqual(E.__sheets.DiemSo.length, 4);
});

T('số 0 đầu bị cắt: một người không bị tách thành hai dòng xếp hạng', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM,
    diem('Anh', 912345678, 500), diem('Anh', '0912345678', 900)] });
  const r = E.goi({ action: 'top', n: 20 });
  assert.strictEqual(r.top.length, 1, 'cùng một người, một dòng');
  assert.strictEqual(r.top[0].diem, 900);
});

T('số 0 đầu bị cắt: ảnh lưu dạng nào cũng dò ra', () => {
  const E = moiTruong({
    DiemSo: [HEAD_DIEM, diem('Anh', '0912345678', 900)],
    Anh: [HEAD_ANH, ['t', 'Anh', 912345678, ANH1, 'Có', 'x']],   // ảnh lưu dòng cũ
  });
  assert.strictEqual(E.goi({ action: 'top', n: 20 }).top[0].anh, ANH1);
});

T('cột SĐT được ép về định dạng văn bản khi tạo tab', () => {
  const E = moiTruong({});
  E.setup();
  assert.strictEqual(E.__dinhDang.DiemSo[3], '@', 'cột SĐT Zalo của DiemSo phải là chữ');
  assert.strictEqual(E.__dinhDang.NguoiChoi[3], '@');
  assert.strictEqual(E.__dinhDang.Anh[3], '@');
});

T('setup chạy lại trên tab cũ cũng ép định dạng cột SĐT', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM.slice()] });
  E.setup();
  assert.strictEqual(E.__dinhDang.DiemSo[3], '@');
});

T('giới hạn lượt: quá số lần thì không ghi thêm dòng nào', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM,
    diem('Anh', '0911', 100), diem('Anh', '0911', 200), diem('Anh', '0911', 300)] });
  const r = E.goi({ action: 'append', sheet: 'DiemSo', header: HEAD_DIEM,
    rows: [diem('Anh', '0911', 9999)],
    gioiHan: { sheet: 'DiemSo', cot: 'SĐT Zalo', giaTri: '0911', max: 3 } });
  assert.strictEqual(r.boQua, true);
  assert.strictEqual(r.daChoi, 3);
  assert.strictEqual(E.__sheets.DiemSo.length, 4, 'vẫn 1 header + 3 dòng, không ghi thêm');
});

T('giới hạn lượt: chưa đủ thì ghi và trả về số lượt đã dùng', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM, diem('Anh', '0911', 100)] });
  const r = E.goi({ action: 'append', sheet: 'DiemSo', header: HEAD_DIEM,
    rows: [diem('Anh', '0911', 200)],
    gioiHan: { sheet: 'DiemSo', cot: 'SĐT Zalo', giaTri: '0911', max: 3 } });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.boQua, undefined);
  assert.strictEqual(r.daChoi, 2);
  assert.strictEqual(E.__sheets.DiemSo.length, 3);
});

T('giới hạn lượt: đếm theo số điện thoại, số khác không bị tính chung', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM,
    diem('Anh', '0911', 100), diem('Anh', '0911', 200), diem('Anh', '0911', 300)] });
  const r = E.goi({ action: 'append', sheet: 'DiemSo', header: HEAD_DIEM,
    rows: [diem('Bình', '0922', 50)],
    gioiHan: { sheet: 'DiemSo', cot: 'SĐT Zalo', giaTri: '0922', max: 3 } });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.daChoi, 1);
});

T('đăng ký: đếm ở DiemSo nhưng ghi sang NguoiChoi', () => {
  const E = moiTruong({
    DiemSo: [HEAD_DIEM, diem('Anh', '0911', 100)],
    NguoiChoi: [HEAD_NC],
  });
  const r = E.goi({ action: 'append', sheet: 'NguoiChoi', header: HEAD_NC,
    rows: [['t', 'Anh', '0911', 'Có', 'x', 'ua']],
    gioiHan: { sheet: 'DiemSo', cot: 'SĐT Zalo', giaTri: '0911', max: 3 } });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.daChoi, 1, 'ghi NguoiChoi không được làm tăng số lượt chơi');
  assert.strictEqual(E.__sheets.NguoiChoi.length, 2);
});

T('action luot: trả về đúng số lượt đã chơi', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM,
    diem('Anh', '0911', 100), diem('Anh', '0911', 200)] });
  assert.strictEqual(E.goi({ action: 'luot', sdt: '0911' }).daChoi, 2);
  assert.strictEqual(E.goi({ action: 'luot', sdt: '0999' }).daChoi, 0);
});

T('sai khoá bí mật thì từ chối', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM] });
  const r = JSON.parse(E.doPost({ postData: { contents:
    JSON.stringify({ secret: 'sai', action: 'ping' }) } })._t);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'unauthorized');
});

T('setup: sửa lại header cũ, xoá cột thừa, giữ nguyên dữ liệu bên dưới', () => {
  const cu = ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Link Zalo', 'Đồng ý liên hệ', 'IP (băm)', 'Trình duyệt'];
  const E = moiTruong({ NguoiChoi: [cu, ['t', 'Anh', '0911', 'https://zalo.me/0911', 'Có', 'x', 'ua']] });
  E.setup();
  const h = E.__sheets.NguoiChoi[0];
  assert.deepStrictEqual(h.slice(0, 6), HEAD_NC, 'header mới đúng');
  assert.ok(!h[6], 'cột thứ 7 thừa phải bị xoá');
  assert.strictEqual(E.__sheets.NguoiChoi.length, 2, 'không đụng vào dữ liệu');
  assert.strictEqual(E.__sheets.NguoiChoi[1][1], 'Anh');
});

T('setup: header đã đúng thì không đổi gì', () => {
  const E = moiTruong({ NguoiChoi: [HEAD_NC.slice()] });
  const kq = E.setup();
  assert.ok(/NguoiChoi: header đã đúng/.test(kq), kq);
});

T('append: chặn tên tab lạ', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM] });
  const r = E.goi({ action: 'append', sheet: 'Sheet 1; DROP', header: HEAD_DIEM, rows: [[1]] });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, 'bad_sheet');
});

T('dedupe: gửi lại cùng một lượt thì không ghi hai dòng', () => {
  const E = moiTruong({ DiemSo: [HEAD_DIEM] });
  const body = { action: 'append', sheet: 'DiemSo', header: HEAD_DIEM,
    rows: [diem('Anh', '0911', 500)], dedupeKey: 'sc-0911-123' };
  E.goi(body);
  const r2 = E.goi(body);
  assert.strictEqual(r2.dup, true);
  assert.strictEqual(E.__sheets.DiemSo.length, 2, 'chỉ một dòng');
});

console.log('\n' + pass + ' ok, ' + fail + ' fail\n');
process.exit(fail ? 1 : 0);
