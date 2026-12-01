# Cùng Minh Cương Tiến Tới Đại Dương

Mini game *Cướp Biển Giữ Táo* cho sự kiện **Cùng Minh Cương Tiến Tới Đại Dương**.

Mini game bắn mòng biển: thuyền chở một giỏ táo đi qua hết đảo này tới đảo khác,
mòng biển lao xuống cướp táo, hết táo là hết lượt. Càng đi xa càng khó.

Một file `index.html` gồm **trang chủ + form đăng ký + game + bảng xếp hạng**.
Backend nhỏ trên Vercel (`/api`) ghi tên, số Zalo và điểm ra **Google Sheets**
qua một Google Apps Script.

## Luật chơi

| | |
|---|---|
| Giỏ táo | Bắt đầu **3 quả**, tối đa 8. Mỗi con mòng đáp xuống khoang = mất 1 quả. Hết táo là hết lượt. |
| Mòng trắng | 10 điểm |
| Mòng cướp (xám) | 20 điểm, lao thẳng xuống khoang ngay khi xuất hiện |
| Mòng béo | 25 điểm, chịu 2 phát |
| Mòng vàng | **100 điểm** — bay nhanh nhất, không trả lại táo |
| Chim đen | **−100 điểm** và mất combo — đừng bắn. Không xuất hiện trong phút đầu |
| Combo | Bắn trúng liên tiếp nhân điểm tới ×5; một phát rơi xuống biển là về ×1 |
| Qua một vòng (60 giây) | **+1 táo** (cách duy nhất có thêm táo), +150 × số vòng điểm |
| Về đích (hết vòng 4) | **+1.000 điểm**, trời quang mây tạnh, hiện kho báu |
| Giới hạn | Mỗi số Zalo chơi tối đa **3 lượt** |

## Hải trình — 4 vòng cố định, mỗi vòng 1 phút

| Vòng | Đảo | Trong game |
|---|---|---|
| 1 | **Đảo Thiên Đường** | bãi cát sáng, hàng dừa, hoa đỏ. Chưa có chim đen |
| 2 | **Vùng Đất Câm Lặng** | đá xám, cây khô, không một bóng người |
| 3 | **Vùng Nói Dối** | biển chỉ đường xiêu vẹo: "TRÁI" lại chỉ sang phải — **bắt đầu đêm bão** |
| 4 | **Đảo Kho Báu** | vỏ sò ngọc trai và quả táo — cập bến là **về đích** |

Trọn hải trình **4 phút**. Lượt chơi kết thúc khi về đích, khi hết táo, hoặc khi người chơi
bấm tạm dừng rồi *Kết thúc lượt*.

### Độ khó — lên một bậc mỗi 20 giây

`Dif = số bậc × DOC_KHO`, với một bậc = 20 giây **chơi thật** (tạm dừng thì đồng hồ đứng,
nên dừng lâu không làm game khó thêm). Trọn 4 phút là **12 bậc**. `DOC_KHO = 0.35` nên độ
khó cuối game ≈ 4,2.

Trong mỗi bậc nhịp chơi đứng yên — người chơi kịp quen tay rồi mới khó thêm. Mỗi bậc:
mòng sinh mau hơn (1,75 s → 0,98 s giữa hai con), bay nhanh hơn (≈ 83 → 150 đơn vị/giây),
và về sau có thêm mòng béo, mòng cướp.

Muốn dễ/khó hơn thì đổi `DOC_KHO` ở đầu phần script — đó là nút duy nhất cần vặn.

### Từ vòng 3 — đêm bão

Vào Vùng Nói Dối là khung cảnh đổi hẳn, trời tối dần trong khoảng 2 giây, và **giữ bão
tới hết vòng 4** cho tới lúc cập bến kho báu:

- **Đêm**: trời chuyển xanh đen, mặt trời mờ đi và **mặt trăng** hiện lên đúng chỗ đó,
  có sao nhấp nháy, mây xám, mặt nước sẫm lại, vệt lấp lánh đổi sang ánh trăng.
- **Gió bão**: mưa nặng hạt hơn, sóng lớn hơn, thuyền lắc mạnh hơn, và **gió thổi lệch
  đường đạn** theo hai nhịp giật lệch nhau nên không lần nào giống lần nào.
  Đường ngắm chấm chấm **có tính cả gió**, nên vẫn ngắm chuẩn được — chỉ là phải nhìn
  đường ngắm chứ không bắn theo thói quen.
- **Chim đen dày lên** hẳn so với lúc trời sáng.

### Chim đen

Thân đen, mắt đỏ, to hơn mòng thường một chút. Nó **bay thẳng ngang, không bao giờ bổ nhào
xuống cướp táo**, nên để yên là vô hại. **Bắn trúng là mất 100 điểm và mất combo**
(điểm không xuống dưới 0).

**Phân biệt với chim mang bom:** cả hai đều bay thẳng ngang, nên *không* được dạy người chơi
"con nào không bổ nhào thì đừng bắn" — luật đó sai từ khi có chim bom. Dấu hiệu đúng là
**màu thân**: đen thì tha, trắng ôm bom thì phải bắn.

**Phút đầu hoàn toàn không có chim đen** — người chơi có trọn vòng 1 để quen tay. Từ giây 60
trở đi tỷ lệ là `min(.24, (bão ? .12 : .05) + .015 × số bậc)`, tức thưa lúc trời sáng và
dày hơn hẳn khi vào bão.

### Về đích

Cập Đảo Kho Báu ở cuối vòng 4 là hết hải trình. Màn kết chạy khoảng 5 giây:

1. Mòng biển và đạn biến mất, hành trình dừng lại.
2. **Trời quang mây tạnh** trong ~2 giây: đêm lùi về ngày, mưa và bão tắt hẳn
   (`clear` kéo `gloom` về 0), mặt trăng nhường chỗ cho mặt trời.
3. **Kho báu hiện ra giữa màn** — ảnh vỏ sò ngọc trai với quả táo (`treasure.webp`),
   nổi bồng bềnh, có quầng sáng, 12 tia sáng xoay chậm và 16 hạt lấp lánh quanh vỏ.
4. Bảng tổng kết, rồi tới phần chọn ảnh nếu lọt top 3.

Cột *Kết thúc* trong sheet ghi **Về đích**, phân biệt với *Hết táo* và *Tự dừng*.

Trên đường tới, ảnh kho báu cũng đã nằm sẵn trên đảo và toả sáng khi thuyền lại gần.

### Độ khó thực tế

Bot ngắm đạn đạo (~32% trúng, bắn cả chim đen) **đi trọn 4 vòng trên cả năm cỡ màn hình**,
được 4.100–6.500 điểm, mất 5–9 quả táo cả lượt. Tức là về đích được, nhưng sát nút.

Người chơi thật chậm tay hơn nhiều và chỉ có 3 quả táo, nên phần lớn khách ở booth sẽ hết
táo khoảng **vòng 2–3**. Về đích là một thành tích chứ không phải mặc định — nếu muốn nhiều
người thấy màn kết hơn thì giảm `DOC_KHO`, hoặc nâng số táo đầu trong `resetRun()`.

## Giới hạn 3 lượt mỗi số Zalo

Chốt ở **máy chủ**, không phải ở trình duyệt:

- Apps Script đếm số dòng của số đó trong tab `DiemSo` **ngay trong cùng một lock** với lúc
  ghi, nên hai máy gửi cùng lúc cũng không lách qua được.
- `/api/register` đếm trước khi cho vào game. Đủ 3 lượt thì trả `het_luot`, **không phát
  token**, và không ghi thêm dòng đăng ký nào.
- `/api/score` đếm lại lần nữa trước khi ghi. Lượt thứ 4 bị từ chối và **không vào Sheet**,
  kể cả khi ai đó sửa trình duyệt để chơi tiếp.
- Trình duyệt chỉ hiển thị: nút cuối bảng ghi "Chơi lại · còn N/3 lượt", hết thì đổi thành
  lời cảm ơn.
- Mất mạng thì đếm tạm trong `localStorage` của máy đó.

Đổi con số: `GIOI_HAN_LUOT` trong `api/_lib.js` và `GIOI_HAN` trong `index.html`.

### Số 0 đầu của số điện thoại

Google Sheets coi `0912345678` là **số** nên tự cắt mất số 0 đầu, lưu xuống thành
`912345678`. Chuyện này phá hai thứ cùng lúc:

- Đếm lượt so chuỗi thô `"0912345678"` với `"912345678"` → luôn ra 0 → **giới hạn 3 lượt
  âm thầm vô hiệu**, không báo lỗi gì.
- Ban tổ chức chép số từ sheet sang Zalo sẽ ra số thiếu một chữ số.

Xử lý ở hai tầng:

1. `setup()` ép cột *SĐT Zalo* của cả ba tab về **định dạng văn bản** (`@`), nên dòng mới
   giữ nguyên số 0. **Phải chạy lại `setup()` sau khi dán code mới**, nếu không cột vẫn là
   định dạng số.
2. Mọi chỗ đối chiếu số (đếm lượt, dò ảnh, gom bảng xếp hạng, sinh mã ẩn danh) đều quy về
   dạng chuẩn `chuanSdt` — bỏ ký tự không phải chữ số rồi bỏ số 0 đầu. Nhờ vậy **dòng cũ đã
   mất số 0 vẫn khớp với dòng mới**, không phải sửa tay dữ liệu đang có.

### Trần 50.000 ký tự của một ô Sheets

Một ô Google Sheets chứa tối đa 50.000 ký tự. Vượt là Sheets **cắt cụt âm thầm** — base64
đứt giữa chừng nên ảnh hỏng mà không có thông báo lỗi nào. Ảnh selfie vì thế được ép xuống
dưới 44.000 ký tự: hạ chất lượng JPEG trước, vẫn chưa đủ thì thu nhỏ khung rồi thử lại
(tối đa 4 vòng). Máy chủ chặn thêm một lần ở 48.000 (`MAX_ANH` trong `api/photo.js`).

## Điều khiển

- **Điện thoại**: kéo ngón tay để ngắm (đường chấm hiện trước đường đạn), **nhấc tay** là bắn.
- **Máy tính**: di chuột để ngắm, giữ chuột hoặc `SPACE` để bắn. `P`/`Esc` tạm dừng, `M` tắt tiếng.
- Ba nút góc phải: tạm dừng · âm thanh · toàn màn hình.

Game tự co giãn kín màn hình ở mọi kích thước, cả dọc và ngang. Nằm ngang chơi dễ hơn.

## Cấu trúc

```
index.html              trang chủ + đăng ký + game + bảng xếp hạng (một file)
ship.webp               thân thuyền (layer Ship trong PSD)
cannon.webp             pháo
wheel.webp              bánh lái
basket.webp             giỏ đựng táo
apple.webp              quả táo — trong giỏ và icon HUD
mast.webp               cột buồm + cờ PMC (ảnh thật)
pirate.webp             nhân vật Minh Cương, đã tách nền
ribbon.webp             ruy băng "Phùng Minh Cương's Ship"
wanted.webp             khung WANTED cho top 3 (ô trong đã đục trong)
treasure.webp           vỏ sò ngọc trai + táo, trên Đảo Kho Báu và ở màn kết
pmc1-3.webp             ảnh Minh Cương làm avatar mặc định cho top 1, 2, 3
bg-wide.jpg             phông nền trang chủ — 3 tấm backdrop ghép ngang (4,57 × 3 m)
bg-tall.jpg             phông nền cho màn hình dọc — cắt quanh tấm giữa
title.png               typo tiêu đề sự kiện, nền trong suốt
api/_lib.js             helper chung: validate, rate limit, băm IP, chặn formula injection, ký token
api/register.js         POST /api/register    — lưu tên + số Zalo, trả token
api/score.js            POST /api/score       — lưu kết quả một lượt
api/leaderboard.js      GET  /api/leaderboard — top điểm, số điện thoại đã bị che
api/photo.js            POST /api/photo       — ảnh đại diện của người lọt top 3
api/health.js           GET  /api/health      — kiểm tra đã nối Google Sheets chưa
gas/Code.gs             Google Apps Script (dán vào Sheet)
tests/api.test.js       29 test API với Apps Script giả
tests/gas.test.js       20 test gas/Code.gs với Apps Script giả (Sheet + Cache trong RAM)
tests/dev-server.js     chạy local như Vercel
vercel.json             cache header
```

## Biến môi trường (Vercel > Settings > Environment Variables)

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `GAS_URL` | có | URL `/exec` của Apps Script web app |
| `GAS_SECRET` | có | Trùng script property `SECRET` trong Apps Script |
| `PLAYER_SECRET` | không | Khoá ký token người chơi (thiếu thì dùng `GAS_SECRET`) |
| `IP_SALT` | không | Muối để băm IP trong sheet |

Thiếu `GAS_URL`/`GAS_SECRET`: game vẫn chơi được bình thường, điểm lưu trong máy người chơi
(`localStorage`) và bảng xếp hạng chỉ hiện điểm của máy đó.

## Cài Google Sheets (một lần)

1. Tạo Google Sheet mới → **Tiện ích mở rộng › Apps Script** → dán `gas/Code.gs`.
2. **Cài đặt dự án › Thuộc tính tập lệnh**: thêm `SECRET` = chuỗi ngẫu nhiên dài.
3. Chạy hàm `setup()` trong editor để tạo ba tab và cấp quyền.
   Chạy lại được bất cứ lúc nào — tab nào đã có mà header lệch thì nó sửa lại dòng 1
   cho khớp (chỉ dòng tiêu đề, không đụng dữ liệu bên dưới) và báo rõ đã làm gì.
   **Phải chạy lại sau mỗi lần đổi cột**, nếu không dữ liệu mới sẽ ghi lệch cột.
4. **Triển khai › Bản triển khai mới › Ứng dụng web**: Thực thi với tư cách *Tôi*,
   Ai có quyền truy cập *Bất kỳ ai*. Chép URL `/exec`.
5. Vercel: đặt `GAS_URL`, `GAS_SECRET` → **Redeploy**. Mở `/api/health` phải thấy `"sheets":true`.

### `/api/health` tự chẩn đoán

Mở `https://<tên-app>.vercel.app/api/health` là biết đang kẹt ở đâu:

| Trả về | Nghĩa là | Làm gì |
|---|---|---|
| `"sheets":true` | xong, đang ghi được vào Sheet | — |
| `"error":"chua_cau_hinh"` kèm `"thieu":[...]` | Vercel chưa có biến được liệt kê | Đặt biến đó, tích cả **Production**, rồi **Redeploy** — biến chỉ có hiệu lực với bản build mới |
| `"error":"unauthorized"` | `GAS_SECRET` không khớp `SECRET` trong Apps Script | Sửa cho khớp một trong hai bên |
| `"error":"gas_bad_response"` | Apps Script trả HTML — thường là web app đang để "Chỉ mình tôi" nên bị chuyển sang trang đăng nhập | Triển khai lại với *Ai có quyền truy cập: Bất kỳ ai* |
| `"error":"gas_timeout"` / `"gas_unreachable"` | không gọi tới được | Kiểm tra link `/exec` còn sống |

Mỗi trường hợp còn kèm một câu `mach` nói luôn phải sửa ở đâu. Endpoint chỉ cho biết
biến **có được đặt hay chưa**, không bao giờ in ra giá trị.

Hai tab được tạo:

- **NguoiChoi** — Thời gian · Họ tên · SĐT Zalo · Đồng ý liên hệ · IP (băm) · Trình duyệt
- **Anh** — Thời gian · Họ tên · SĐT Zalo · Ảnh · Xác thực · IP (băm)
- **DiemSo** — Thời gian · Họ tên · SĐT Zalo · Điểm · Táo còn · Vòng đã qua · Số giây ·
  Độ chính xác · Combo · Mòng hạ · Kết thúc · Cảnh báo · Xác thực · IP (băm)

Cột **Kết thúc** nhận ba giá trị: *Về đích*, *Hết táo* và *Tự dừng*.

Sheet **không lưu link Zalo**. Muốn nhắn cho ai thì mở Zalo và tìm theo số ở cột *SĐT Zalo*.

## Chạy local & test

```
node tests/api.test.js        # 29 test API
node tests/gas.test.js        # 20 test gas/Code.gs
node tests/dev-server.js      # http://localhost:5173, in ra các dòng sẽ ghi vào sheet

Dev server chạy đủ cả `/api/photo` và một Apps Script giả có đếm lượt, có gắn ảnh cho top 3
— tức là thử được trọn luồng chụp ảnh và giới hạn 3 lượt ngay trên máy, không cần Google.
```

## Art trong game — thuyền lấy từ Frame_Game.psd, trời biển chim vẽ tay

Phần **thuyền và nhân vật** dựng từ các layer của `Frame_Game.psd` (2400×1350, 16:9).
Phần **trời, biển và chim** vẽ bằng canvas như bản trước.

| File | Layer gốc | Dùng ở đâu |
|---|---|---|
| `ship.webp` | Ship | thân thuyền |
| `cannon.webp` | Cannon | pháo, xoay theo hướng ngắm |
| `wheel.webp` | Wheel | bánh lái |
| `basket.webp` | Basket | giỏ đựng táo |
| `apple.webp` | Apple | táo trong giỏ và icon trên HUD |
| `mast.webp` | Sail Pole | cột buồm + cờ PMC |
| `pirate.webp` | Photo PMC | nhân vật (bản tách nền từ ảnh gốc độ phân giải cao) |

**Bố cục lấy đúng từ PSD.** PSD vẽ thân thuyền rộng 715px; trong game thân thuyền rộng
`SHIP_W = 340` đơn vị, nên mọi toạ độ PSD chỉ việc nhân với `PS = 340/715`. Nhờ đó vị trí
pháo, bánh lái, giỏ táo, cột buồm và nhân vật khớp y bản thiết kế, và đổi `SHIP_W` là cả
cụm tự co giãn theo.

**Thứ tự chồng lớp** cũng theo PSD (dưới lên trên): cột buồm → nhân vật → bánh lái → pháo →
táo → giỏ → **thân thuyền nằm trên cùng**. Nhờ vậy mạn thuyền che chân nhân vật và đáy giỏ.

**Mớn nước.** Ảnh thân thuyền trong PSD có cả phần chìm (mớn nước ở dòng 149/326), nên khi
vẽ lên mặt biển vẽ tay, code cắt ảnh đúng mớn nước bằng một đường gợn sóng, rồi phủ lên
mép cắt một dải bọt trắng mềm, dày ở mũi và lái. Thuyền vì thế trông nổi trên nước chứ
không bị cắt ngang bằng một đường thẳng.

**Pháo** trong ảnh đã nghiêng sẵn −23,5°; code đo tâm xoay và đầu nòng theo tỉ lệ ảnh
(`CAN_PIV`, `CAN_MUZ`), bù lại góc nghiêng đó khi xoay, và đạn bay ra đúng từ miệng nòng.

Ảnh lưu dạng WebP và **nạp trễ** sau khi trang chủ hiện xong. Chưa tải kịp thì game vẽ
hình đơn giản thay thế chứ không để trống chỗ.

**Trời, biển, chim và đảo vẫn vẽ tay bằng canvas:** nền trời chuyển màu theo chặng (sáng →
chiều → đêm), mây trôi, mặt trời lặn dần nhường chỗ mặt trăng và sao; mặt biển là nhiều dải
sóng chồng nhau cộng vệt nắng lấp lánh, sóng mạnh hơn khi vào bão; năm loại chim (trắng,
vàng, béo, cướp, đen) vẽ bằng hình khối nên phân biệt được cả lúc trời tối. Chim trúng đạn
biến mất ngay kèm một chùm lông bay ra.

## Hình nền & typo

Phông nền trang chủ lấy từ ba tấm backdrop in của sự kiện (`Tấm trái 1.285×3m`,
`Tấm giữa 2×3m`, `Tấm phải 1.285×3m`), ghép ngang thành một ảnh 4,57 × 3 m rồi xuất ra web:

- `bg-wide.jpg` (1900 px) — dùng khi màn hình ngang hơn vuông.
- `bg-tall.jpg` (1000 px) — cắt quanh tấm giữa, dùng khi màn hình dọc (`max-aspect-ratio: 1/1`).

Cả hai đặt ở `#bg` (`position:fixed`, `background-size:cover`) nên không bị giật khi cuộn trên
điện thoại, khác với `background-attachment:fixed`.

`title.png` là typo tiêu đề đã tách nền: nền trắng được chuyển thành trong suốt theo độ sáng
(giữ nguyên viền mềm), màu chữ giữ đúng `#53382d`. Ảnh lưu dạng PNG bảng màu 8-bit — mọi ô
bảng màu cùng một màu, chỉ khác độ trong — nên chỉ còn **80 KB** thay vì 331 KB của RGBA.

Muốn đổi phông nền: thay hai file `.jpg` (giữ nguyên tên), không cần sửa code.
Muốn đổi typo: thay `title.png` bằng PNG nền trong suốt, chiều rộng ~1100 px.

## Bảng xếp hạng, top 3 và ảnh đại diện

**Bảng xếp hạng không hiện số điện thoại** dưới bất kỳ dạng nào — kể cả dạng che kiểu
`0912•••678`. Máy chủ không trả số ra ngoài: mỗi dòng chỉ kèm một mã băm 10 ký tự
(`sha256(muối|id|số)`) để trình duyệt tự tô đậm dòng của chính mình. Không suy ngược ra số
được. Bảng chỉ còn ba cột: tên, số vòng, điểm.

Ba hạng đầu hiện trong **khung WANTED** ở trang chủ (file `wanted.webp`, ô trong đã đục
trong sẵn; CSS đặt ảnh vào đúng ô: trái 12,83% · trên 24,24% · rộng 75,86% · cao 63,42%).
Hạng 4 trở đi nằm ở bảng bên dưới.

Chơi xong, nếu điểm lọt top 3 thì bảng kết thúc lượt hiện sẵn khung WANTED với ảnh mặc định
và hai lựa chọn:

- **Chụp ảnh của bạn** — `<input type="file" accept="image/*" capture="user">`, trên điện
  thoại mở thẳng camera trước.
- **Chọn ảnh từ thư viện** — cùng input nhưng **không có `capture`**. Đây là điểm mấu chốt:
  chỉ cần có thuộc tính `capture` là điện thoại ép mở camera và giấu luôn lựa chọn ảnh có
  sẵn, nên phải là hai input khác nhau chứ không phải một.

  Ảnh nào cũng được thu về 260×304 (đúng tỉ lệ ô khung) và nén xuống dưới 45.000 ký tự
  base64 để lọt vừa một ô Google Sheets. Người chơi xem thử trong khung rồi mới bấm lưu.
- **Dùng ảnh Minh Cương** — khung để ảnh mặc định: **`pmc1.webp` (chính diện) cho hạng 1**,
  `pmc2.webp` cho hạng 2, `pmc3.webp` cho hạng 3. Ba ảnh này cắt sẵn từ bộ ảnh booth theo
  đúng tỉ lệ ô khung, mỗi file ~20 KB.

Phần chọn ảnh hiện **ngay** khi bảng kết thúc lượt bật lên, dựa trên bảng xếp hạng đã tải
sẵn lúc mở trang, rồi mới lặng lẽ hỏi lại máy chủ và sửa nếu hạng thật khác. Nếu chờ máy chủ
mới vẽ thì người chơi phải đợi hai lượt gọi Apps Script liên tiếp (lưu điểm, rồi tải lại
bảng) — vài giây, đủ để tưởng là hỏng.

Ảnh selfie lưu ở tab **Anh** (Thời gian · Họ tên · SĐT Zalo · Ảnh · Xác thực · IP băm),
mỗi lần chọn ghi một dòng mới, bảng xếp hạng lấy dòng mới nhất theo số điện thoại.
API chỉ trả ảnh cho **3 hạng đầu** và chỉ nhận `data:image/(jpeg|png|webp)` — data URL
kiểu khác hoặc SVG đều bị loại ở cả máy chủ lẫn trình duyệt. Không có selfie thì khung
tự rơi về ảnh Minh Cương của hạng đó.

> **Lưu ý về quyền riêng tư:** ảnh selfie này **công khai** — ai mở link trang chủ cũng xem
> được. Màn hình chọn ảnh có nói rõ điều đó trước khi người chơi bấm chụp. Muốn gỡ ảnh của
> ai, xoá dòng của họ ở tab `Anh` (trong vòng 2 phút cache sẽ tự hết hạn).
> Người chơi có thể chọn ảnh bất kỳ trong máy chứ không bắt buộc là ảnh chụp tại chỗ,
> nên nếu có giải thưởng thì nên có người trực kiểm ảnh.

## Dữ liệu cá nhân — cần biết

- Sheet chứa **tên và số điện thoại thật**. Đừng bật chia sẻ công khai cho Sheet này,
  và chỉ cấp quyền xem cho người trong ban tổ chức.
- Bảng xếp hạng **không nhận số điện thoại dưới bất kỳ dạng nào** — máy chủ chỉ trả ra một
  mã băm ẩn danh. Trình duyệt người chơi khác không có cách nào lấy số của nhau.
- IP được băm (SHA-256 + muối), không lưu thô — chỉ dùng để phát hiện spam.
- Form có ô đồng ý, bắt buộc tích mới vào được game. Nếu sau này có người xin xoá dữ liệu,
  xoá dòng của họ ở cả hai tab.

## Về Zalo

Số điện thoại chỉ được **lưu lại để ban tổ chức chủ động nhắn Zalo**. Trang web
không đăng nhập Zalo của người chơi, không gửi tin tự động, và **không xác minh được**
số đó có thật đang dùng Zalo hay không — ai cũng có thể nhập số bất kỳ.
Nếu cần chắc chắn, hãy nhắn Zalo cho người thắng trước khi trao giải.

## Rủi ro đã biết

- Điểm do máy người chơi gửi lên nên **không thể tin tuyệt đối**. API có token ký HMAC
  (cột *Xác thực*) và cảnh báo điểm vô lý (cột *Cảnh báo*), nhưng người biết kỹ thuật vẫn
  có thể gửi điểm giả. Giải thưởng lớn thì nên xem lại cột *Cảnh báo* và *Xác thực*,
  hoặc yêu cầu người thắng chơi lại trước mặt / quay video.
- `/api/*` công khai: có validate + rate limit theo IP (best effort, mỗi instance Vercel riêng).
- Apps Script tài khoản thường: ~30 lượt chạy đồng thời. Bảng xếp hạng được cache 60 giây.
- Một người chơi nhiều lượt thì bảng xếp hạng lấy **điểm cao nhất** theo số điện thoại.
