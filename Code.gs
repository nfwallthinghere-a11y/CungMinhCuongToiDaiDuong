/**
 * Cướp Biển Giữ Táo — ghi người chơi & điểm vào Google Sheets (Apps Script web app).
 *
 * Cài một lần:
 *  1. Tạo Google Sheet mới. Tiện ích mở rộng › Apps Script. Dán file này thay Code.gs.
 *  2. Cài đặt dự án › Thuộc tính tập lệnh: thêm SECRET = một chuỗi ngẫu nhiên dài.
 *  3. Triển khai › Bản triển khai mới › Ứng dụng web.
 *     Thực thi với tư cách: Tôi. Ai có quyền truy cập: Bất kỳ ai. Chép URL /exec.
 *  4. Trên Vercel: GAS_URL = URL đó, GAS_SECRET = đúng chuỗi SECRET. Redeploy.
 *
 * Sheet là dữ liệu cá nhân (tên + số Zalo): đừng bật chia sẻ công khai cho Sheet này.
 */

function doPost(e) {
  try {
    var p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var secret = props.getProperty('SECRET');
    if (!secret || p.secret !== secret) return out_({ ok: false, error: 'unauthorized' });

    if (p.action === 'ping') return out_({ ok: true });
    if (p.action === 'top')  return out_(top_(p));
    if (p.action === 'luot') return out_({ ok: true, daChoi: demLuot_('DiemSo', 'SĐT Zalo', p.sdt) });
    if (p.action !== 'append') return out_({ ok: false, error: 'bad_action' });

    if (!/^[A-Za-z]{2,20}$/.test(String(p.sheet || ''))) return out_({ ok: false, error: 'bad_sheet' });
    if (!Array.isArray(p.header) || !Array.isArray(p.rows) || !p.rows.length)
      return out_({ ok: false, error: 'bad_rows' });

    var cache = CacheService.getScriptCache();
    var daTrung = !!(p.dedupeKey && cache.get(p.dedupeKey));

    var width = p.header.length;
    var rows = p.rows.map(function (r) {
      var a = (r || []).slice(0, width);
      while (a.length < width) a.push('');
      return a;
    });

    /* Đếm lượt và ghi trong cùng một lock, nếu không hai máy gửi cùng lúc
       có thể cùng thấy "còn lượt" rồi cùng ghi, thành ra vượt giới hạn. */
    var g = p.gioiHan, daChoi = null, boQua = false;
    var lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      if (g && g.sheet) {
        daChoi = demLuot_(g.sheet, g.cot, g.giaTri);
        if (g.max && daChoi >= g.max) boQua = true;
      }
      if (!boQua && !daTrung) {
        var sh = sheet_(p.sheet, p.header);
        sh.getRange(sh.getLastRow() + 1, 1, rows.length, width).setValues(rows);
        if (daChoi !== null && p.sheet === g.sheet) daChoi++;
      }
    } finally {
      lock.releaseLock();
    }

    if (boQua) return out_({ ok: true, boQua: true, daChoi: daChoi });
    if (daTrung) return out_({ ok: true, dup: true, daChoi: daChoi });

    if (p.dedupeKey) cache.put(p.dedupeKey, '1', 21600);        // 6 giờ
    if (p.bust === 'top') cache.remove('cbgt-top');            // bảng xếp hạng đổi
    if (p.sheet === 'Anh' && rows[0] && rows[0][2]) cache.remove('anh:' + chuanSdt_(rows[0][2]));
    return out_({ ok: true, n: rows.length, daChoi: daChoi });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err).slice(0, 200) });
  }
}

function doGet() {
  return out_({ ok: true, service: 'cbgt-logger' });
}

/* Điểm cao nhất của mỗi số điện thoại, sắp giảm dần. Cache 60 giây để đỡ quota.
   Cache CHỈ chứa bảng điểm, không chứa ảnh (ảnh nặng, lại có cache riêng mỗi số).
   Vì vậy cả hai đường — lấy từ cache và tính mới — đều phải đi qua withPhotos_,
   nếu không thì trong 60 giây cache còn hiệu lực, bảng xếp hạng sẽ không có ảnh nào. */
function top_(p) {
  var n = Math.min(Math.max(parseInt(p.n, 10) || 20, 1), 50);
  var cache = CacheService.getScriptCache();
  var hit = cache.get('cbgt-top');
  if (hit) {
    try { return { ok: true, top: withPhotos_(JSON.parse(hit).slice(0, n)) }; }
    catch (e) { /* tính lại */ }
  }
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('DiemSo');
  if (!sh || sh.getLastRow() < 2) return { ok: true, top: [] };

  var vals = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var head = vals[0].map(function (h) { return String(h).trim(); });
  var cTen = head.indexOf('Họ tên'), cSdt = head.indexOf('SĐT Zalo');
  var cDiem = head.indexOf('Điểm'), cDao = head.indexOf('Vòng đã qua');
  if (cTen < 0 || cSdt < 0 || cDiem < 0) return { ok: false, error: 'thieu_cot' };

  /* Gom theo dạng chuẩn: cùng một người mà có dòng cũ (mất số 0) lẫn dòng mới
     thì vẫn chỉ là một dòng trên bảng xếp hạng, không bị tách đôi. */
  var best = {};
  for (var i = 1; i < vals.length; i++) {
    var r = vals[i];
    var sdt = chuanSdt_(r[cSdt]);
    if (!sdt) continue;
    var diem = Number(r[cDiem]) || 0;
    if (!best[sdt] || diem > best[sdt].diem) {
      best[sdt] = { ten: String(r[cTen] || '').trim(), sdt: sdt, diem: diem,
                    dao: cDao >= 0 ? (Number(r[cDao]) || 0) : 0 };
    }
  }
  var list = Object.keys(best).map(function (k) { return best[k]; })
    .sort(function (a, b) { return b.diem - a.diem; }).slice(0, 50);

  cache.put('cbgt-top', JSON.stringify(list), 60);
  return { ok: true, top: withPhotos_(list.slice(0, n)) };
}

/* Gắn ảnh đại diện cho 3 người đứng đầu.
   Ảnh KHÔNG nằm trong cache bảng xếp hạng vì mỗi ảnh ~30 KB, dễ vượt trần
   100 KB của CacheService; mỗi ảnh được cache riêng theo số điện thoại. */
function withPhotos_(list) {
  var top3 = list.slice(0, 3);
  if (!top3.length) return list;
  var cache = CacheService.getScriptCache();
  var need = [], have = {};
  top3.forEach(function (r) {
    var k = chuanSdt_(r.sdt);
    var v = cache.get('anh:' + k);
    if (v === null) need.push(k); else if (v) have[k] = v;
  });
  if (need.length) {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Anh');
    if (sh && sh.getLastRow() > 1) {
      var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
      var cS = head.indexOf('SĐT Zalo') + 1, cI = head.indexOf('Ảnh') + 1;
      if (cS > 0 && cI > 0) {
        var rows = sh.getLastRow() - 1;
        var sdts = sh.getRange(2, cS, rows, 1).getValues();   // chỉ đọc cột số, nhẹ
        for (var i = rows - 1; i >= 0; i--) {                 // quét ngược: ảnh mới nhất thắng
          var sd = chuanSdt_(sdts[i][0]);
          if (need.indexOf(sd) >= 0 && !(sd in have)) {
            var im = String(sh.getRange(i + 2, cI).getValue() || '');
            have[sd] = (im.indexOf('data:image/') === 0) ? im : '';
          }
        }
      }
    }
    need.forEach(function (sd) { cache.put('anh:' + sd, have[sd] || '', 120); });
  }
  top3.forEach(function (r) { var k = chuanSdt_(r.sdt); if (have[k]) r.anh = have[k]; });
  return list;
}

/* Dạng chuẩn để đối chiếu số điện thoại.
   Sheets coi "0912345678" là số nên cắt mất số 0 đầu, dòng cũ thành "912345678".
   Bỏ ký tự không phải chữ số và bỏ số 0 đầu thì dòng cũ và dòng mới gặp nhau. */
function chuanSdt_(v) {
  return String(v == null ? '' : v).replace(/[^0-9]/g, '').replace(/^0+/, '');
}

/* Đếm số dòng của một số điện thoại trong một tab — dùng để giới hạn số lượt chơi. */
function demLuot_(sheet, cot, giaTri) {
  var g = chuanSdt_(giaTri);
  if (!g) return 0;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheet);
  if (!sh || sh.getLastRow() < 2) return 0;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(function (v) { return String(v).trim(); });
  var c = head.indexOf(cot) + 1;
  if (c < 1) return 0;
  var vals = sh.getRange(2, c, sh.getLastRow() - 1, 1).getValues();
  var n = 0;
  for (var i = 0; i < vals.length; i++) if (chuanSdt_(vals[i][0]) === g) n++;
  return n;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
    sh.setFrozenRows(1);
    cotSdtLaChu_(sh, header);
  }
  return sh;
}

/* Ép cột SĐT về định dạng văn bản. Không làm thế thì Sheets coi "0912345678" là số
   và cắt mất số 0 đầu — ban tổ chức chép số đó sang Zalo sẽ ra số sai. */
function cotSdtLaChu_(sh, header) {
  var c = header.indexOf('SĐT Zalo') + 1;
  if (c < 1) return;
  try { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'); } catch (e) {}
}

/* Chạy một lần trong editor để tạo sẵn ba tab và cấp quyền.
   Chạy lại được bất cứ lúc nào: tab nào đã có mà header lệch thì được sửa lại dòng 1
   cho khớp — cần thiết sau mỗi lần đổi cột, nếu không dữ liệu mới sẽ ghi lệch cột.
   Chỉ sửa dòng tiêu đề, không đụng tới dữ liệu bên dưới. */
function setup() {
  var dinh = [
    suaHeader_('NguoiChoi', ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Đồng ý liên hệ',
                             'IP (băm)', 'Trình duyệt']),
    suaHeader_('DiemSo', ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Điểm', 'Táo còn', 'Vòng đã qua',
                          'Số giây', 'Độ chính xác (%)', 'Combo', 'Mòng hạ', 'Kết thúc',
                          'Cảnh báo', 'Xác thực', 'IP (băm)']),
    suaHeader_('Anh', ['Thời gian', 'Họ tên', 'SĐT Zalo', 'Ảnh', 'Xác thực', 'IP (băm)']),
  ];
  Logger.log(dinh.join('\n'));
  return dinh.join('\n');
}

function suaHeader_(name, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var truoc = ss.getSheetByName(name);
  var sh = sheet_(name, header);
  cotSdtLaChu_(sh, header);
  if (!truoc) return name + ': đã tạo mới.';

  var rong = Math.max(sh.getLastColumn(), header.length);
  var cu = sh.getRange(1, 1, 1, rong).getValues()[0].map(function (v) { return String(v).trim(); });
  var khop = header.every(function (h, i) { return cu[i] === h; }) &&
             cu.slice(header.length).every(function (v) { return v === ''; });
  if (khop) return name + ': header đã đúng, không đổi gì.';

  if (rong > header.length) sh.getRange(1, header.length + 1, 1, rong - header.length).clearContent();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  sh.setFrozenRows(1);
  cotSdtLaChu_(sh, header);
  var soDong = Math.max(0, sh.getLastRow() - 1);
  return name + ': đã sửa header' +
    (soDong ? ' — CHÚ Ý: tab đang có ' + soDong + ' dòng dữ liệu cũ, các dòng đó ' +
              'vẫn theo cột cũ nên cần kiểm tra lại bằng tay.' : '.');
}
