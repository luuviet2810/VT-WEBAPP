# VTAUTO — Design System & Website Guidelines

**Phiên bản:** 1.0 · 22/12/2026  
**Website:** https://vtautocustomer.vercel.app/  
**Phạm vi:** giao diện khách hàng của VTAUTO, bao gồm các trang mới, component và banner.  
**Định hướng:** Navy / White — hiện đại, đáng tin cậy, dễ đọc, tập trung vào xe và thông tin mua xe.

Tài liệu này là quy chuẩn thiết kế dùng chung cho các lần chỉnh sửa tiếp theo. Khi triển khai, ưu tiên tái sử dụng component, CSS variables và tài nguyên của dự án. Không tự đổi nhận diện hoặc thiết kế lại chức năng ngoài phạm vi yêu cầu.

## 1. Nhận diện thương hiệu

- Sử dụng **logo VTAUTO có sẵn trong nguồn dự án**; kiểm tra thư mục tài nguyên và component hiện tại để tìm đúng file.
- Không vẽ lại, tạo logo bằng AI, thay font logo, đổi tỷ lệ, cắt hoặc làm méo logo.
- Ưu tiên logo gốc trên nền trắng. Trên nền tối chỉ sử dụng phiên bản logo sáng đã được cung cấp; nếu không có, đặt logo gốc trên vùng nền trắng phù hợp.
- Hai màu nhận diện chính: **Navy đậm và Trắng**.
- Phong cách website: gọn gàng, chuyên nghiệp; không dùng nhiều màu bão hòa, gradient cầu vồng hay hiệu ứng trang trí nặng.
- Hình ảnh xe là điểm nhấn chính; giao diện là nền hỗ trợ, không cạnh tranh với ảnh xe.

## 2. Palette chính thức

Nguồn: bản `VTAUTO-palette.css` đã chốt (revision 1). Giữ nguyên các mã màu dưới đây.

| Token CSS | Mã màu | Vai trò |
| --- | --- | --- |
| `--vt-primary` | `#13233B` | Navy chủ đạo: nút chính, tab chọn, tiêu đề, vùng tối |
| `--vt-on-primary` | `#FFFFFF` | Chữ/icon trên nền Navy |
| `--vt-surface` | `#FFFFFF` | Nền card, header, form, khung footer |
| `--vt-background` | `#F2F6F9` | Nền tổng thể xanh xám nhạt |
| `--vt-text` | `#13233B` | Tiêu đề, tên xe, nội dung chính |
| `--vt-text-muted` | `#697786` | Thương hiệu, năm, số km, nội dung phụ |
| `--vt-price` | `#13233B` | Giá xe, chữ đậm |
| `--vt-border` | `#E0E5EA` | Viền card, divider, form |
| `--vt-placeholder` | `#E9EDF3` | Vùng chờ ảnh / chưa có ảnh |
| `--vt-accent` | `#2563EB` | Accent dự phòng cho trạng thái/link chức năng cần thiết |
| `--vt-on-accent` | `#FFFFFF` | Chữ trên accent |
| `--vt-contact-float-bg` | `#FFFFFF` | Nền nút liên hệ nổi góc phải |
| `--vt-contact-float-icon` | `#13233B` | Icon nút liên hệ nổi |
| `--vt-contact-float-border` | `#13233B` | Viền nút liên hệ nổi |
| `--vt-footer` | `#13233B` | Nền footer nguyên bản |
| `--vt-footer-card` | `#FFFFFF` | Khung nội dung footer |
| `--vt-status-upcoming` | `#FDE9B8` | Nền nhãn Xe sắp về |
| `--vt-status-upcoming-text` | `#593344` | Chữ nhãn Xe sắp về |

### Quy tắc phối màu

- Nền trang sáng, card trắng, chữ Navy đậm; nếu dùng nền Navy thì chữ/icon trắng.
- Navy chủ yếu dành cho tiêu đề, giá và hành động chính; không phủ Navy lên mọi khu vực.
- Màu xanh dương sáng `#2563EB` là accent hạn chế, không dùng làm nút liên hệ nổi, không biến thành màu thương hiệu thứ ba.
- Vàng kem chỉ dùng cho trạng thái Xe sắp về, không dùng cho banner chính hoặc CTA mặc định.
- Có thể dùng chi tiết xanh băng nhẹ trong ảnh banner như một hiệu ứng ánh sáng, không thay thế palette UI chính thức.
- Không tự bổ sung màu mới chỉ vì xây một trang mới. Màu ngữ nghĩa lỗi/thành công (nếu đã có trong dự án) giữ nguyên khi cần đảm bảo chức năng; không chỉ dùng màu để truyền đạt trạng thái.

### CSS tokens chuẩn

```css
:root {
  --vt-primary: #13233B;
  --vt-on-primary: #FFFFFF;
  --vt-surface: #FFFFFF;
  --vt-background: #F2F6F9;
  --vt-text: #13233B;
  --vt-text-muted: #697786;
  --vt-price: #13233B;
  --vt-border: #E0E5EA;
  --vt-placeholder: #E9EDF3;
  --vt-accent: #2563EB;
  --vt-on-accent: #FFFFFF;
  --vt-contact-float-bg: #FFFFFF;
  --vt-contact-float-icon: #13233B;
  --vt-contact-float-border: #13233B;
  --vt-footer: #13233B;
  --vt-footer-card: #FFFFFF;
  --vt-status-upcoming: #FDE9B8;
  --vt-status-upcoming-text: #593344;
  --vt-card-radius: 14px;
  --vt-card-shadow: 0 3px 0 #15354B0A, 0 7px 18px #15354B15;
}
```

## 3. Hệ thống chữ, khoảng cách và hình khối

Các kích thước dưới đây là chuẩn đề xuất cho component mới, không phải yêu cầu thay đổi ngay toàn bộ kích thước hiện có.

| Thành phần | Quy chuẩn đề xuất |
| --- | --- |
| Font | Giữ font có sẵn trong dự án nếu hỗ trợ tốt tiếng Việt; fallback system sans-serif |
| Nội dung cơ bản | 14–16px, weight 400–500, line-height 1.45–1.6 |
| Tiêu đề trang | 22–28px, weight 700 |
| Tiêu đề section | 18–22px, weight 700 |
| Tên xe | 15–17px, weight 600–700 |
| Giá xe | 18–22px, weight 700–800 |
| Thông tin phụ | 13–14px, màu text-muted |
| Bo góc card | 14px |
| Bo góc nút và form | 8–10px |
| Khoảng cách cơ bản | 4, 8, 12, 16, 24, 32px |
| Container | Căn giữa, max-width gợi ý 1200px; ưu tiên container hiện có |
| Padding mobile | 12–16px |

- Dùng nét chữ vừa đủ đậm để phân cấp nội dung; không dùng chữ hoa tất cả trừ nhãn ngắn hoặc headline banner.
- Icon đồng nhất hệ icon của dự án, ưu tiên dạng nét đơn giản.
- Viền và bóng card nhẹ để tách card khỏi nền, không dùng bóng tối dày.
- Bảo đảm tương phản chữ và nền: kiểm tra tối thiểu 4.5:1 cho chữ thường; 3:1 cho chữ lớn và thành phần UI cần nhận biết. Dùng màu đậm hơn khi cần, không làm nhạt thêm text-muted.

## 4. Cấu trúc trang danh sách xe

Thứ tự khuyến nghị:

```text
HEADER — Logo | Danh sách xe | Tìm xe | Về VT AUTO | Hotline
    ↓
BANNER — Hỗ trợ trả góp 100% (khi triển khai banner)
    ↓
TÌM KIẾM + BỘ LỌC NÂNG CAO
    ↓
DANH SÁCH XE + SẮP XẾP
    ↓
TAB NHIÊN LIỆU
    ↓
LƯỚI CARD XE ĐANG CÓ
    ↓
XE SẮP VỀ
    ↓
FOOTER NGUYÊN BẢN
```

- Header nền trắng, logo gốc; điều hướng active rõ bằng Navy. Hotline là nút Navy, chữ trắng.
- Thanh tìm kiếm có nền trắng, viền nhẹ; bộ lọc và sắp xếp dễ nhận biết.
- Tab Tất cả / Xăng / Ga / Dầu / Hybrid: tab đang chọn Navy chữ trắng; chưa chọn nền trắng chữ Navy.
- Banner nằm dưới header, trên thanh tìm kiếm, căn cùng chiều rộng với lưới xe.
- Không lặp nhiều banner hoặc dùng dòng chữ chạy ngang gây mất tập trung.
- Nếu bổ sung các quyền lợi như sang tên vắng mặt, có thể dùng một cụm tiện ích gọn dưới banner hoặc trong trang chi tiết / trang giới thiệu; không bắt buộc thêm ngay.
- Ưu tiên xe xuất hiện sớm; không dùng hero chiếm cả màn hình.
- Giữ nguyên các hành vi tìm kiếm, lọc, sắp xếp, phân trang/nạp dữ liệu và điều hướng đang hoạt động.

## 5. Card xe

Card là component chính trên toàn website. Danh sách, xe liên quan và xe sắp về phải đồng nhất.

```text
┌─────────────────────────┐
│        ẢNH XE           │
│     [nhãn nếu có]       │
├─────────────────────────┤
│ Tên xe                  │
│ Hãng · Năm              │
│ Nhiên liệu      Số vạn  │
│ 3.800.000 ₩            │
│ [Liên hệ tư vấn]*       │
└─────────────────────────┘
* Chỉ khi phù hợp với loại card / chức năng hiện tại.
```

- Nền trắng; viền `--vt-border`; bo góc `--vt-card-radius`.
- Nổi khối bằng `--vt-card-shadow`; hover chỉ tăng nhẹ bóng/viền, không chuyển động mạnh.
- Ảnh xe đồng kích thước, tỷ lệ gợi ý 4:3; tránh kéo méo. Giữ vùng nhận diện xe và sử dụng cách hiển thị ảnh hiện tại nếu đã phù hợp.
- Tên và giá màu Navy; hãng, năm, nhiên liệu và số km dùng text-muted.
- Giá nổi bật bằng font đậm, không đổi thành màu xanh dương sáng hoặc đỏ chỉ để gây chú ý.
- Giữ định dạng giá Won và đơn vị số vạn như dữ liệu hiện có.
- Không tạo thêm nút trên mọi card nếu card đã có hành vi nhấn để mở chi tiết.
- Xe chưa có ảnh: placeholder xanh xám nhạt, icon xe nét mảnh và chữ “Đang cập nhật ảnh”.
- Xe sắp về: nhãn nhỏ vàng kem, chữ đậm; nút Liên hệ tư vấn Navy, chữ trắng.
- Không tự bịa ảnh, giá, số km, năm đời hoặc tình trạng xe.

```css
.vehicle-card {
  background: var(--vt-surface);
  color: var(--vt-text);
  border: 1px solid var(--vt-border);
  border-radius: var(--vt-card-radius);
  box-shadow: var(--vt-card-shadow);
  overflow: hidden;
}
.vehicle-price {
  color: var(--vt-price);
  font-weight: 800;
}
```

Ví dụ trên chỉ minh họa cách dùng token; khi sửa mã nguồn, ưu tiên tên class và component thực tế của dự án.

## 6. Nút, form và liên hệ nổi

| Thành phần | Kiểu mặc định |
| --- | --- |
| CTA chính | Navy `#13233B`, chữ/icon trắng |
| CTA phụ | Nền trắng, viền nhẹ, chữ Navy |
| Tìm xe theo yêu cầu (góc trái) | Nền Navy, chữ và icon trắng |
| Liên hệ nổi (góc phải) | Nền trắng, icon Navy, viền Navy, bóng nhẹ |
| Input | Nền trắng, viền sáng, chữ Navy; focus rõ ràng |
| Badge Xe sắp về | Nền vàng kem, chữ `#593344` |

- Không dùng nút liên hệ nổi màu xanh dương sáng, tránh lệch palette và lẫn với footer.
- Nút nổi phải nằm tách biệt nền trang và footer; không che nội dung hoặc chồng nhau trên điện thoại.
- Vùng chạm nên đạt tối thiểu 44 × 44px đối với các thao tác chính.
- Giữ các đích liên hệ và logic mở menu/modal đã có; không tự đổi số điện thoại, URL, hoặc kênh liên hệ.

## 7. Footer — giữ nguyên thiết kế gốc

- Nền ngoài Navy `#13233B`; bên trong là khung trắng bo góc, căn giữa và có padding.
- Giữ nguyên bố cục gốc: thương hiệu / thông tin liên hệ, địa chỉ văn phòng, các kênh kết nối.
- Giữ các đường phân cách, icon liên hệ tròn Navy và dòng bản quyền như phiên bản gốc.
- Không đổi footer thành một vùng nền trắng hoặc xanh nhạt tràn toàn màn hình.
- Không thay nội dung, địa chỉ, hotline, liên kết hay logo nếu không được yêu cầu.
- Mobile: chỉ điều chỉnh cách xếp cột để dễ đọc; giữ đủ nội dung và chức năng.

## 8. Banner quảng bá

### Quy chuẩn

- Tỷ lệ banner: **3:1**, đề xuất 1800 × 600px hoặc 1500 × 500px.
- Bố cục ưu tiên: chữ bên trái, ảnh xe bên phải, ánh sáng tự nhiên.
- Màu chính: Navy, trắng, xanh xám nhạt; không dùng vàng/cam làm màu chủ đề.
- Headline ngắn, to, rõ. Phần phụ và điều kiện xét duyệt phải đọc được.
- Logo dùng file chính thức trong dự án, không lấy wordmark AI làm logo mới.
- Ưu tiên ảnh xe/bãi xe thật khi có. Nếu tạo ảnh minh họa bằng AI, không trình bày xe hoặc showroom đó như ảnh hàng tồn kho hay địa điểm thật.
- Trên website, ưu tiên WebP/AVIF tối ưu dung lượng. Giữ vùng an toàn khoảng 5% ở các cạnh.
- Nếu banner có chữ trong ảnh, dùng alt text phù hợp và đảm bảo thông điệp không bị mất trên mobile; ưu tiên văn bản HTML và ảnh nền riêng khi có thể.
- Không kéo giãn ảnh. Có thể dùng bố cục mobile riêng khi tỷ lệ 3:1 khiến chữ quá nhỏ. Nếu làm carousel, có điều khiển rõ, không tự chạy nhanh hoặc dùng marquee.

### Banner mẫu: Trả góp

**Headline:** HỖ TRỢ TRẢ GÓP 100%  
**Dòng phụ:** Tất cả các loại visa, kể cả D2, D10  
**Ghi chú:** Tùy hồ sơ và điều kiện xét duyệt.

Nội dung này là thông điệp quảng bá theo yêu cầu của VTAUTO, không phải cam kết duyệt mọi hồ sơ. Trước khi đăng, xác nhận phạm vi visa, hạn mức và điều kiện thực tế của đơn vị tài chính. Nếu không bảo đảm được phạm vi, đổi thành “Hỗ trợ trả góp đến 100%” và “Hỗ trợ nhiều loại visa, kể cả D2, D10”.

### Banner / tiện ích khác (khi đã xác nhận dịch vụ)

- Hỗ trợ sang tên vắng mặt.
- Tìm xe theo yêu cầu.
- Hỗ trợ bảo hiểm, giao xe, tư vấn tiếng Việt và hỗ trợ sau mua nếu VTAUTO thực sự cung cấp.

Không tự thêm cam kết, bảo hành, mức phí, ưu đãi hay phạm vi phục vụ chưa được xác nhận.

## 9. Trang chi tiết xe và các trang khác

- Dùng cùng nền xanh xám nhạt, card trắng, giá Navy, nút chính Navy.
- Trang chi tiết ưu tiên album ảnh, tên xe, giá, thông số, tiện ích, mô tả và liên hệ.
- Có thể đặt thông tin hỗ trợ trả góp/sang tên gần giá và hành động liên hệ, tránh lặp thông điệp thành nhiều banner.
- Form Tìm xe theo yêu cầu sử dụng thiết kế form thống nhất.
- Trang Về VT AUTO dùng logo gốc, thông tin thật, hình ảnh phù hợp; footer kế thừa component chung.
- Không thiết kế một theme khác cho từng trang; trạng thái loading, empty, error phải nhất quán.

## 10. Responsive và chất lượng

| Kích thước gợi ý | Card xe | Cách xử lý |
| --- | --- | --- |
| Desktop từ 1024px | 4 cột | Header ngang, banner 3:1, đủ khoảng cách |
| Tablet 768–1023px | 2–3 cột | Điều chỉnh theo chiều rộng card |
| Mobile dưới 768px | 2 cột nếu đủ chỗ | Tìm kiếm và filter gọn, thông tin vẫn đọc rõ |
| Màn hình rất hẹp | 1 cột nếu cần | Không ép chữ, không gây cuộn ngang |

- Breakpoint có thể điều chỉnh theo framework và mã nguồn hiện có.
- Kiểm tra tối thiểu ở 375px, 768px, 1280px và 1440px.
- Kiểm tra độ rộng ảnh, lỗi chữ tràn, focus bàn phím, tương phản, kích thước nút bấm.
- Ảnh có kích thước ổn định để tránh layout shift; lazy load ảnh bên dưới màn hình đầu nếu phù hợp.
- Ưu tiên tốc độ tải và khả năng sử dụng hơn hiệu ứng.
- Không thay dữ liệu/database, API, xác thực, quyền truy cập, SEO metadata hoặc business logic chỉ để chỉnh giao diện.

## 11. Chỉ dẫn dành cho AI/coder khi tiếp tục phát triển

1. Đọc tài liệu này và kiểm tra CSS tokens, layout, component, tài nguyên logo trong dự án trước khi sửa.
2. Giữ Navy / White là theme duy nhất mặc định. Tái sử dụng biến và component thay vì hard-code màu rải rác.
3. Chỉ thay đổi phần người dùng yêu cầu; không tự redesign toàn bộ website.
4. Giữ nguyên logo và footer bản gốc; không tạo logo mới.
5. Card phải có khung trắng, viền và độ nổi nhẹ; không phẳng lẫn nền trang.
6. Nút liên hệ nổi góc phải màu trắng/Navy, không xanh dương sáng.
7. Nội dung, giá, ảnh xe, link và chức năng thật phải được giữ nguyên.
8. Khi làm banner, tuân thủ tỷ lệ, màu, chất lượng ảnh và ghi chú điều kiện nêu trên.
9. Kiểm tra responsive, tương phản, chức năng và lỗi giao diện trước khi hoàn tất.
10. Báo rõ mọi thay đổi ngoài guideline hoặc sai khác so với lựa chọn đã chốt. Chỉ sửa palette chính thức khi người dùng đồng ý.

**Tóm tắt nhận diện:** Nền sáng xanh xám + card trắng nổi nhẹ + chữ/giá/CTA Navy + footer Navy với khung trắng nguyên bản + nút liên hệ nổi trắng/Navy + ảnh xe chân thực + banner 3:1 đồng bộ.

---

*Lịch sử: v1.0 — tổng hợp palette CSS đã chốt, các yêu cầu thiết kế trong quá trình duyệt preview và đề xuất chuẩn hóa bố cục/responsive cho những lần phát triển tiếp theo.*
