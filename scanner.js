/* Oshxona — сканер QR: камера (BarcodeDetector -> jsQR) */
'use strict';

const ScanUI = {
  stopFn: null,
  async open(onResult) {
    // полноэкранный сканер в стиле камеры iOS
    const scr = document.createElement('div');
    scr.className = 'scan-screen';
    scr.innerHTML =
      '<video playsinline muted></video>' +
      '<div class="scan-top">' +
      '  <button class="close">' + IC.close + '</button>' +
      '  <div class="lbl">Наведите на QR-код заказа</div>' +
      '  <div style="width:34px"></div>' +
      '</div>' +
      '<div class="scan-msg"></div>' +
      '<div class="scan-window"><div class="scan-line"></div><div class="c3"></div><div class="c4"></div></div>' +
      '<div class="scan-bottom">' +
      '  <button class="btn" id="scan-manual">Ввести код вручную</button>' +
      '</div>';
    document.getElementById('overlay-root').appendChild(scr);
    const video = $('video', scr);
    const msg = $('.scan-msg', scr);
    let stopped = false;
    let lastText = null, lastAt = 0;

    const close = () => {
      if (stopped) return;
      stopped = true;
      if (this.stopFn) { try { this.stopFn(); } catch (e) {} this.stopFn = null; }
      scr.remove();
    };
    $('.close', scr).onclick = () => close();
    $('#scan-manual', scr).onclick = () => {
      close();
      manualCodeSheet(onResult);
    };

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
    } catch (e) {
      close();
      confirmAction('Нет доступа к камере',
        'Разрешите камеру в настройках браузера, чтобы сканировать QR. Или введите код заказа вручную.',
        'Ввести код вручную', () => manualCodeSheet(onResult));
      return;
    }
    video.srcObject = stream;
    video.setAttribute('autoplay', '');
    video.setAttribute('muted', '');
    try { await video.play(); } catch (e) {}
    this.stopFn = () => { stream.getTracks().forEach(t => t.stop()); };

    const handle = async (text) => {
      if (!text) return;
      const nowT = Date.now();
      if (text === lastText && nowT - lastAt < 1600) return;
      lastText = text; lastAt = nowT;
      haptic(30);
      const data = parseScanText(text);
      if (!data) {
        msg.textContent = 'Это не QR-код заказа';
        setTimeout(() => { if (!stopped) msg.textContent = ''; }, 1500);
        return;
      }
      close();
      try {
        const resp = await API.post('/api/orders/redeem', { code: data.code, sig: data.sig });
        onResult(data, resp);
      } catch (e) {
        toast(apiErrText(e));
        haptic(60);
      }
    };

    // путь 1: BarcodeDetector (Chrome на Android — быстрый)
    if ('BarcodeDetector' in window) {
      try {
        const fmts = await BarcodeDetector.getSupportedFormats();
        if (fmts.includes('qr_code')) {
          const det = new BarcodeDetector({ formats: ['qr_code'] });
          const tick = async () => {
            if (stopped) return;
            try {
              const codes = await det.detect(video);
              if (codes.length && codes[0].rawValue) await handle(codes[0].rawValue);
            } catch (e) { /* кадр не готов */ }
            setTimeout(tick, 180);
          };
          tick();
          return;
        }
      } catch (e) { /* упадём в jsQR */ }
    }
    // подгрузка jsQR для fallback (лениво)
    try { await loadScript('vendor/jsQR.js?v=3'); } catch (e) {}
    // путь 2: jsQR по кадрам canvas
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (stopped) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth) {
        const w = 380, h = Math.round(380 * video.videoHeight / video.videoWidth);
        cv.width = w; cv.height = h;
        ctx.drawImage(video, 0, 0, w, h);
        const img = ctx.getImageData(0, 0, w, h);
        try {
          const res = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
          if (res && res.data) handle(res.data);
        } catch (e) {}
      }
      setTimeout(tick, 220);
    };
    tick();
  },
};

/* разбирает содержимое QR: {t:'oshxona',c,s} или просто 6-значный код */
function parseScanText(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (t.startsWith('{')) {
    try {
      const j = JSON.parse(t);
      if (j.t === 'oshxona' && j.c) return { code: String(j.c).toUpperCase(), sig: String(j.s || '') };
    } catch (e) { return null; }
    return null;
  }
  if (/^[A-HJ-NP-Z2-9]{6}$/i.test(t)) return { code: t.toUpperCase(), sig: '' };
  return null;
}

/* ручной ввод кода заказа */
function manualCodeSheet(onResult) {
  const { close } = sheet(
    '<div class="sheet-title">Код заказа</div>' +
    '<div class="field">' +
    '  <input id="mc-in" inputmode="latin" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="Например: K7QX2M" style="letter-spacing:.12em;font-weight:600;font-size:18px">' +
    '</div>' +
    '<div class="form-err" id="mc-err"></div>' +
    '<button class="btn" id="mc-ok">Найти заказ</button>'
  );
  const inp = $('#mc-in');
  setTimeout(() => inp.focus(), 350);
  inp.onkeydown = e => { if (e.key === 'Enter') $('#mc-ok').click(); };
  inp.oninput = () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  const go = async () => {
    const code = inp.value.trim();
    const err = $('#mc-err');
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      err.textContent = 'Код состоит из 6 символов';
      err.classList.add('show');
      return;
    }
    err.classList.remove('show');
    $('#mc-ok').disabled = true;
    try {
      const d = await API.post('/api/orders/redeem', { code, sig: '' });
      close();
      onResult({ code, sig: '' }, d);
    } catch (e) {
      $('#mc-ok').disabled = false;
      err.textContent = apiErrText(e);
      err.classList.add('show');
      haptic(60);
    }
  };
  $('#mc-ok').onclick = go;
}
