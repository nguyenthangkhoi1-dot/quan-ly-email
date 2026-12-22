// Script gui email cho trang Quan ly email. Chay trong tai khoan tuonglongpack@gmail.com (script.google.com).
const KEY = 'DAN_KHOA_O_DAY';   // dan khoa bi mat lay trong muc Cai dat cua trang
const LIMIT = 50;               // so email toi da moi ngay

function doPost(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (KEY.length < 20 || d.key !== KEY) return out({ok: false, error: 'Sai khóa bí mật'});
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(d.to || '')) return out({ok: false, error: 'Địa chỉ email không hợp lệ'});
    if (!d.subject || !d.body) return out({ok: false, error: 'Thiếu tiêu đề hoặc nội dung'});
    lock.waitLock(20000);
    const props = PropertiesService.getScriptProperties();
    const day = 'sent_' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    const n = Number(props.getProperty(day) || 0);
    if (n >= LIMIT) return out({ok: false, error: 'Đã đủ số email trong ngày'});
    GmailApp.sendEmail(d.to, d.subject, d.body, {name: 'Tuong Long Packaging'});
    props.setProperty(day, String(n + 1));
    return out({ok: true});
  } catch (x) {
    return out({ok: false, error: String(x)});
  } finally {
    lock.releaseLock();
  }
}
