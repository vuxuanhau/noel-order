/* ============================================================
   Giao diện pixel cho trang bán Mini Game Giáng Sinh.
   Phần dưới đây CHỈ lo giao diện. Đặt hàng / xác nhận thanh toán
   nối vào server qua NoelUI.hooks (xem cuối file).
   ============================================================ */

/* ---------- CẤU HÌNH: sửa ở đây ---------- */
const NOEL_CONFIG = {
  bank: {
    bankId: 'VCB',               // mã ngân hàng theo VietQR (VCB, MB, TCB, ACB...)
    bankName: 'Vietcombank',
    account: '',                 // <-- ĐIỀN SỐ TÀI KHOẢN THẬT (để trống thì QR không hiện)
    accountName: ''              // <-- tên chủ tài khoản (không bắt buộc)
  },
  packages: {
    '8': { title: 'Gói Trọn Vẹn (8 Màn)', price: 29000 }
  }
};

(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fmt = n => n.toLocaleString('vi-VN').replace(/,/g, '.') + 'đ';

  const state = { pkg: '8', mode: 'boy-to-girl', photos: [null, null], order: null };

  /* ---------- chuyển màn ---------- */
  function show(name) {
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
    window.scrollTo(0, 0);
  }
  $$('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
  }

  /* ---------- trang chủ: chọn gói ---------- */
  $$('[data-pkg]').forEach(b => b.addEventListener('click', () => {
    state.pkg = b.dataset.pkg;
    show('form');
  }));

  /* ---------- phiên bản quà tặng ---------- */
  const giftModeConfig = {
    'boy-to-girl': {
      hint: 'Bạn nam tạo tặng bạn nữ',
      m1q1: 'Vd: Đố em anh thích điều gì ở em nhất?',
      m1q2: 'Vd: Lần đầu hai đứa đi chơi là ở đâu?',
      m3q1: 'Vd: Anh tìm được em rồi! Mình hẹn hò được bao lâu rồi nhỉ?',
      heartLabel: 'Lời nhắn trái tim gửi em',
      letterLabel: 'Nội dung thư tay Giáng Sinh (từ anh)',
      giftLabel: 'Bật mí quà thật bí mật dành cho em',
      giftPlaceholder: 'Vd: Hộp quà nhỏ đang chờ em dưới gốc thông / Trong cốp xe...'
    },
    'girl-to-boy': {
      hint: 'Bạn nữ tạo tặng bạn nam',
      m1q1: 'Vd: Đố anh em thích ăn món gì nhất?',
      m1q2: 'Vd: Em hay gọi anh là gì?',
      m3q1: 'Vd: Lần đầu mình nắm tay nhau là ở đâu?',
      heartLabel: 'Lời nhắn trái tim gửi anh',
      letterLabel: 'Nội dung thư tay Giáng Sinh (từ em)',
      giftLabel: 'Bật mí quà thật bí mật dành cho anh',
      giftPlaceholder: 'Vd: Hộp quà nhỏ đang chờ anh dưới gốc thông / Trong balo...'
    }
  };
  $$('[data-gift-mode]').forEach(tab => tab.addEventListener('click', () => {
    const mode = tab.dataset.giftMode, cfg = giftModeConfig[mode];
    if (!cfg) return;
    state.mode = mode;
    $$('[data-gift-mode]').forEach(t => {
      t.setAttribute('aria-pressed', 'false');
      t.classList.remove('bg-pine-green'); t.classList.add('bg-winter-surface-high');
    });
    tab.setAttribute('aria-pressed', 'true');
    tab.classList.remove('bg-winter-surface-high'); tab.classList.add('bg-pine-green');
    $('#gift-mode-hint').textContent = cfg.hint;
    $('#m1-q1-input').placeholder = cfg.m1q1;
    $('#m1-q2-input').placeholder = cfg.m1q2;
    $('#m3-q1-input').placeholder = cfg.m3q1;
    $('#heart-msg-label').textContent = cfg.heartLabel;
    $('#letter-label').textContent = cfg.letterLabel;
    $('#real-gift-label').textContent = cfg.giftLabel;
    $('#real-gift-input').placeholder = cfg.giftPlaceholder;
  }));

  /* ---------- chọn đáp án đúng A/B/C/D ---------- */
  $$('[data-correct-group]').forEach(group => {
    const btns = $$('.quiz-opt', group), strong = $('.correct-label strong', group);
    btns.forEach(btn => btn.addEventListener('click', () => {
      btns.forEach(b => {
        b.setAttribute('aria-pressed', 'false');
        b.classList.remove('bg-pine-green'); b.classList.add('bg-winter-surface-high');
      });
      btn.setAttribute('aria-pressed', 'true');
      btn.classList.remove('bg-winter-surface-high'); btn.classList.add('bg-pine-green');
      strong.textContent = btn.dataset.ans;
    }));
  });

  /* ---------- tải ảnh đôi (thu nhỏ còn tối đa 900px để nhẹ) ---------- */
  function shrink(file, max = 900) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = reject;
      r.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.82));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  $$('[data-photo-slot]').forEach(slot => {
    const idx = Number(slot.dataset.photoSlot) - 1;
    const input = $('.photo-input', slot), preview = $('.photo-preview', slot), empty = $('.photo-empty', slot);
    $('.upload-slot-btn', slot).addEventListener('click', () => input.click());
    input.addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const data = await shrink(f);
        state.photos[idx] = data;
        preview.src = data; preview.classList.remove('hidden'); empty.classList.add('hidden');
      } catch (_) { toast('Không đọc được ảnh, thử ảnh khác nhé'); }
    });
  });

  /* ---------- thu thập + kiểm tra form ---------- */
  function readQuestions(sectionKey) {
    return $$(`[data-correct-group^="${sectionKey}_"]`).map(g => ({
      question: $('[data-q]', g).value.trim(),
      options: $$('[data-opt]', g).map(i => i.value.trim()),
      correct: $('.correct-label strong', g).textContent.trim()
    }));
  }
  function collect() {
    return {
      package: state.pkg,
      mode: state.mode,
      screen1: readQuestions('m1'),
      screen3: readQuestions('m3'),
      photos: state.photos.slice(),
      heartMessage: $('#heart-msg-input').value.trim(),
      letter: $('#letter-input').value.trim(),
      realGift: $('#real-gift-input').value.trim()
    };
  }
  function validate(o) {
    const bad = (list, name) => {
      for (let i = 0; i < list.length; i++) {
        if (!list[i].question || list[i].options.some(x => !x)) return `${name}: câu ${i + 1} chưa điền đủ câu hỏi và 4 đáp án`;
      }
      return '';
    };
    return bad(o.screen1, 'Màn 1') || bad(o.screen3, 'Màn 3') ||
      (o.photos.some(p => !p) ? 'Hãy tải đủ 2 ảnh đôi' : '') ||
      (!o.heartMessage ? 'Chưa có lời nhắn trái tim' : '') ||
      (!o.letter ? 'Chưa có nội dung thư tay' : '') ||
      (!o.realGift ? 'Chưa bật mí quà thật' : '');
  }

  /* ---------- màn thanh toán ---------- */
  function randomMemo() {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = 'NOEL';
    for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }
  function renderPay(order) {
    const p = NOEL_CONFIG.packages[order.package], b = NOEL_CONFIG.bank;
    $('#pay-pkg').textContent = p.title;
    $('#pay-amount').textContent = fmt(p.price);
    $('#bank-name').textContent = b.bankName;
    $('#bank-acc').textContent = b.account || '(chưa cấu hình)';
    $('#bank-memo').textContent = order.memo;
    const img = $('#qr-img');
    if (b.account) {
      img.src = `https://img.vietqr.io/image/${encodeURIComponent(b.bankId)}-${encodeURIComponent(b.account)}-compact2.png` +
        `?amount=${p.price}&addInfo=${encodeURIComponent(order.memo)}` +
        (b.accountName ? `&accountName=${encodeURIComponent(b.accountName)}` : '');
    } else {
      img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#fff"/>' +
        '<text x="100" y="96" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#0B132B">Chưa điền số tài khoản</text>' +
        '<text x="100" y="116" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#555">sửa NOEL_CONFIG.bank</text></svg>');
    }
  }

  const submitBtn = $('#submit-quiz-btn');
  submitBtn.addEventListener('click', async () => {
    const order = collect();
    const err = validate(order);
    if (err) { toast(err); return; }
    order.memo = randomMemo();
    submitBtn.disabled = true;
    try {
      if (NoelUI.hooks.createOrder) {
        const res = await NoelUI.hooks.createOrder(order);
        if (res && res.memo) order.memo = res.memo;
        if (res && res.orderId) order.orderId = res.orderId;
      }
    } catch (e) {
      toast('Không tạo được đơn, thử lại nhé'); submitBtn.disabled = false; return;
    }
    submitBtn.disabled = false;
    state.order = order; NoelUI.order = order;
    renderPay(order);
    show('pay');
  });

  function copy(text, okMsg) {
    const done = () => toast(okMsg);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else done();
  }
  $('#copy-stk-btn').addEventListener('click', () => NOEL_CONFIG.bank.account && copy(NOEL_CONFIG.bank.account, 'Đã chép số tài khoản'));
  $('#copy-memo-btn').addEventListener('click', () => state.order && copy(state.order.memo, 'Đã chép nội dung chuyển khoản'));
  $('#copy-link-btn').addEventListener('click', () => copy($('#game-link-text').textContent, 'Đã chép link game'));

  const paidBtn = $('#paid-btn'), paidLabel = $('#paid-btn-label'), badge = $('#status-badge'), desc = $('#link-desc');

  function unlock(url) {
    paidBtn.classList.remove('bg-christmas-red', 'hover:bg-christmas-red-hover'); paidBtn.classList.add('bg-pine-green');
    paidLabel.textContent = 'Đã xác nhận thanh toán';
    badge.textContent = 'Đã mở khóa';
    badge.classList.remove('bg-winter-surface-high', 'text-frost-muted'); badge.classList.add('bg-pine-green', 'text-snow-white');
    desc.textContent = 'Thanh toán thành công! Chúc hai bạn chơi thật vui:';
    $('#game-link-text').textContent = url;
    $('#game-link-open').href = url;
    $('#unlocked-box').hidden = false;
  }

  paidBtn.addEventListener('click', async () => {
    if (!state.order) return;
    paidBtn.disabled = true; paidLabel.textContent = 'Đang kiểm tra...';
    badge.textContent = 'Đang kiểm tra';
    try {
      const res = NoelUI.hooks.confirmPaid ? await NoelUI.hooks.confirmPaid(state.order) : null;
      if (res && res.url) { unlock(res.url); return; }
    } catch (_) { /* rơi xuống phần chờ */ }
    // Chưa có xác nhận từ server -> KHÔNG tự mở khóa link.
    paidBtn.disabled = false; paidLabel.textContent = 'Kiểm tra lại';
    badge.textContent = 'Chờ chuyển khoản';
    toast('Chưa thấy tiền về, đợi ít phút rồi bấm kiểm tra lại nhé');
  });

  /* ---------- API cho phần server ---------- */
  const NoelUI = window.NoelUI = {
    config: NOEL_CONFIG,
    order: null,
    show, unlock,
    /* Nối server ở đây:
         NoelUI.hooks.createOrder = async (order) => { ... return { orderId, memo }; }
         NoelUI.hooks.confirmPaid = async (order) => { ... return { url: 'https://.../play.html?id=...' }  // chỉ khi đã nhận tiền
    */
    hooks: {}
  };
})();
