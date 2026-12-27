// Giữ nhịp khung hình: đo thời gian khung thật rồi tự hạ, nâng độ phân giải. Tách riêng (không đụng three) để thử được bằng mô phỏng.
//  - chậm hai nhịp đo liền: hạ độ phân giải 14%; hạ rồi mà không nhanh hơn thì là máy khóa khung hình (iPhone tiết kiệm pin: 30 khung/giây),
//    khi đó trả lại độ nét và lấy nhịp khóa làm chuẩn;
//  - nhanh lâu thì nâng lên lại, nhưng không vượt mức từng làm máy chậm (mỗi phút mới thử lại một lần);
//  - đã ở mức thấp nhất mà vẫn chậm: bật từng nấc tiết kiệm (lite).
// Sương có khối (haze.ts) là thứ bỏ đầu tiên, trước cả độ nét: hình vẫn sắc, chỉ thiếu tia sáng. Một phút sau thử bật lại đúng một lần.

export class Pace {
  /** Tỉ lệ độ phân giải (0,5..1). */
  scale = 1;
  /** 0 đủ hiệu ứng, 1 bóng đổ tính cách khung, 2 bỏ thêm khử răng cưa. */
  lite = 0;
  /** Có vẽ sương và tia sáng không. */
  haze = true;
  /** Máy không vẽ được sương: đừng thử bật lại. */
  noHaze = false;
  private hazeOff = 0;
  private hazeAge = 0;
  private acc = 0;
  private n = 0;
  private slow = 0;
  private fast = 0;
  private hold = 90;
  /** Nhịp khung nhanh nhất màn hình cho phép (ms). */
  private floor = 1000 / 60;
  /** Tỉ lệ, sương và nhịp ngay trước lần hạ gần nhất. */
  private before = { scale: 1, haze: true, ms: 0 };
  private ceil = 1;
  private sinceCeil = 0;

  /** Gọi mỗi khung với thời gian khung (giây). Trả về true khi scale, lite hoặc sương vừa đổi. */
  push(dt: number): boolean {
    if (this.hold > 0) {
      this.hold--;
      return false;
    }
    // khung quá dài: vừa dựng cảnh hay vừa quay lại thẻ, không tính
    if (dt > 0.2 || dt <= 0) return false;
    this.acc += dt;
    this.sinceCeil += dt;
    this.hazeAge += dt;
    if (++this.n < 30) return false;
    const ms = (this.acc / this.n) * 1000;
    this.acc = this.n = 0;
    if (ms < 25) this.floor = 1000 / 60;
    if (this.before.ms && ms > this.before.ms * 0.94 && Math.abs(ms - 1000 / 30) < 2.4) {
      // mới bỏ sương thôi thì chưa đủ để kết luận là khóa khung: hạ thêm độ nét rồi mới xét
      if (this.before.haze && this.scale === this.before.scale && this.scale > 0.5) return this.to(Math.max(0.5, this.scale * 0.86));
      this.floor = 1000 / 30;
      const { scale, haze } = this.before, back = haze !== this.haze;
      this.before.ms = 0;
      if (back) this.hazeOff--;
      this.haze = haze;
      return this.to(scale) || back;
    }
    this.before.ms = 0;
    this.slow = ms > this.floor * 1.36 ? this.slow + 1 : 0;
    this.fast = ms < this.floor * 1.05 ? this.fast + 1 : 0;
    if (this.sinceCeil > 60) this.ceil = 1;
    if (this.slow >= 2 && this.haze) {
      this.before = { scale: this.scale, haze: true, ms };
      this.haze = false;
      this.hazeOff++;
      this.hazeAge = this.slow = 0;
      this.hold = 30;
      return true;
    }
    if (this.slow >= 2) {
      if (this.scale <= 0.5) {
        if (this.lite >= 2) return false;
        this.lite++;
        this.slow = 0;
        this.hold = 45;
        return true;
      }
      this.before = { scale: this.scale, haze: false, ms };
      this.ceil = Math.max(0.5, this.scale * 0.93);
      this.sinceCeil = 0;
      return this.to(Math.max(0.5, this.scale * 0.86));
    }
    if (this.fast >= 12 && this.scale < this.ceil - 0.01) return this.to(Math.min(this.ceil, this.scale * 1.1));
    if (this.fast >= 12 && !this.haze && !this.noHaze && this.hazeOff < 2 && this.scale > 0.98 && this.hazeAge > 60) {
      this.haze = true;
      this.fast = 0;
      this.hold = 30;
      return true;
    }
    return false;
  }

  private to(s: number): boolean {
    this.slow = this.fast = 0;
    this.hold = 30;
    if (Math.abs(s - this.scale) < 0.005) return false;
    this.scale = s;
    return true;
  }
}
