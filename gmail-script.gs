// Script gui email cho trang Quan ly email. Chay trong tai khoan tuonglongpack@gmail.com.
// Khoa bi mat: Cai dat du an (banh rang) > Thuoc tinh tap lenh > them KEY = khoa lay trong muc Cai dat cua trang.
// Can them dich vu: Dich vu (+) > Gmail API (de lay chu ky Gmail).
const LIMIT = 90; // so email toi da moi ngay

function doPost(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    const key = (props.getProperty('KEY') || '').trim();
    if (key.length < 20 || d.key !== key) return out({ok: false, error: 'Sai khóa bí mật'});
    if (d.action === 'opens') return out({ok: true, opens: opens_(props)});
    if (d.action === 'bounces') return out({ok: true, bounces: bounces_()});
    if (d.action === 'pull' || d.action === 'push') {
      lock.waitLock(20000);
      return out(sync_(props, d));
    }
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(d.to || '')) return out({ok: false, error: 'Địa chỉ email không hợp lệ'});
    if (!d.subject || !d.body) return out({ok: false, error: 'Thiếu tiêu đề hoặc nội dung'});
    const sig = signature_();
    if (!sig) return out({ok: false, error: 'Gmail chưa có chữ ký mặc định'});
    lock.waitLock(20000);
    const day = 'sent_' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    const n = Number(props.getProperty(day) || 0);
    if (n >= LIMIT) return out({ok: false, error: 'Đã đủ số email trong ngày'});
    // anh an 1x1 de ghi nhan luc khach mo thu
    const id = Utilities.getUuid();
    const track = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(d.self || '');
    const pixel = track ? '<img src="' + d.self + '?o=' + id + '" width="1" height="1" alt="">' : '';
    if (track) props.setProperty('o_' + id, JSON.stringify({f: 0, n: 0, s: Date.now()}));
    GmailApp.sendEmail(d.to, d.subject, d.body, {name: 'Tuong Long Packaging', htmlBody: html_(d.body) + '<br><br>--<br>' + sig + pixel});
    props.setProperty(day, String(n + 1));
    return out({ok: true, id: track ? id : ''});
  } catch (x) {
    return out({ok: false, error: String(x)});
  } finally {
    lock.releaseLock();
  }
}

// Dong bo du lieu giua cac may: nen lai roi chia nho vao Thuoc tinh tap lenh
function sync_(props, d) {
  const rev = Number(props.getProperty('d_rev') || 0), n = Number(props.getProperty('d_n') || 0);
  if (d.action === 'pull') {
    if (!rev || d.have === rev) return {ok: true, rev: rev, data: null};
    let s = '';
    for (let i = 0; i < n; i++) s += props.getProperty('d_' + i);
    const blob = Utilities.newBlob(Utilities.base64Decode(s), 'application/x-gzip');
    return {ok: true, rev: rev, data: Utilities.ungzip(blob).getDataAsString('UTF-8')};
  }
  if (d.rev !== rev) return {ok: false, conflict: true};
  const b64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(String(d.data), 'text/plain', 'd.json')).getBytes());
  if (b64.length > 350000) return {ok: false, error: 'Du lieu qua lon de dong bo'};
  const p = {d_rev: String(rev + 1), d_n: String(Math.ceil(b64.length / 8000))};
  for (let i = 0; i * 8000 < b64.length; i++) p['d_' + i] = b64.substr(i * 8000, 8000);
  props.setProperties(p);
  for (let i = Number(p.d_n); i < n; i++) props.deleteProperty('d_' + i);
  return {ok: true, rev: rev + 1};
}

// Anh trong thu goi vao day khi khach mo thu. Chi ghi cho ma da gui.
function doGet(e) {
  const id = (e && e.parameter && e.parameter.o) || '';
  if (/^[0-9a-f-]{36}$/.test(id)) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const props = PropertiesService.getScriptProperties();
      const v = props.getProperty('o_' + id);
      if (v) {
        const o = JSON.parse(v);
        const now = Date.now();
        if (!o.f) o.f = now;
        o.n++;
        // sau 3 phut moi tinh la nguoi mo; cac luot cach nhau duoi 10 phut gop lam mot
        if (!o.s || now - o.s > 180000) {
          if (!o.r || now - o.l > 600000) o.r = (o.r || 0) + 1;
          o.l = now;
        }
        props.setProperty('o_' + id, JSON.stringify(o));
      }
    } finally {
      lock.releaseLock();
    }
  }
  return ContentService.createTextOutput('');
}

function opens_(props) {
  const all = props.getProperties(), res = {};
  for (const k in all) if (k.indexOf('o_') === 0) res[k.slice(2)] = JSON.parse(all[k]);
  return res;
}

// Chu ky HTML dang cai trong Gmail
function signature_() {
  const list = Gmail.Users.Settings.SendAs.list('me').sendAs || [];
  const s = list.filter(a => a.isDefault)[0] || list[0];
  return s && s.signature;
}

function html_(t) {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/https?:\/\/[^\s]+/g, u => '<a href="' + u.replace(/"/g, '%22') + '">' + label_(t, u) + '</a>')
    .replace(/\n/g, '<br>');
}

// Link portfolio tren Drive hien thanh chu cho gon
function label_(t, u) {
  if (u.indexOf('drive.google.com/file/') < 0) return u;
  return t.indexOf('Chào') === 0 ? 'Hồ sơ xưởng (PDF)' : 'Company profile (PDF)';
}

// Thu bi tra ve trong 30 ngay gan day (sai dia chi, may chu tu choi)
function bounces_() {
  const res = [];
  GmailApp.search('from:(mailer-daemon OR postmaster) newer_than:30d', 0, 100).forEach(th => th.getMessages().forEach(m => {
    if (!/mailer-daemon|postmaster/i.test(m.getFrom()) || /delay|trì hoãn|chậm/i.test(m.getSubject())) return;
    const h = m.getHeader('X-Failed-Recipients');
    const list = h ? h.split(',') : (m.getPlainBody().match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || []);
    list.forEach(a => res.push({to: a.trim().toLowerCase(), t: m.getDate().getTime()}));
  }));
  return res;
}
