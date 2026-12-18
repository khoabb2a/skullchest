// Quảng cáo thưởng và gói bỏ quảng cáo (mô hình đã chốt: miễn phí, không trả tiền để thắng).
// Bản web hiện quảng cáo mẫu có ghi rõ; bản app dùng AdMob qua Capacitor (mã đơn vị quảng cáo điền khi tạo tài khoản AdMob).

export const ADS = {
  /** Giây chờ người chơi chọn xem quảng cáo hồi sinh khi chìm lần cuối (hết giờ thì thua). */
  reviveOffer: 8,
  /** Số lần nhận thưởng quảng cáo nhân đôi phần thưởng mỗi ngày. */
  dailyLimit: 10,
  /** Quảng cáo mẫu bản web: giây đếm ngược trước khi nhận thưởng. */
  webSeconds: 5,
  /** Gói bỏ quảng cáo: mã sản phẩm trên cửa hàng, giá hiện (cửa hàng quyết định giá thật). */
  noAdsSku: "rdl_no_ads",
  noAdsPrice: "49.000 ₫",
  /** Mã đơn vị quảng cáo thưởng AdMob (điền khi có tài khoản; để trống thì bản app dùng quảng cáo thử của Google). */
  admob: { android: "", ios: "" },
};
