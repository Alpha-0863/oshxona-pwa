/* Oshxona — экраны: вход, студент, кассир, админ */
'use strict';

/* ============================== каркас экрана ============================== */
function screenView(build) {
  const v = { el: null };
  v.render = function () {
    const scr = document.createElement('div');
    scr.className = 'screen';
    v.el = scr;
    build(scr, v);
    return scr;
  };
  return v;
}
function navBarHtml(title, opts) {
  opts = opts || {};
  return '<div class="navbar"><div class="side">' +
    (opts.back ? '<button class="nav-btn" data-act="back">' + IC.back + '</button>' : '') +
    (opts.left || '') +
    '</div><div class="title">' + esc(title) + '</div>' +
    '<div class="side right">' + (opts.right || '') + '</div></div>';
}
function bindNavBar(scr, view) {
  const b = $('[data-act="back"]', scr);
  if (b) b.onclick = () => Nav.pop();
}

/* ============================== ВХОД ============================== */
function renderLogin() {
  Nav.reset([screenView((scr) => {
    scr.innerHTML =
      '<div class="content" style="padding:0 22px">' +
      '  <div class="center-logo">' + LOGO +
      '    <h1>' + esc(S.boot.settings.app_name || 'Oshxona') + '</h1>' +
      '    <p>Заказ еды в столовой</p>' +
      '  </div>' +
      '  <div class="field"><input id="lg-login" autocapitalize="none" autocomplete="username" placeholder="Логин"></div>' +
      '  <div class="field"><input id="lg-pass" type="password" autocomplete="current-password" placeholder="Пароль"></div>' +
      '  <div class="form-err" id="lg-err"></div>' +
      '  <button class="btn" id="lg-go">Войти</button>' +
      '  <div style="text-align:center;margin-top:18px"><button class="link" id="lg-reg">Создать аккаунт студента</button></div>' +
      (S.mode === 'demo'
        ? '<div style="text-align:center;margin-top:26px;font-size:12px;color:var(--txt2);line-height:1.7">Демо-доступ:<br>student / student123 · kassa1 / kassa123 · admin / admin123</div>'
        : '') +
      '</div>' +
      '<div class="version">' + esc(S.boot.settings.app_name || 'Oshxona') + ' · ' +
      '<span class="mode-tag ' + (S.mode === 'server' || S.mode === 'supabase' ? 'server' : '') + '"><span class="dot"></span>' +
      (S.mode === 'supabase' ? 'Supabase' : (S.mode === 'server' ? 'Сервер' : 'Демо-режим')) + '</span></div>';
    const err = $('#lg-err', scr);
    const go = async () => {
      const login = $('#lg-login', scr).value.trim();
      const pass = $('#lg-pass', scr).value;
      err.classList.remove('show');
      if (!login || !pass) { err.textContent = 'Введите логин и пароль'; err.classList.add('show'); return; }
      const btn = $('#lg-go', scr);
      btn.disabled = true;
      btn.innerHTML = '<div class="spinner"></div>';
      try {
        const d = await API.post('/api/login', { login, password: pass });
        S.token = d.token;
        S.user = d.user;
        localStorage.setItem('oshxona.token', d.token);
        if (S.user.role === 'student' && S.user.building_id) {
          S.menuBuilding = S.user.building_id;
          localStorage.setItem('oshxona.building', String(S.menuBuilding));
        }
        haptic(15);
        openShell();
      } catch (e) {
        btn.disabled = false;
        btn.textContent = 'Войти';
        err.textContent = apiErrText(e);
        err.classList.add('show');
        haptic(60);
      }
    };
    $('#lg-go', scr).onclick = go;
    $('#lg-reg', scr).onclick = () => Nav.push(makeRegisterView());
    $('#lg-pass', scr).onkeydown = e => { if (e.key === 'Enter') go(); };
    $('#lg-login', scr).onkeydown = e => { if (e.key === 'Enter') $('#lg-pass', scr).focus(); };
    return scr;
  })]);
}

function makeRegisterView() {
  return screenView((scr) => {
    const bs = S.boot.buildings.filter(b => b.active);
    scr.innerHTML = navBarHtml('Регистрация', { back: true }) +
      '<div class="content" style="padding-top:16px">' +
      '  <div class="field"><input id="rg-name" placeholder="Имя и фамилия"></div>' +
      '  <div class="field"><input id="rg-login" autocapitalize="none" placeholder="Логин (латиница)"></div>' +
      '  <div class="field"><input id="rg-pass" type="password" placeholder="Пароль (от 6 символов)"></div>' +
      '  <div class="field"><input id="rg-pass2" type="password" placeholder="Повторите пароль"></div>' +
      '  <div class="field">' + IC.pin + '<div class="select-wrap"><select id="rg-building">' +
      bs.map(b => '<option value="' + b.id + '">' + esc(b.name) + '</option>').join('') +
      '  </select></div></div>' +
      '  <div class="form-err" id="rg-err"></div>' +
      '  <button class="btn" id="rg-go">Создать аккаунт</button>' +
      '</div>';
    bindNavBar(scr);
    const err = $('#rg-err', scr);
    $('#rg-go', scr).onclick = async () => {
      const name = $('#rg-name', scr).value.trim();
      const login = $('#rg-login', scr).value.trim();
      const p1 = $('#rg-pass', scr).value, p2 = $('#rg-pass2', scr).value;
      err.classList.remove('show');
      if (p1 !== p2) { err.textContent = 'Пароли не совпадают'; err.classList.add('show'); return; }
      const btn = $('#rg-go', scr);
      btn.disabled = true; btn.innerHTML = '<div class="spinner"></div>';
      try {
        const d = await API.post('/api/register', {
          name, login, password: p1, building_id: Number($('#rg-building', scr).value),
        });
        S.token = d.token; S.user = d.user;
        localStorage.setItem('oshxona.token', d.token);
        if (S.user.building_id) { S.menuBuilding = S.user.building_id; localStorage.setItem('oshxona.building', String(S.menuBuilding)); }
        haptic(15);
        openShell();
      } catch (e) {
        btn.disabled = false; btn.textContent = 'Создать аккаунт';
        err.textContent = apiErrText(e); err.classList.add('show');
      }
    };
    return scr;
  });
}

/* ============================== шелл по роли ============================== */
function openShell() {
  localStorage.setItem('oshxona.building', String(S.menuBuilding || S.user.building_id || ''));
  let tabs;
  if (S.user.role === 'student') {
    tabs = [
      { key: 'menu', title: 'Меню', icon: IC.menuTab, make: makeMenuView },
      { key: 'cart', title: 'Корзина', icon: IC.cart, make: makeCartView },
      { key: 'orders', title: 'Заказы', icon: IC.orders, make: makeOrdersView },
      { key: 'profile', title: 'Профиль', icon: IC.profile, make: makeProfileView },
    ];
  } else if (S.user.role === 'cashier') {
    tabs = [
      { key: 'scan', title: 'Сканер', icon: IC.scan, make: makeCashierScanView },
      { key: 'orders', title: 'Заказы', icon: IC.orders, make: makeCashierOrdersView },
      { key: 'topup', title: 'Баланс', icon: IC.wallet, make: makeTopUpView },
      { key: 'profile', title: 'Профиль', icon: IC.profile, make: makeProfileView },
    ];
  } else {
    tabs = [
      { key: 'stats', title: 'Обзор', icon: IC.chart, make: makeAdminStatsView },
      { key: 'amenu', title: 'Меню', icon: IC.menuTab, make: makeAdminMenuView },
      { key: 'users', title: 'Люди', icon: IC.users, make: makeAdminUsersView },
      { key: 'more', title: 'Ещё', icon: IC.gear, make: makeAdminMoreView },
    ];
  }
  Nav.reset([renderShell(tabs, 0)]);
}

function goTabByKey(key) {
  const root = Nav.current();
  if (!root || !root.tabs) return;
  const i = root.tabs.findIndex(t => t.key === key);
  if (i >= 0 && root.goTab) root.goTab(i);
}

/* ============================== СТУДЕНТ: меню ============================== */
let menuData = [];   // блюда текущего корпуса
let menuCat = 0;     // 0 = все

function makeMenuView() {
  return screenView((scr, view) => {
    scr.innerHTML =
      '<div class="menu-head" id="mn-head"><div class="large-title">Меню</div></div>' +
      '<div class="content" id="mn-holder"></div>';
    view.destroy = () => {};
    const head = $('#mn-head', scr);
    const holder = $('#mn-holder', scr);

    const renderBody = () => {
      const b = S.boot.buildings.find(x => x.id === Number(S.menuBuilding)) || S.boot.buildings[0];
      head.innerHTML =
        '<div class="large-title">Меню</div>' +
        '<button class="building-bar" id="mn-b">' + IC.pin +
        '  <b>' + esc(b ? b.name : 'Корпус') + '</b>' + IC.chev.replace('viewBox', 'style="transform:rotate(90deg)" viewBox') +
        '</button>' +
        '<div class="search">' + IC.search + '<input id="mn-q" placeholder="Поиск">' +
        '<button class="clear" id="mn-qc" style="display:none">✕</button></div>' +
        '<div class="section-gap" style="height:12px"></div>' +
        '<div class="chips" id="mn-cats"></div>';
      holder.innerHTML = '<div class="dish-feed" id="mn-list"></div><div style="height:130px"></div>';
      $('#mn-b', head).onclick = () => buildingPickerSheet(() => renderBody());
      // категории
      const cats = S.boot.categories;
      const catBar = $('#mn-cats', head);
      const mkChip = (label, cid) => {
        const c = document.createElement('button');
        c.className = 'chip' + (menuCat === cid ? ' active' : '');
        c.textContent = label;
        c.onclick = () => { menuCat = cid; renderBody(); };
        catBar.appendChild(c);
      };
      mkChip('Все', 0);
      cats.forEach(c => mkChip(c.name, c.id));
      const qInp = $('#mn-q', head);
      qInp.oninput = () => {
        $('#mn-qc', head).style.display = qInp.value ? 'block' : 'none';
        renderList();
      };
      $('#mn-qc', head).onclick = () => { qInp.value = ''; $('#mn-qc', head).style.display = 'none'; renderList(); };
      renderList();

      function renderList() {
        const q = qInp.value.trim().toLowerCase();
        const list = menuData.filter(d =>
          (menuCat === 0 || d.category_id === menuCat) &&
          (!q || d.name.toLowerCase().includes(q) || (d.description || '').toLowerCase().includes(q)));
        const box = $('#mn-list', holder);
        if (!list.length) {
          box.innerHTML = '<div class="empty">' + IC.dish + (q ? 'Ничего не найдено' : 'В этом корпусе пока пусто') + '</div>';
          return;
        }
        const items = cartFor(S.menuBuilding).items;
        box.innerHTML = list.map(d => {
          const qty = items[d.id] || 0;
          const buy = d.available
            ? '<button class="step minus' + (qty > 0 ? '' : ' off') + '" aria-label="Убрать одну">' + IC.minus + '</button>' +
              '<span class="price">' + money(d.price) + '</span>' +
              '<button class="step plus" aria-label="Добавить">' + IC.plus + '</button>'
            : '<span class="price">' + money(d.price) + '</span>';
          return '<div class="dish-card' + (d.available ? '' : ' unavailable') + '" data-id="' + d.id + '">' +
            '<div class="phwrap">' + imgHtml(d) +
            (d.available
              ? '<span class="qty-badge" style="display:' + (qty > 0 ? 'flex' : 'none') + '">' + qty + '</span>'
              : '') +
            '</div>' +
            '<div class="info">' +
            '  <div class="name">' + esc(d.name) + '</div>' +
            '  <div class="buy">' + buy + '</div>' +
            '</div>' +
            '</div>';
        }).join('');
        $$('.dish-card', box).forEach(card => {
          const id = Number(card.dataset.id);
          const d = list.find(x => x.id === id);
          if (!d || !d.available) return;
          const c = cartFor(S.menuBuilding);
          $('.step.plus', card).onclick = () => {
            c.items[id] = (c.items[id] || 0) + 1;
            saveCart();
            paintQty(card, c.items[id]);
            updateCartPill();
            haptic(10);
          };
          $('.step.minus', card).onclick = () => {
            if (!c.items[id]) return;
            c.items[id]--;
            if (c.items[id] <= 0) delete c.items[id];
            saveCart();
            paintQty(card, c.items[id] || 0);
            updateCartPill();
            haptic(10);
          };
        });
      }
      function paintQty(card, qty) {
        const badge = $('.qty-badge', card);
        if (badge) {
          badge.style.display = qty > 0 ? 'flex' : 'none';
          badge.textContent = qty;
        }
        const minus = $('.step.minus', card);
        if (minus) minus.classList.toggle('off', !(qty > 0));
      }
      updateCartPill();
    };

    const pill = document.createElement('button');
    pill.className = 'cart-pill';
    pill.style.display = 'none';
    scr.appendChild(pill);
    pill.onclick = () => goTabByKey('cart');
    function updateCartPill() {
      const n = cartCount(S.menuBuilding);
      if (n > 0) {
        const sum = cartTotal(S.menuBuilding, menuData);
        pill.style.display = 'flex';
        pill.innerHTML = '<b>' + n + ' ' + plural(n, 'позиция', 'позиции', 'позиций') + '</b>' +
          '<span>' + money(sum) + '</span><span style="font-weight:700">Корзина →</span>';
      } else pill.style.display = 'none';
    }

    const load = async () => {
      menuCat = 0;
      renderBody();
      const box = $('#mn-list', holder);
      box.innerHTML = '<div class="empty"><div class="spinner dark" style="margin:0 auto"></div></div>';
      try {
        const d = await API.get('/api/menu?building_id=' + S.menuBuilding);
        menuData = d.dishes;
        renderBody();
      } catch (e) {
        box.innerHTML = '<div class="empty">' + esc(apiErrText(e)) + '</div>';
      }
    };
    load();
    view.reload = load;
    return scr;
  });
}
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function buildingPickerSheet(onPick) {
  const bs = S.boot.buildings.filter(b => b.active);
  const { close } = sheet(
    '<div class="sheet-title">Корпус</div>' +
    '<div class="group">' + bs.map(b =>
      '<div class="row no-inset" data-id="' + b.id + '"><div class="grow"><div class="r-title">' + esc(b.name) + '</div>' +
      (b.address ? '<div class="r-sub">' + esc(b.address) + '</div>' : '') + '</div>' +
      '<span class="pick-check" style="color:var(--blue);width:20px;height:20px;display:' +
      (Number(b.id) === Number(S.menuBuilding) ? 'block' : 'none') + '">' + IC.check + '</span></div>').join('') +
    '</div>');
  $$('.row', $('.sheet-body')).forEach(r => {
    r.onclick = () => {
      const id = Number(r.dataset.id);
      const changed = id !== Number(S.menuBuilding);
      S.menuBuilding = id;
      localStorage.setItem('oshxona.building', String(id));
      close();
      if (onPick) onPick();
      if (changed) toast(bs.find(b => b.id === id).name);
    };
  });
}

/* ============================== СТУДЕНТ: корзина ============================== */
function makeCartView() {
  return screenView((scr, view) => {
    scr.innerHTML = '<div class="content" id="ct-holder"></div><div style="height:90px"></div>';
    const holder = $('#ct-holder', scr);
    let buildingMenu = [];

    const render = () => {
      const cart = cartFor(S.menuBuilding);
      const entries = Object.entries(cart.items).map(([id, q]) => ({
        dish: buildingMenu.find(d => d.id === Number(id)), q,
      })).filter(x => x.dish);
      const b = S.boot.buildings.find(x => x.id === Number(S.menuBuilding));
      const otherB = Object.keys(cartStore()).filter(bid =>
        Number(bid) !== Number(S.menuBuilding) && cartCount(Number(bid)) > 0);

      holder.innerHTML =
        '<div class="large-title">Корзина</div>' +
        '<button class="building-bar" id="ct-b">' + IC.pin +
        '  <b>' + esc(b ? b.name : '') + '</b>' + IC.chev.replace('viewBox', 'style="transform:rotate(90deg)" viewBox') +
        '</button>' +
        (otherB.length ? '<button class="card" id="ct-other" style="display:flex;justify-content:space-between;align-items:center;width:100%;margin-bottom:10px">' +
          '<span style="font-size:14px;color:var(--txt2)">Есть корзина в другом корпусе</span><span class="link">Перейти</span></button>' : '') +
        (entries.length
          ? '<div class="group">' + entries.map(e =>
            '<div class="cart-row" data-id="' + e.dish.id + '">' + imgHtml(e.dish) +
            '  <div class="info"><div class="name">' + esc(e.dish.name) + '</div>' +
            '  <div class="sum">' + money(e.dish.price) + ' × ' + e.q + ' = ' + money(e.dish.price * e.q) + '</div></div>' +
            '  <div class="stepper"><button data-act="minus">−</button><b>' + e.q + '</b><button data-act="plus">+</button></div>' +
            '</div>').join('') + '</div>' +
            '<div class="total-row"><span>Итого</span><span>' + money(cartTotal(S.menuBuilding, buildingMenu)) + '</span></div>' +
            '<button class="btn" id="ct-pay" style="margin-top:6px">Оплатить ' + money(cartTotal(S.menuBuilding, buildingMenu)) + '</button>'
          : '<div class="empty" style="margin-top:60px">' + IC.emptyCart + 'Корзина пуста<br><span style="font-size:13px">Выберите блюда в меню</span></div>') +
        '<div style="height:120px"></div>';

      $('#ct-b', holder).onclick = () => buildingPickerSheet(render);
      const ob = $('#ct-other', holder);
      if (ob) ob.onclick = () => {
        S.menuBuilding = Number(otherB[0]);
        localStorage.setItem('oshxona.building', String(S.menuBuilding));
        render();
      };
      $$('.cart-row', holder).forEach(row => {
        const id = Number(row.dataset.id);
        $('[data-act="plus"]', row).onclick = () => { cartFor(S.menuBuilding).items[id]++; saveCart(); render(); };
        $('[data-act="minus"]', row).onclick = () => {
          const c = cartFor(S.menuBuilding);
          c.items[id]--;
          if (c.items[id] <= 0) delete c.items[id];
          saveCart(); render();
        };
      });
      const pay = $('#ct-pay', holder);
      if (pay) pay.onclick = () => paymentSheet(cartTotal(S.menuBuilding, buildingMenu), () => render());
    };

    const load = async () => {
      holder.innerHTML = '<div class="large-title">Корзина</div><div class="empty"><div class="spinner dark" style="margin:0 auto"></div></div>';
      try {
        const d = await API.get('/api/menu?building_id=' + S.menuBuilding);
        buildingMenu = d.dishes;
        render();
      } catch (e) {
        holder.innerHTML = '<div class="large-title">Корзина</div><div class="empty">' + esc(apiErrText(e)) + '</div>';
      }
    };
    load();
    view.reload = load;
    return scr;
  });
}

/* ---- шторка оплаты ---- */
async function paymentSheet(total, onDone, existingOrder) {
  let balance = S.user.balance;
  let method = null;
  const enough = balance >= total;
  if (enough) method = 'balance'; else method = 'card';
  const rowHtml = (id, ic, bg, title, sub, subCls) =>
    '<div class="pay-method" data-m="' + id + '">' +
    '  <div class="ic" style="background:' + bg + '">' + ic + '</div>' +
    '  <div class="grow"><div class="t">' + title + '</div><div class="s ' + (subCls || '') + '">' + sub + '</div></div>' +
    '  <span class="check">' + IC.check + '</span></div>';

  const { close, el: shEl } = sheet(
    '<div class="sheet-title">Оплата</div>' +
    '<div class="group">' +
    rowHtml('balance', IC.wallet, 'rgba(0,122,255,.12)', 'С баланса', 'Доступно: ' + money(balance),
      enough ? '' : 'lack') +
    rowHtml('card', IC.card, 'rgba(52,199,89,.13)', 'Демо-карта', '•••• 4242 · тестовая оплата') +
    '</div>' +
    '<div style="height:14px"></div>' +
    '<div class="total-row" style="padding:2px 4px 10px"><span>К оплате</span><span>' + money(total) + '</span></div>' +
    '<button class="btn" id="pm-go">Оплатить</button><div style="height:8px"></div>');
  const root = $('.sheet-body', shEl);

  const paint = () => {
    $$('.pay-method', root).forEach(r => r.classList.toggle('sel', r.dataset.m === method));
  };
  $$('.pay-method', root).forEach(r => {
    r.onclick = () => { method = r.dataset.m; paint(); haptic(8); };
  });
  paint();

  $('#pm-go', root).onclick = async () => {
    const btn = $('#pm-go', root);
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div>';
    try {
      let orderId = existingOrder && existingOrder.id;
      if (!orderId) {
        // корзина: сначала создаём заказ, потом оплачиваем
        const items = Object.entries(cartFor(S.menuBuilding).items)
          .map(([dishId, qty]) => ({ dish_id: Number(dishId), qty }));
        const created = await API.post('/api/orders', {
          building_id: Number(S.menuBuilding), items,
        });
        orderId = created.order.id;
      }
      const d = await API.post('/api/orders/' + orderId + '/pay', { method });
      close();
      if (S.user) S.user.balance = d.balance != null ? d.balance : S.user.balance;
      haptic([30, 40, 30]);
      if (!existingOrder) {
        cartFor(S.menuBuilding).items = {};
        saveCart();
      }
      Nav.push(makeSuccessView(d.order));
      if (onDone) onDone();
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Оплатить';
      toast(apiErrText(e));
      haptic(60);
    }
  };
}

/* ---- экран успеха ---- */
function makeSuccessView(order) {
  return screenView((scr) => {
    scr.innerHTML =
      '<div class="success-wrap">' +
      '  <div class="check-anim">' + IC.check + '</div>' +
      '  <div style="font-size:26px;font-weight:700;margin-top:22px;letter-spacing:-.02em">Оплачено</div>' +
      '  <div style="font-size:17px;color:var(--txt2);margin-top:6px">' + money(order.total) + '</div>' +
      '  <div class="pill green" style="margin-top:16px"><span class="dot"></span>' + esc(order.code) + '</div>' +
      '  <div style="width:100%;max-width:320px;margin-top:34px">' +
      '    <button class="btn" id="sc-qr">Показать QR-код</button>' +
      '    <div style="height:10px"></div>' +
      '    <button class="btn gray" id="sc-done">Готово</button>' +
      '  </div>' +
      '</div>';
    $('#sc-qr', scr).onclick = () => {
      Nav.pop();
      Nav.push(makeOrderDetailView(order.id));
    };
    $('#sc-done', scr).onclick = () => {
      Nav.pop();
      goTabByKey('orders');
    };
    return scr;
  });
}

/* ============================== СТУДЕНТ: заказы ============================== */
function statusPill(status) {
  const st = STATUS[status] || STATUS.created;
  return '<span class="pill ' + st.pill + '"><span class="dot"></span>' + st.txt + '</span>';
}
function orderCardHtml(o) {
  const names = o.items || [];
  const preview = names.slice(0, 3).map(i => esc(i.name) + ' × ' + i.qty).join(', ') +
    (names.length > 3 ? ' и ещё ' + (names.length - 3) : '');
  return '<div class="order-card" data-id="' + o.id + '">' +
    '<div class="head"><b>Заказ ' + esc(o.code) + '</b>' + statusPill(o.status) + '</div>' +
    '<div class="order-items">' + (preview || '—') + '</div>' +
    '<div class="order-foot"><span class="ios-date">' + fmtTime(o.created_at) + ' · ' + esc(o.building_name) + '</span>' +
    '<span class="sum">' + money(o.total) + '</span></div></div>';
}

function makeOrdersView() {
  return screenView((scr, view) => {
    scr.innerHTML = '<div class="content" id="od-holder"><div class="large-title">Заказы</div></div>';
    const holder = $('#od-holder', scr);
    const load = async () => {
      holder.innerHTML = '<div class="large-title">Заказы</div><div class="empty"><div class="spinner dark" style="margin:0 auto"></div></div>';
      try {
        const d = await API.get('/api/orders');
        const orders = d.orders;
        if (!orders.length) {
          holder.innerHTML = '<div class="large-title">Заказы</div><div class="empty" style="margin-top:60px">' + IC.emptyOrders + 'Заказов пока нет</div>';
          return;
        }
        holder.innerHTML = '<div class="large-title">Заказы</div>' +
          orders.map(orderCardHtml).join('') + '<div style="height:90px"></div>';
        $$('.order-card', holder).forEach(c => {
          c.onclick = () => Nav.push(makeOrderDetailView(Number(c.dataset.id)));
        });
      } catch (e) {
        holder.innerHTML = '<div class="large-title">Заказы</div><div class="empty">' + esc(apiErrText(e)) + '</div>';
      }
    };
    load();
    view.reload = load;
    view.willResume = () => load();
    return scr;
  });
}

function makeOrderDetailView(orderId) {
  return screenView((scr, view) => {
    scr.innerHTML = '<div id="ord-body"></div>';
    const body = $('#ord-body', scr);
    let order = null;
    const render = () => {
      if (!order) return;
      const canPay = order.status === 'created';
      const showQR = order.status === 'paid';
      body.innerHTML = navBarHtml('Заказ ' + order.code, { back: true }) +
        '<div class="content" style="padding-top:14px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;padding:0 2px 12px">' +
        statusPill(order.status) +
        '<span class="ios-date">' + fmtDateLong(order.created_at) + '</span></div>' +
        (showQR
          ? '<div class="qr-card"><canvas id="qr-cv"></canvas>' +
            '<div class="qr-code">' + esc(order.code) + '</div>' +
            '<div class="qr-hint">Покажите этот QR-код кассиру</div></div>'
          : '') +
        (canPay
          ? '<div class="card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">' +
            '<div><div style="font-weight:600;font-size:16px">Заказ не оплачен</div>' +
            '<div style="font-size:13px;color:var(--txt2);margin-top:2px">Оплатите, чтобы получить QR-код</div></div>' +
            '<button class="btn small" id="ord-pay" style="background:var(--green)">Оплатить</button></div>'
          : '') +
        '<div class="section-label">Состав заказа · ' + esc(order.building_name) + '</div>' +
        '<div class="group">' +
        (order.items || []).map(i =>
          '<div class="row"><img class="thumb" src="' + (i.image || placeholderImg('')) + '" alt="">' +
          '<div class="grow"><div class="r-title">' + esc(i.name) + '</div>' +
          '<div class="r-sub">' + money(i.price) + ' × ' + i.qty + '</div></div>' +
          '<div class="r-value strong">' + money(i.price * i.qty) + '</div></div>').join('') +
        '<div class="row no-inset"><div class="grow"><div class="r-title">Итого</div></div>' +
        '<div class="r-value strong" style="font-size:17px">' + money(order.total) + '</div></div>' +
        '</div>' +
        (order.status !== 'created' && order.status !== 'cancelled'
          ? '<div class="section-label">Чек</div><div class="group">' +
            '<div class="row" id="ord-receipt"><div class="grow"><div class="r-title">Электронный чек</div>' +
            '<div class="r-sub">№ ' + esc(order.receipt_no || '—') + (order.pay_method ? ' · ' + PAY_METHODS[order.pay_method] : '') + '</div></div>' +
            '<span class="chev"></span></div></div>'
          : '') +
        (order.status === 'issued' && order.issued_at
          ? '<div class="ios-date" style="padding:10px 4px">Выдан ' + fmtTime(order.issued_at) + '</div>' : '') +
        (order.status === 'created'
          ? '<div style="margin-top:16px"><button class="btn red" id="ord-cancel">Отменить заказ</button></div>' : '') +
        '<div style="height:40px"></div>' +
        '</div>';
      bindNavBar(scr, view);
      const rRow = $('#ord-receipt', body);
      if (rRow) rRow.onclick = () => Nav.push(makeReceiptView(order));
      if (showQR) drawQR($('#qr-cv', body), orderQRText(order), 220);
      const payBtn = $('#ord-pay', body);
      if (payBtn) payBtn.onclick = () => paymentSheet(order.total, reload, order);
      const cancelBtn = $('#ord-cancel', body);
      if (cancelBtn) cancelBtn.onclick = () => confirmAction('Отменить заказ?',
        'Заказ ' + order.code + ' будет отменён', 'Отменить', async () => {
          try {
            await API.post('/api/orders/' + order.id + '/cancel');
            toast('Заказ отменён');
            reload();
          } catch (e) { toast(apiErrText(e)); }
        }, true);
    };
    const reload = async () => {
      try {
        const d = await API.get('/api/orders/' + orderId);
        order = d.order;
        render();
      } catch (e) {
        body.innerHTML = navBarHtml('Заказ', { back: true }) +
          '<div class="content"><div class="empty">' + esc(apiErrText(e)) + '</div></div>';
        bindNavBar(scr, view);
      }
    };
    reload();
    view.willResume = () => reload();
    return scr;
  });
}

/* ============================== электронный чек ============================== */
function makeReceiptView(order) {
  return screenView((scr, view) => {
    const rows = (order.items || []).map(i =>
      '<div class="receipt-row"><span>' + esc(i.name) + ' × ' + i.qty + '</span><b>' + money(i.price * i.qty) + '</b></div>').join('');
    scr.innerHTML = navBarHtml('Чек', { back: true }) +
      '<div class="content" style="padding-top:14px">' +
      '<div class="card" style="padding:18px 16px">' +
      '  <div style="text-align:center;font-weight:700;font-size:17px;letter-spacing:-.01em">' + esc(S.boot.settings.app_name || 'Oshxona') + '</div>' +
      '  <div style="text-align:center;font-size:12px;color:var(--txt2);margin-top:2px">Столовая · ' + esc(order.building_name) + '</div>' +
      '  <div class="dashed-sep"></div>' +
      '  <div class="receipt-row"><span>Чек №</span><b>' + esc(order.receipt_no || '—') + '</b></div>' +
      '  <div class="receipt-row"><span>Дата</span><b>' + fmtDateLong(order.paid_at || order.created_at) + '</b></div>' +
      '  <div class="receipt-row"><span>Заказ</span><b>' + esc(order.code) + '</b></div>' +
      '  <div class="receipt-row"><span>Покупатель</span><b>' + esc(order.student_name) + '</b></div>' +
      '  <div class="dashed-sep"></div>' + rows +
      '  <div class="dashed-sep"></div>' +
      '  <div class="receipt-row" style="font-size:17px"><span>Итого</span><b>' + money(order.total) + '</b></div>' +
      '  <div class="receipt-row"><span>Оплата</span><b>' + (PAY_METHODS[order.pay_method] || '—') + '</b></div>' +
      '  <div class="dashed-sep"></div>' +
      '  <div style="text-align:center;font-size:13px;color:var(--txt2)">Статус: ' + (STATUS[order.status] || {}).txt + ' · Спасибо за покупку!</div>' +
      '</div>' +
      '<button class="btn gray" id="rc-pdf" style="margin-top:14px">Сохранить PDF</button>' +
      '<div style="height:40px"></div></div>';
    bindNavBar(scr, view);
    $('#rc-pdf', scr).onclick = () => printReceipt(order);
    return scr;
  });
}
function printReceipt(order) {
  const curS = cur();
  const m = n => fmtNum(n) + ' ' + curS;
  const rows = (order.items || []).map(i =>
    '<tr><td>' + esc(i.name) + ' × ' + i.qty + '</td><td style="text-align:right">' + m(i.price * i.qty) + '</td></tr>').join('');
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Чек ' + esc(order.receipt_no || '') + '</title>' +
    '<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:360px;margin:24px auto;color:#000;padding:0 16px}' +
    'h2{text-align:center;margin:4px 0}.sub{text-align:center;color:#555;font-size:13px}' +
    'table{width:100%;border-collapse:collapse;margin:12px 0}td{padding:5px 0;font-size:14px;border-bottom:1px dashed #ccc}' +
    '.tot{font-size:17px;font-weight:700}.meta{font-size:13px;color:#333;line-height:1.7}</style></head><body>' +
    '<h2>' + esc(S.boot.settings.app_name || 'Oshxona') + '</h2>' +
    '<div class="sub">Столовая · ' + esc(order.building_name) + '</div>' +
    '<div class="meta">Чек № ' + esc(order.receipt_no || '—') + '<br>Дата: ' + fmtDateLong(order.paid_at || order.created_at) +
    '<br>Заказ: ' + esc(order.code) + '<br>Покупатель: ' + esc(order.student_name) + '</div>' +
    '<table>' + rows +
    '<tr><td class="tot">Итого</td><td class="tot" style="text-align:right">' + m(order.total) + '</td></tr>' +
    '<tr><td>Оплата</td><td style="text-align:right">' + (PAY_METHODS[order.pay_method] || '') + '</td></tr></table>' +
    '<div class="sub">' + (STATUS[order.status] || {}).txt + ' · Спасибо за покупку!</div>' +
    '</body></html>';
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => { try { f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 60000); };
}

/* ============================== СТУДЕНТ: профиль ============================== */
function makeProfileView() {
  return screenView((scr, view) => {
    const u = S.user;
    const b = (S.boot.buildings || []).find(x => x.id === Number(u.building_id));
    scr.innerHTML =
      '<div class="content" style="padding-top:0">' +
      '  <div class="large-title">Профиль</div>' +
      '  <div class="card" style="display:flex;align-items:center;gap:14px">' +
      '    <div class="avatar">' + esc(initials(u.name)) + '</div>' +
      '    <div style="flex:1;min-width:0"><div style="font-size:18px;font-weight:700;letter-spacing:-.01em">' + esc(u.name) + '</div>' +
      '    <div style="font-size:14px;color:var(--txt2);margin-top:2px">@' + esc(u.login) + '</div></div>' +
      '    <span class="pill ' + (u.role === 'admin' ? 'orange' : u.role === 'cashier' ? 'blue' : 'green') + '">' +
      (u.role === 'admin' ? 'Админ' : u.role === 'cashier' ? 'Кассир' : 'Студент') + '</span>' +
      '  </div>' +
      (u.role === 'student'
        ? '<div class="section-label">Баланс</div>' +
          '<div class="card" style="display:flex;align-items:center;justify-content:space-between">' +
          '<div><div style="font-size:24px;font-weight:700;letter-spacing:-.02em">' + money(u.balance) + '</div>' +
          '<div style="font-size:13px;color:var(--txt2);margin-top:2px">Пополнить может кассир или админ</div></div>' +
          '<div class="ic" style="width:40px;height:40px;border-radius:12px;background:rgba(0,122,255,.12);color:var(--blue);display:flex;align-items:center;justify-content:center">' + IC.wallet + '</div>' +
          '</div>'
        : '') +
      '  <div class="section-label">Настройки</div>' +
      '  <div class="group">' +
      (u.role === 'student'
        ? '<div class="row" id="pf-building">' + IC.pin +
          '<div class="grow"><div class="r-title">Мой корпус</div></div>' +
          '<div class="r-value">' + esc(b ? b.name : '—') + '</div><span class="chev"></span></div>'
        : (u.building_id
          ? '<div class="row">' + IC.pin + '<div class="grow"><div class="r-title">Корпус кассы</div></div>' +
            '<div class="r-value">' + esc(b ? b.name : '—') + '</div></div>'
          : '')) +
      '  <div class="row"><div class="grow"><div class="r-title">Режим подключения</div></div>' +
      '  <div class="r-value">' + (S.mode === 'server' ? 'Сервер' : 'Демо') + '</div></div>' +
      (!isStandalone()
        ? '  <div class="row" id="pf-inst">' + IC.install +
          '  <div class="grow"><div class="r-title">Установить приложение</div>' +
          '  <div class="r-sub">Ярлык на рабочем столе, как обычное приложение</div></div>' +
          '  <span class="chev"></span></div>'
        : '') +
      '  </div>' +
      '  <div class="section-gap"></div>' +
      '  <div class="group"><div class="row" id="pf-out">' + IC.logout +
      '  <div class="grow"><div class="r-title" style="color:var(--red)">Выйти</div></div></div></div>' +
      '  <div style="height:100px"></div>' +
      '</div>';
    const bl = $('#pf-building', scr);
    if (bl) bl.onclick = () => {
      buildingPickerSheet(() => {
        // после смены корпуса обновим профиль и меню
        S.user.building_id = S.menuBuilding;
        const root = Nav.current();
        if (root && root.goTab) root.goTab(root.tab);
      });
    };
    $('#pf-out', scr).onclick = () => confirmAction('Выйти из аккаунта?', '', 'Выйти', async () => {
      try { await API.post('/api/logout'); } catch (e) {}
      S.token = null; S.user = null;
      localStorage.removeItem('oshxona.token');
      renderLogin();
    }, true);
    const inst = $('#pf-inst', scr);
    if (inst) inst.onclick = async () => {
      const ok = canInstall() ? await promptInstall() : false;
      if (ok) toast('Приложение установлено');
      else installHintSheet();
    };
    return scr;
  });
}

/* подсказка об установке PWA (когда системный баннер недоступен) */
function installHintSheet() {
  const httpsO = httpsOrigin();
  const onHttps = location.protocol === 'https:';
  const step1 = onHttps
    ? '1. Сертификат: вы уже открыли приложение по HTTPS — всё готово.'
    : (httpsO
      ? '1. В браузере вручную впишите HTTPS-адрес сервера (отличается портом на 1): <b>' + esc(httpsO) + '</b><br>Chrome предупредит о сертификате — «Дополнительно» → «Перейти на сайт». Камера сканера и установка работают только по этому адресу.'
      : '1. Откройте HTTPS-адрес сервера (сервер печатает его при запуске; порт на 1 больше HTTP).');
  const html =
    '<div class="sheet-title">Как установить</div>' +
    '<div style="font-size:15px;line-height:1.6;color:var(--txt);padding-bottom:6px">' + step1 +
    '<br>2. Меню Chrome (⋮) → <b>«Установить приложение»</b> (или «Добавить на главный экран»).<br>' +
    '3. Иконка Oshxona появится на рабочем столе — открывается на весь экран.</div>' +
    '<div class="ios-date" style="padding:2px 2px 12px">Текущий адрес: ' + esc(location.origin) + '</div>' +
    (!onHttps && httpsO ? '<button class="btn" id="ih-go">Перейти по HTTPS</button><div style="height:10px"></div>' : '') +
    '<button class="btn gray" id="ih-close">Понятно</button><div style="height:8px"></div>';
  const { close, el: shEl } = sheet(html);
  const root = $('.sheet-body', shEl);
  const go = $('#ih-go', root);
  if (go) go.onclick = () => { location.href = httpsO; };
  $('#ih-close', root).onclick = () => close();
}

/* ============================== КАССИР ============================== */
function showCashierOrder(data, onChange) {
  const o = data.order;
  const unpaid = data.unpaid;
  const rows = (o.items || []).map(i =>
    '<div class="row"><img class="thumb" src="' + (i.image || placeholderImg('')) + '" alt="">' +
    '<div class="grow"><div class="r-title">' + esc(i.name) + '</div>' +
    '<div class="r-sub">' + money(i.price) + ' × ' + i.qty + '</div></div>' +
    '<div class="r-value strong">' + money(i.price * i.qty) + '</div></div>').join('');
  let statusHtml;
  if (unpaid) statusHtml = '<div class="card" style="display:flex;gap:10px;align-items:center;margin-bottom:12px;background:rgba(255,59,48,.09);color:var(--red);font-weight:600;font-size:15px">' + IC.warning + 'Заказ не оплачен — выдачу не производить</div>';
  else if (o.status === 'issued') statusHtml = '<div class="pill blue" style="margin-bottom:12px"><span class="dot"></span>Уже выдан ' + fmtTime(o.issued_at) + '</div>';
  else statusHtml = '<div class="pill green" style="margin-bottom:12px"><span class="dot"></span>Оплачен · ' + fmtTime(o.paid_at) + '</div>';

  const { close, el: shEl } = sheet(
    '<div class="sheet-title">Заказ ' + esc(o.code) + '</div>' +
    statusHtml +
    '<div class="card" style="margin-bottom:12px;display:flex;align-items:center;gap:12px">' +
    '  <div class="avatar sm">' + esc(initials(o.student_name)) + '</div>' +
    '  <div style="flex:1"><div style="font-weight:600;font-size:16px">' + esc(o.student_name) + '</div>' +
    '  <div style="font-size:13px;color:var(--txt2)">' + esc(o.building_name) + ' · ' + fmtTime(o.created_at) + '</div></div>' +
    '  <div style="font-size:17px;font-weight:700">' + money(o.total) + '</div></div>' +
    '<div class="section-label" style="padding-top:4px">Позиции (' + (o.items || []).length + ')</div>' +
    '<div class="group">' + rows + '</div>' +
    '<div style="height:16px"></div>' +
    (!unpaid && o.status === 'paid'
      ? '<button class="btn green" id="co-issue">Выдать заказ</button><div style="height:8px"></div>' : '') +
    '<button class="btn gray" id="co-close">Закрыть</button>');
  const root = $('.sheet-body', shEl);
  $('#co-close', root).onclick = () => close();
  const iss = $('#co-issue', root);
  if (iss) iss.onclick = async () => {
    iss.disabled = true;
    iss.innerHTML = '<div class="spinner"></div>';
    try {
      await API.post('/api/orders/' + o.id + '/issue');
      haptic([25, 35, 25]);
      close();
      toast('Заказ ' + o.code + ' выдан');
      onChange && onChange();
    } catch (e) {
      iss.disabled = false;
      iss.textContent = 'Выдать заказ';
      toast(apiErrText(e));
    }
  };
}

function makeCashierScanView() {
  return screenView((scr, view) => {
    scr.innerHTML =
      '<div class="content" id="cs-holder"><div class="large-title">Сканер</div></div>' +
      '<div style="height:90px"></div>';
    const holder = $('#cs-holder', scr);
    const load = async () => {
      const b = S.boot.buildings.find(x => x.id === Number(S.user.building_id));
      let waiting = [];
      try {
        const d = await API.get('/api/orders?status=paid');
        waiting = d.orders;
      } catch (e) { /* пусто */ }
      const my = S.user.building_id ? waiting.filter(o => o.building_id === S.user.building_id) : waiting;
      const other = waiting.length - my.length;
      holder.innerHTML =
        '<div class="large-title">Сканер</div>' +
        (b ? '<div class="ios-date" style="padding:0 4px 12px">Касса · ' + esc(b.name) + '</div>' : '') +
        '<div class="card" style="display:flex;flex-direction:column;gap:10px;align-items:center;padding:22px">' +
        '  <button class="btn" id="cs-scan" style="min-height:56px">' + IC.scan + 'Сканировать QR студента</button>' +
        '  <button class="btn gray" id="cs-manual">Ввести код вручную</button>' +
        '</div>' +
        '<div class="section-label">Ожидают выдачи' + (my.length ? ' · ' + my.length : '') + '</div>' +
        (my.length
          ? '<div class="group">' + my.map(o =>
            '<div class="row" data-id="' + o.id + '" data-code="' + esc(o.code) + '">' + IC.qr +
            '<div class="grow"><div class="r-title">' + esc(o.code) + ' · ' + esc(o.student_name) + '</div>' +
            '<div class="r-sub">' + (o.items || []).length + ' ' + plural((o.items || []).length, 'позиция', 'позиции', 'позиций') + ' · ' + fmtTime(o.created_at) + '</div></div>' +
            '<div class="r-value strong">' + money(o.total) + '</div><span class="chev"></span></div>').join('') + '</div>'
          : '<div class="group"><div class="row"><div class="r-sub" style="padding:4px 0">Очередь пуста</div></div></div>') +
        (other > 0 ? '<div class="ios-date" style="padding:10px 4px">Ещё ' + other + ' в других корпусах — видны в разделе «Заказы»</div>' : '') +
        '<div style="height:20px"></div>';
      $('#cs-scan', holder).onclick = () => ScanUI.open((data, resp) => {
        openScanned(resp);
      });
      $('#cs-manual', holder).onclick = () => manualCodeSheet((data, resp) => openScanned(resp));
      $$('.row[data-id]', holder).forEach(r => {
        r.onclick = async () => {
          try {
            const d = await API.get('/api/orders/' + Number(r.dataset.id));
            showCashierOrder(d, load);
          } catch (e) { toast(apiErrText(e)); }
        };
      });
    };
    const openScanned = (resp) => {
      showCashierOrder(resp, load);
    };
    load();
    view.reload = load;
    return scr;
  });
}

function makeCashierOrdersView() {
  return screenView((scr, view) => {
    let filter = 'paid';
    scr.innerHTML = '<div class="content" id="co2-holder"></div><div style="height:90px"></div>';
    const holder = $('#co2-holder', scr);
    const load = async () => {
      let orders = [];
      try {
        const d = await API.get('/api/orders' + (filter === 'all' ? '' : '?status=' + filter));
        orders = d.orders;
      } catch (e) { /* пусто */ }
      const todayIso = todayKey();
      if (filter === 'issued') orders = orders.filter(o => dayKey(o.issued_at) === todayIso);
      holder.innerHTML =
        '<div class="large-title">Заказы</div>' +
        '<div class="segment" style="margin-bottom:12px">' +
        '<button data-f="paid" class="' + (filter === 'paid' ? 'active' : '') + '">На выдаче</button>' +
        '<button data-f="issued" class="' + (filter === 'issued' ? 'active' : '') + '">Выданы</button>' +
        '<button data-f="all" class="' + (filter === 'all' ? 'active' : '') + '">Все</button></div>' +
        (orders.length
          ? orders.map(orderCardHtml).join('')
          : '<div class="empty">' + IC.emptyOrders + 'Нет заказов</div>') +
        '<div style="height:20px"></div>';
      $$('.segment button', holder).forEach(b => {
        b.onclick = () => { filter = b.dataset.f; load(); };
      });
      $$('.order-card', holder).forEach(c => {
        c.onclick = async () => {
          try {
            const d = await API.get('/api/orders/' + Number(c.dataset.id));
            showCashierOrder(d, load);
          } catch (e) { toast(apiErrText(e)); }
        };
      });
    };
    load();
    view.reload = load;
    return scr;
  });
}

function makeTopUpView() {
  return screenView((scr, view) => {
    scr.innerHTML = '<div class="content" id="tu-holder"><div class="large-title">Баланс</div></div>';
    const holder = $('#tu-holder', scr);
    let students = [];
    const render = () => {
      holder.innerHTML =
        '<div class="large-title">Баланс</div>' +
        '<div class="ios-date" style="padding:0 4px 12px">Пополнение счёта студентов</div>' +
        '<div class="search">' + IC.search + '<input id="tu-q" placeholder="Имя или логин"></div>' +
        '<div class="section-gap"></div>' +
        (students.length
          ? '<div class="group">' + students.map(s =>
            '<div class="row" data-id="' + s.id + '"><div class="avatar sm">' + esc(initials(s.name)) + '</div>' +
            '<div class="grow"><div class="r-title">' + esc(s.name) + '</div><div class="r-sub">@' + esc(s.login) + '</div></div>' +
            '<div class="r-value strong">' + money(s.balance) + '</div><span class="chev"></span></div>').join('') + '</div>'
          : '<div class="empty">' + IC.users + 'Студенты не найдены</div>') +
        '<div style="height:90px"></div>';
      $$('.row[data-id]', holder).forEach(r => {
        r.onclick = () => {
          const s = students.find(x => x.id === Number(r.dataset.id));
          if (s) topUpSheet(s, async () => {
            const d = await API.get('/api/students?query=' + encodeURIComponent($('#tu-q', holder).value.trim()));
            students = d.students;
            render();
          });
        };
      });
      const q = $('#tu-q', holder);
      let tm;
      q.oninput = () => {
        clearTimeout(tm);
        tm = setTimeout(async () => {
          try {
            const d = await API.get('/api/students?query=' + encodeURIComponent(q.value.trim()));
            students = d.students;
            render();
            const nq = $('#tu-q', holder);
            nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length);
          } catch (e) { /* ignore */ }
        }, 250);
      };
    };
    const load = async () => {
      try {
        const d = await API.get('/api/students');
        students = d.students;
      } catch (e) { students = []; }
      render();
    };
    load();
    view.reload = load;
    return scr;
  });
}
function topUpSheet(student, onDone) {
  const { close, el: shEl } = sheet(
    '<div class="sheet-title">' + esc(student.name) + '</div>' +
    '<div class="ios-date" style="padding:0 2px 10px">@' + esc(student.login) + ' · на счету ' + money(student.balance) + '</div>' +
    '<div class="field">' + IC.wallet + '<input id="tu-am" inputmode="numeric" placeholder="Сумма пополнения"></div>' +
    '<div style="display:flex;gap:8px;margin-bottom:14px">' +
    quickTopUps().map(v => '<button class="btn gray small" data-v="' + v + '" style="flex:1">+' + fmtNum(v) + '</button>').join('') +
    '</div>' +
    '<div class="form-err" id="tu-err"></div>' +
    '<button class="btn green" id="tu-ok">Пополнить</button>' +
    (S.user.role === 'admin' ? '<div style="height:10px"></div><button class="btn red" id="tu-minus">Списать</button>' : '') +
    '<div style="height:8px"></div>');
  const root = $('.sheet-body', shEl);
  const inp = $('#tu-am', root);
  inp.oninput = () => { inp.value = inp.value.replace(/[^\d\s]/g, ''); };
  $$('button[data-v]', root).forEach(b => {
    b.onclick = () => { inp.value = fmtNum(Number(b.dataset.v)); };
  });
  const doOp = async (sign) => {
    const amount = parseInt(inp.value.replace(/\s/g, ''), 10);
    const err = $('#tu-err', root);
    err.classList.remove('show');
    if (!amount || amount <= 0) { err.textContent = 'Введите сумму'; err.classList.add('show'); return; }
    try {
      const d = await API.post('/api/users/' + student.id + '/balance', { delta: sign * amount });
      haptic(20);
      toast((sign > 0 ? 'Пополнено на ' : 'Списано ') + money(amount));
      close();
      onDone && onDone();
    } catch (e) {
      err.textContent = apiErrText(e);
      err.classList.add('show');
    }
  };
  $('#tu-ok', root).onclick = () => doOp(1);
  const minus = $('#tu-minus', root);
  if (minus) minus.onclick = () => doOp(-1);
}

/* ============================== АДМИН ============================== */
function makeAdminStatsView() {
  return screenView((scr, view) => {
    scr.innerHTML = '<div class="content" id="st-holder"><div class="large-title">Обзор</div></div>';
    const holder = $('#st-holder', scr);
    const load = async () => {
      holder.innerHTML = '<div class="large-title">Обзор</div><div class="empty"><div class="spinner dark" style="margin:0 auto"></div></div>';
      try {
        const d = await API.get('/api/stats');
        const t = d.today;
        const maxRev = Math.max(1, ...d.week.map(w => w.revenue));
        const days = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
        holder.innerHTML =
          '<div class="large-title">Обзор</div>' +
          '<div class="stat-grid">' +
          '<div class="stat"><div class="v">' + t.orders + '</div><div class="k">заказов сегодня</div></div>' +
          '<div class="stat"><div class="v">' + money(t.revenue) + '</div><div class="k">выручка</div></div>' +
          '<div class="stat"><div class="v">' + t.issued + '</div><div class="k">выдано</div></div>' +
          '<div class="stat"><div class="v">' + t.students + '</div><div class="k">студентов</div></div>' +
          '</div>' +
          '<div class="section-label">Выручка за неделю</div>' +
          '<div class="card">' +
          '<div class="bar-chart">' + d.week.map(w =>
            '<div class="col"><div class="bar" style="height:' + Math.max(2, Math.round(w.revenue / maxRev * 88)) + 'px" title="' + money(w.revenue) + '"></div></div>').join('') +
          '</div>' +
          '<div class="week-days">' + d.week.map(w => {
            const dt = new Date(w.date + 'T12:00:00');
            return '<span>' + days[dt.getDay()] + '</span>';
          }).join('') + '</div></div>' +
          '<div style="height:100px"></div>';
      } catch (e) {
        holder.innerHTML = '<div class="large-title">Обзор</div><div class="empty">' + esc(apiErrText(e)) + '</div>';
      }
    };
    load();
    view.reload = load;
    return scr;
  });
}

let adminBuilding = 0; // 0 = первый активный
let adminCat = 0;
function makeAdminMenuView() {
  return screenView((scr, view) => {
    if (!adminBuilding) {
      const fb = S.boot.buildings.find(b => b.active);
      adminBuilding = fb ? fb.id : 0;
    }
    scr.innerHTML = navBarHtml('Меню', { right: '<button class="nav-btn" data-act="add">' + IC.plus + '</button>' }) +
      '<div class="content" id="am-holder"></div><div style="height:90px"></div>';
    bindNavBar(scr, view);
    const holder = $('#am-holder', scr);
    let dishes = [];
    const render = () => {
      const bchips = S.boot.buildings.filter(b => b.active).map(b =>
        '<button class="chip' + (Number(adminBuilding) === b.id ? ' active' : '') + '" data-b="' + b.id + '">' + esc(b.name) + '</button>').join('');
      const cats = S.boot.categories;
      const cchips = '<button class="chip' + (adminCat === 0 ? ' active' : '') + '" data-c="0">Все</button>' +
        cats.map(c => '<button class="chip' + (adminCat === c.id ? ' active' : '') + '" data-c="' + c.id + '">' + esc(c.name) + '</button>').join('');
      const list = dishes.filter(d => adminCat === 0 || d.category_id === adminCat);
      holder.innerHTML =
        '<div class="chips" style="padding-top:10px">' + bchips + '</div>' +
        '<div class="chips">' + cchips + '</div>' +
        '<div class="search">' + IC.search + '<input id="am-q" placeholder="Поиск блюда"></div>' +
        '<div class="section-gap"></div>' +
        '<div id="am-list">' + (list.length
          ? list.map(d =>
            '<div class="dish" data-id="' + d.id + '">' + imgHtml(d) +
            '<div class="info"><div class="name">' + esc(d.name) + '</div>' +
            '<div class="price">' + money(d.price) + ' · ' + (cats.find(c => c.id === d.category_id) || {}).name + '</div></div>' +
            '<div class="switch"><input type="checkbox" data-act="av" ' + (d.available ? 'checked' : '') + '><div class="knob"></div></div>' +
            '<button class="row-del" data-del="' + d.id + '">' + IC.trash + '</button>' +
            '</div>').join('')
          : '<div class="empty">' + IC.dish + 'Нет блюд — добавьте через +</div>') +
        '</div><div style="height:30px"></div>';
      $$('button[data-b]', holder).forEach(b => {
        b.onclick = () => { adminBuilding = Number(b.dataset.b); load(); };
      });
      $$('button[data-c]', holder).forEach(b => {
        b.onclick = () => { adminCat = Number(b.dataset.c); render(); };
      });
      const q = $('#am-q', holder);
      q.oninput = () => {
        const v = q.value.trim().toLowerCase();
        $$('#am-list .dish', holder).forEach(rowEl => {
          const d = dishes.find(x => x.id === Number(rowEl.dataset.id));
          rowEl.style.display = d && (!v || d.name.toLowerCase().includes(v)) ? '' : 'none';
        });
      };
      $$('#am-list .dish', holder).forEach(rowEl => {
        const id = Number(rowEl.dataset.id);
        rowEl.onclick = (e) => {
          if (e.target.closest('.switch') || e.target.closest('.row-del')) return;
          const d = dishes.find(x => x.id === id);
          if (d) dishEditorSheet(d, load);
        };
        const delBtn = $('[data-del]', rowEl);
        delBtn.onclick = (e) => {
          e.stopPropagation();
          const d = dishes.find(x => x.id === id);
          confirmAction('Удалить блюдо?', d ? d.name : '', 'Удалить', async () => {
            try {
              await API.del('/api/dishes/' + id);
              toast('Удалено');
              load();
            } catch (err) { toast(apiErrText(err)); }
          }, true);
        };
        const sw = $('[data-act="av"]', rowEl);
        sw.onchange = async () => {
          const d = dishes.find(x => x.id === id);
          try {
            const resp = await API.put('/api/dishes/' + id, {
              name: d.name, description: d.description, price: d.price,
              category_id: d.category_id, building_id: d.building_id,
              image_id: d.image_id || null, available: sw.checked,
            });
            d.available = sw.checked;
            if (resp && resp.dish) Object.assign(d, resp.dish);
            haptic(10);
          } catch (e) {
            sw.checked = !sw.checked;
            toast(apiErrText(e));
          }
        };
      });
    };
    const load = async () => {
      try {
        const d = await API.get('/api/menu?building_id=' + adminBuilding);
        dishes = d.dishes;
        render();
      } catch (e) {
        holder.innerHTML = '<div class="empty">' + esc(apiErrText(e)) + '</div>';
      }
    };
    $('[data-act="add"]', scr).onclick = () => dishEditorSheet(null, load);
    load();
    view.reload = load;
    return scr;
  });
}

function dishEditorSheet(dish, onSaved) {
  const isNew = !dish;
  let uploaded = dish ? (dish.image ? { id: dish.image_id, data: dish.image } : null) : null;
  const cats = S.boot.categories;
  const bs = S.boot.buildings.filter(b => b.active);
  const { close, el: shEl } = sheet(
    '<div class="sheet-title">' + (isNew ? 'Новое блюдо' : 'Блюдо') + '</div>' +
    '<div class="img-pick">' +
    '  <img class="preview" id="de-prev" src="' + (dish && dish.image ? dish.image : placeholderImg('')) + '">' +
    '  <div style="flex:1;display:flex;flex-direction:column;gap:8px">' +
    '    <button class="btn gray small" id="de-img">' + IC.camera + 'Фото блюда</button>' +
    '    <button class="btn plain small" id="de-imgx" style="' + (uploaded ? '' : 'display:none') + '">Убрать фото</button>' +
    '  </div>' +
    '  <input type="file" id="de-file" accept="image/*" style="display:none">' +
    '</div>' +
    '<div class="field"><input id="de-name" placeholder="Название" value="' + esc(dish ? dish.name : '') + '"></div>' +
    '<div class="field"><textarea id="de-desc" rows="2" placeholder="Описание (необязательно)">' + esc(dish ? dish.description || '' : '') + '</textarea></div>' +
    '<div class="field"><input id="de-price" inputmode="numeric" placeholder="Цена, ' + esc(cur()) + '" value="' + (dish ? dish.price : '') + '"></div>' +
    '<div class="field"><div class="select-wrap"><select id="de-cat">' +
    cats.map(c => '<option value="' + c.id + '"' + (dish && dish.category_id === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') +
    '</select></div></div>' +
    '<div class="field"><div class="select-wrap"><select id="de-b">' +
    bs.map(b => '<option value="' + b.id + '"' + (dish && dish.building_id === b.id ? ' selected' : (isNew && adminBuilding === b.id ? ' selected' : '')) + '>' + esc(b.name) + '</option>').join('') +
    '</select></div></div>' +
    '<div class="group" style="margin-bottom:14px"><div class="row"><div class="grow"><div class="r-title">В продаже</div></div>' +
    '<div class="switch"><input type="checkbox" id="de-av" ' + (!dish || dish.available ? 'checked' : '') + '><div class="knob"></div></div></div></div>' +
    '<div class="form-err" id="de-err"></div>' +
    '<button class="btn" id="de-save">Сохранить</button>' +
    (!isNew ? '<div style="height:10px"></div><button class="btn red" id="de-del">Удалить блюдо</button>' : '') +
    '<div style="height:8px"></div>');
  const root = $('.sheet-body', shEl);
  const file = $('#de-file', root);
  $('#de-img', root).onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      const data = await fileToDataURL(f, 720, 0.82);
      $('#de-prev', root).src = data;
      const r = await API.post('/api/images', { data });
      uploaded = { id: r.id, data };
      $('#de-imgx', root).style.display = '';
      toast('Фото загружено');
    } catch (e) {
      toast('Не удалось загрузить фото');
    }
  };
  $('#de-imgx', root).onclick = () => {
    uploaded = null;
    $('#de-prev', root).src = placeholderImg('');
    $('#de-imgx', root).style.display = 'none';
  };
  const priceInp = $('#de-price', root);
  priceInp.oninput = () => { priceInp.value = priceInp.value.replace(/[^\d]/g, ''); };
  const save = async () => {
    const err = $('#de-err', root);
    err.classList.remove('show');
    const body = {
      name: $('#de-name', root).value.trim(),
      description: $('#de-desc', root).value.trim(),
      price: parseInt($('#de-price', root).value, 10) || 0,
      category_id: Number($('#de-cat', root).value),
      building_id: Number($('#de-b', root).value),
      image_id: uploaded ? uploaded.id : null,
      available: $('#de-av', root).checked,
    };
    try {
      if (isNew) await API.post('/api/dishes', body);
      else await API.put('/api/dishes/' + dish.id, body);
      haptic(15);
      close();
      toast(isNew ? 'Блюдо добавлено' : 'Сохранено');
      onSaved && onSaved();
    } catch (e) {
      err.textContent = apiErrText(e);
      err.classList.add('show');
    }
  };
  $('#de-save', root).onclick = save;
  const del = $('#de-del', root);
  if (del) del.onclick = () => {
    close();
    confirmAction('Удалить блюдо?', esc(dish.name), 'Удалить', async () => {
      try {
        await API.del('/api/dishes/' + dish.id);
        toast('Удалено');
        onSaved && onSaved();
      } catch (e) { toast(apiErrText(e)); }
    }, true);
  };
}

function makeAdminUsersView() {
  return screenView((scr, view) => {
    scr.innerHTML = navBarHtml('Люди', { right: '<button class="nav-btn" data-act="add">' + IC.plus + '</button>' }) +
      '<div class="content" id="au-holder"></div><div style="height:90px"></div>';
    bindNavBar(scr, view);
    const holder = $('#au-holder', scr);
    let users = [];
    let q = '';

    holder.innerHTML =
      '<div class="search" style="margin-top:12px">' + IC.search +
      '<input id="au-q" placeholder="Поиск по имени или логину"></div>' +
      '<div id="au-lists"></div><div style="height:20px"></div>';

    const rolePill = (r) =>
      '<span class="pill ' + (r === 'admin' ? 'orange' : r === 'cashier' ? 'blue' : 'green') + '">' +
      (r === 'admin' ? 'Админ' : r === 'cashier' ? 'Кассир' : 'Студент') + '</span>';

    const userRow = (u) =>
      '<div class="row" data-id="' + u.id + '"><div class="avatar sm">' + esc(initials(u.name)) + '</div>' +
      '<div class="grow"><div class="r-title">' + esc(u.name) + '</div>' +
      '<div class="r-sub">@' + esc(u.login) + (u.role === 'student' ? ' · ' + money(u.balance) : '') +
      (u.blocked ? ' · заблокирован' : '') + '</div></div>' +
      rolePill(u.role) +
      '<button class="row-del" data-del="' + u.id + '">' + IC.trash + '</button></div>';

    const section = (title, role, list) =>
      '<div class="section-label" style="display:flex;align-items:center;justify-content:space-between">' +
      '<span>' + title + ' · ' + list.length + '</span>' +
      '<button class="sec-add" data-addrole="' + role + '">' + IC.plus + '</button></div>' +
      (list.length
        ? '<div class="group">' + list.map(userRow).join('') + '</div>'
        : '<div class="group"><div class="row"><div class="r-sub">Пока никого</div></div></div>');

    const renderLists = () => {
      const ql = q.trim().toLowerCase();
      const m = (u) => !ql || u.name.toLowerCase().includes(ql) || u.login.toLowerCase().includes(ql);
      const lists = $('#au-lists', holder);
      lists.innerHTML =
        section('Студенты', 'student', users.filter(u => u.role === 'student' && m(u))) +
        section('Кассиры', 'cashier', users.filter(u => u.role === 'cashier' && m(u))) +
        section('Админы', 'admin', users.filter(u => u.role === 'admin' && m(u)));
      $$('.sec-add', lists).forEach(b => {
        b.onclick = () => userCreateSheet(b.dataset.addrole, load);
      });
      $$('.row[data-id]', lists).forEach(r => {
        r.onclick = (e) => {
          if (e.target.closest('.row-del')) return;
          const u = users.find(x => x.id === Number(r.dataset.id));
          if (u) userEditorSheet(u, load);
        };
      });
      $$('.row-del', lists).forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const u = users.find(x => x.id === Number(btn.dataset.del));
          if (!u) return;
          confirmAction('Удалить пользователя?',
            u.name + ' (@' + u.login + ')', 'Удалить', async () => {
              try {
                await API.del('/api/users/' + u.id);
                toast('Удалено');
                load();
              } catch (err) { toast(apiErrText(err)); }
            }, true);
        };
      });
    };

    const qi = $('#au-q', holder);
    let tm;
    qi.oninput = () => {
      q = qi.value;
      clearTimeout(tm);
      tm = setTimeout(renderLists, 250);
    };

    const load = async () => {
      try {
        const p = new URLSearchParams();
        if (q) p.set('query', q);
        const d = await API.get('/api/users' + (p.toString() ? '?' + p.toString() : ''));
        users = d.users;
      } catch (e) {
        users = [];
        toast(apiErrText(e));
      }
      renderLists();
    };
    $('[data-act="add"]', scr).onclick = () => actionSheet([
      { txt: 'Новый студент', onClick: () => userCreateSheet('student', load) },
      { txt: 'Новый кассир', onClick: () => userCreateSheet('cashier', load) },
      { txt: 'Новый админ', onClick: () => userCreateSheet('admin', load) },
    ]);
    load();
    view.reload = load;
    return scr;
  });
}

function userEditorSheet(u, onDone) {
  const bs = S.boot.buildings;
  const { close, el: shEl } = sheet(
    '<div class="sheet-title">' + esc(u.name) + '</div>' +
    '<div class="ios-date" style="padding:0 2px 10px">@' + esc(u.login) + ' · ' +
    (u.role === 'admin' ? 'админ' : u.role === 'cashier' ? 'кассир' : 'студент') + '</div>' +
    (u.role === 'student'
      ? '<div class="card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">' +
        '<div><div class="ios-date">Баланс</div><div style="font-size:20px;font-weight:700">' + money(u.balance) + '</div></div>' +
        '<button class="btn green small" id="ue-top">Пополнить</button></div>'
      : '') +
    '<div class="field"><input id="ue-name" placeholder="Имя" value="' + esc(u.name) + '"></div>' +
    (u.role !== 'admin'
      ? '<div class="field"><div class="select-wrap"><select id="ue-b">' +
        bs.map(b => '<option value="' + b.id + '"' + (Number(u.building_id) === b.id ? ' selected' : '') + '>' + esc(b.name) + '</option>').join('') +
        '</select></div></div>'
      : '') +
    '<div class="field"><input id="ue-pass" type="text" placeholder="Новый пароль (необязательно)"></div>' +
    '<div class="group" style="margin:4px 0 14px"><div class="row no-inset"><div class="grow">' +
    '<div class="r-title" style="' + (u.blocked ? 'color:var(--red)' : '') + '">Заблокирован</div>' +
    '<div class="r-sub">Вход в приложение запрещён</div></div>' +
    '<div class="switch"><input type="checkbox" id="ue-bl" ' + (u.blocked ? 'checked' : '') + '><div class="knob"></div></div></div></div>' +
    '<div class="form-err" id="ue-err"></div>' +
    '<button class="btn" id="ue-save">Сохранить</button>' +
    (u.id === S.user.id
      ? '<div style="height:8px"></div>'
      : '<div style="height:10px"></div><button class="btn red" id="ue-del">Удалить пользователя</button><div style="height:8px"></div>'));
  const root = $('.sheet-body', shEl);
  const top = $('#ue-top', root);
  if (top) top.onclick = () => { close(); topUpSheet(u, onDone); };
  $('#ue-save', root).onclick = async () => {
    const err = $('#ue-err', root);
    err.classList.remove('show');
    const body = {
      name: $('#ue-name', root).value.trim(),
      blocked: $('#ue-bl', root).checked,
    };
    if (u.role !== 'admin') body.building_id = Number($('#ue-b', root).value);
    const pwd = $('#ue-pass', root).value.trim();
    if (pwd) body.password = pwd;
    try {
      await API.put('/api/users/' + u.id, body);
      haptic(15);
      close();
      toast('Сохранено');
      onDone && onDone();
    } catch (e) {
      err.textContent = apiErrText(e);
      err.classList.add('show');
    }
  };
  const del = $('#ue-del', root);
  if (del) del.onclick = () => {
    close();
    confirmAction('Удалить пользователя?',
      u.name + ' (@' + u.login + ')', 'Удалить', async () => {
        try {
          await API.del('/api/users/' + u.id);
          toast('Удалено');
          onDone && onDone();
        } catch (e) { toast(apiErrText(e)); }
      }, true);
  };
}

function userCreateSheet(role, onDone) {
  const bs = S.boot.buildings.filter(b => b.active);
  const titles = { student: 'Новый студент', cashier: 'Новый кассир', admin: 'Новый админ' };
  const { close, el: shEl } = sheet(
    '<div class="sheet-title">' + (titles[role] || 'Новый пользователь') + '</div>' +
    '<div class="field"><input id="uc-name" placeholder="Имя и фамилия"></div>' +
    '<div class="field"><input id="uc-login" autocapitalize="none" placeholder="Логин (латиница)"></div>' +
    '<div class="field"><input id="uc-pass" placeholder="Пароль (от 6 символов)"></div>' +
    (role !== 'admin'
      ? '<div class="field"><div class="select-wrap"><select id="uc-b">' +
        bs.map(b => '<option value="' + b.id + '">' + esc(b.name) + '</option>').join('') +
        '</select></div></div>'
      : '') +
    '<div class="form-err" id="uc-err"></div>' +
    '<button class="btn" id="uc-ok">Создать</button><div style="height:8px"></div>');
  const root = $('.sheet-body', shEl);
  $('#uc-ok', root).onclick = async () => {
    const err = $('#uc-err', root);
    err.classList.remove('show');
    const body = {
      role,
      name: $('#uc-name', root).value.trim(),
      login: $('#uc-login', root).value.trim(),
      password: $('#uc-pass', root).value,
    };
    if (role !== 'admin') body.building_id = Number($('#uc-b', root).value);
    try {
      await API.post('/api/users', body);
      haptic(15);
      close();
      toast(role === 'cashier' ? 'Кассир создан' : 'Пользователь создан');
      onDone && onDone();
    } catch (e) {
      err.textContent = apiErrText(e);
      err.classList.add('show');
    }
  };
}

function makeAdminMoreView() {
  return screenView((scr, view) => {
    scr.innerHTML =
      '<div class="content">' +
      '<div class="large-title">Ещё</div>' +
      '<div class="section-label">Столовые</div>' +
      '<div class="group">' +
      '<div class="row" id="mo-b">' + IC.building + '<div class="grow"><div class="r-title">Корпуса</div>' +
      '<div class="r-sub">' + S.boot.buildings.length + ' ' + plural(S.boot.buildings.length, 'корпус', 'корпуса', 'корпусов') + '</div></div><span class="chev"></span></div>' +
      '<div class="row" id="mo-c">' + IC.dish + '<div class="grow"><div class="r-title">Категории меню</div>' +
      '<div class="r-sub">' + S.boot.categories.length + ' ' + plural(S.boot.categories.length, 'категория', 'категории', 'категорий') + '</div></div><span class="chev"></span></div>' +
      '</div>' +
      '<div class="section-label">Приложение</div>' +
      '<div class="group">' +
      '<div class="row" id="mo-s">' + IC.gear + '<div class="grow"><div class="r-title">Настройки</div>' +
      '<div class="r-sub">Название и валюта</div></div><span class="chev"></span></div>' +
      '<div class="row"><div class="grow"><div class="r-title">Режим</div></div>' +
      '<div class="r-value">' + (S.mode === 'server' ? 'Сервер' : 'Демо') + '</div></div>' +
      '</div>' +
      '<div class="section-gap"></div>' +
      '<div class="group"><div class="row" id="mo-out">' + IC.logout +
      '<div class="grow"><div class="r-title" style="color:var(--red)">Выйти</div></div></div></div>' +
      '<div style="height:110px"></div>' +
      '</div>';
    $('#mo-b', scr).onclick = () => Nav.push(makeBuildingsAdminView());
    $('#mo-c', scr).onclick = () => Nav.push(makeCategoriesAdminView());
    $('#mo-s', scr).onclick = () => settingsSheet(() => {
      S.boot = null;
      boot();
    });
    $('#mo-out', scr).onclick = () => confirmAction('Выйти из аккаунта?', '', 'Выйти', async () => {
      try { await API.post('/api/logout'); } catch (e) {}
      S.token = null; S.user = null;
      localStorage.removeItem('oshxona.token');
      renderLogin();
    }, true);
    return scr;
  });
}

function makeBuildingsAdminView() {
  return screenView((scr, view) => {
    scr.innerHTML = navBarHtml('Корпуса', { back: true, right: '<button class="nav-btn" data-act="add">' + IC.plus + '</button>' }) +
      '<div class="content" id="bl-holder"></div>';
    bindNavBar(scr, view);
    const holder = $('#bl-holder', scr);
    const render = () => {
      holder.innerHTML =
        '<div style="padding-top:14px" class="group">' +
        S.boot.buildings.map(b =>
          '<div class="row no-inset" data-id="' + b.id + '"><div class="grow">' +
          '<div class="r-title">' + esc(b.name) + '</div>' +
          (b.address ? '<div class="r-sub">' + esc(b.address) + '</div>' : '') + '</div>' +
          (!b.active ? '<span class="pill gray"><span class="dot"></span>скрыт</span>' : '') +
          '<span class="chev"></span>' +
          '<button class="row-del" data-del="' + b.id + '">' + IC.trash + '</button></div>').join('') + '</div>' +
        '<div style="height:30px"></div>';
      $$('.row[data-id]', holder).forEach(r => {
        r.onclick = (e) => {
          if (e.target.closest('.row-del')) return;
          const b = S.boot.buildings.find(x => x.id === Number(r.dataset.id));
          buildingEditSheet(b, refresh);
        };
      });
      $$('.row-del', holder).forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const b = S.boot.buildings.find(x => x.id === Number(btn.dataset.del));
          if (!b) return;
          confirmAction('Удалить корпус «' + b.name + '»?',
            'Корпус можно удалить, только если в нем нет блюд, заказов и пользователей.', 'Удалить', async () => {
              try {
                await API.del('/api/buildings/' + b.id);
                S.boot = await API.get('/api/bootstrap');
                render();
                toast('Удалено');
              } catch (e) { toast(apiErrText(e)); }
            }, true);
        };
      });
    };
    const refresh = async () => {
      S.boot = await API.get('/api/bootstrap');
      render();
    };
    $('[data-act="add"]', scr).onclick = () => buildingEditSheet(null, refresh);
    render();
    view.reload = render;
    return scr;
  });
}
function buildingEditSheet(b, onDone) {
  const isNew = !b;
  const { close, el: shEl } = sheet(
    '<div class="sheet-title">' + (isNew ? 'Новый корпус' : 'Корпус') + '</div>' +
    '<div class="field"><input id="be-name" placeholder="Название, например «Пролетарский 3»" value="' + esc(b ? b.name : '') + '"></div>' +
    '<div class="field"><input id="be-addr" placeholder="Адрес (необязательно)" value="' + esc(b ? b.address || '' : '') + '"></div>' +
    (!isNew
      ? '<div class="group" style="margin:4px 0 14px"><div class="row no-inset"><div class="grow">' +
        '<div class="r-title">Показывать студентам</div><div class="r-sub">Скрытый корпус не виден в меню</div></div>' +
        '<div class="switch"><input type="checkbox" id="be-act" ' + (b.active ? 'checked' : '') + '><div class="knob"></div></div></div></div>'
      : '') +
    '<div class="form-err" id="be-err"></div>' +
    '<button class="btn" id="be-ok">Сохранить</button>' +
    '<div style="height:8px"></div>');
  const root = $('.sheet-body', shEl);
  $('#be-ok', root).onclick = async () => {
    const err = $('#be-err', root);
    err.classList.remove('show');
    const body = { name: $('#be-name', root).value.trim(), address: $('#be-addr', root).value.trim() };
    if (!isNew) body.active = $('#be-act', root).checked;
    try {
      if (isNew) await API.post('/api/buildings', body);
      else await API.put('/api/buildings/' + b.id, body);
      close();
      toast('Сохранено');
      onDone && onDone();
    } catch (e) {
      err.textContent = apiErrText(e);
      err.classList.add('show');
    }
  };
}

function makeCategoriesAdminView() {
  return screenView((scr, view) => {
    scr.innerHTML = navBarHtml('Категории', { back: true, right: '<button class="nav-btn" data-act="add">' + IC.plus + '</button>' }) +
      '<div class="content"><div class="group" id="cat-list" style="margin-top:14px"></div><div style="height:30px"></div></div>';
    bindNavBar(scr, view);
    const render = () => {
      $('#cat-list', scr).innerHTML = S.boot.categories.map(c =>
        '<div class="row" data-id="' + c.id + '"><div class="grow"><div class="r-title">' + esc(c.name) + '</div></div>' +
        '<span class="r-sub">' + catEmoji(c.name) + '</span>' +
        '<button class="row-del" data-del="' + c.id + '">' + IC.trash + '</button></div>').join('');
      $$('.row[data-id]', scr).forEach(r => {
        r.onclick = (e) => {
          if (e.target.closest('.row-del')) return;
          const c = S.boot.categories.find(x => x.id === Number(r.dataset.id));
          const { close, el: shEl } = sheet(
            '<div class="sheet-title">Категория</div>' +
            '<div class="field"><input id="cn-name" value="' + esc(c.name) + '"></div>' +
            '<div class="form-err" id="cn-err"></div>' +
            '<button class="btn" id="cn-ok">Сохранить</button>' +
            '<div style="height:10px"></div><button class="btn red" id="cn-del">Удалить категорию</button>' +
            '<div style="height:8px"></div>');
          const root = $('.sheet-body', shEl);
          $('#cn-ok', root).onclick = async () => {
            try {
              await API.put('/api/categories/' + c.id, { name: $('#cn-name', root).value.trim() });
              S.boot = await API.get('/api/bootstrap');
              close(); render(); toast('Сохранено');
            } catch (e) {
              $('#cn-err', root).textContent = apiErrText(e);
              $('#cn-err', root).classList.add('show');
            }
          };
          $('#cn-del', root).onclick = () => {
            close();
            confirmAction('Удалить категорию «' + c.name + '»?',
              'Категорию можно удалить, только если в ней нет блюд.', 'Удалить', async () => {
                try {
                  await API.del('/api/categories/' + c.id);
                  S.boot = await API.get('/api/bootstrap');
                  render();
                  toast('Удалено');
                } catch (e) { toast(apiErrText(e)); }
              }, true);
          };
        };
      });
      $$('.row-del', scr).forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const c = S.boot.categories.find(x => x.id === Number(btn.dataset.del));
          if (!c) return;
          confirmAction('Удалить категорию «' + c.name + '»?',
            'Категорию можно удалить, только если в ней нет блюд.', 'Удалить', async () => {
              try {
                await API.del('/api/categories/' + c.id);
                S.boot = await API.get('/api/bootstrap');
                render();
                toast('Удалено');
              } catch (e) { toast(apiErrText(e)); }
            }, true);
        };
      });
    };
    $('[data-act="add"]', scr).onclick = () => {
      const { close, el: shEl } = sheet(
        '<div class="sheet-title">Новая категория</div>' +
        '<div class="field"><input id="cn2-name" placeholder="Например: Гарниры"></div>' +
        '<div class="form-err" id="cn2-err"></div>' +
        '<button class="btn" id="cn2-ok">Добавить</button><div style="height:8px"></div>');
      const root = $('.sheet-body', shEl);
      $('#cn2-ok', root).onclick = async () => {
        try {
          await API.post('/api/categories', { name: $('#cn2-name', root).value.trim() });
          S.boot = await API.get('/api/bootstrap');
          close(); render(); toast('Добавлено');
        } catch (e) {
          $('#cn2-err', root).textContent = apiErrText(e);
          $('#cn2-err', root).classList.add('show');
        }
      };
    };
    render();
    return scr;
  });
}

function settingsSheet(onSaved) {
  const { close, el: shEl } = sheet(
    '<div class="sheet-title">Настройки</div>' +
    '<div class="ios-date" style="padding:0 2px 10px">Название приложения и валюта</div>' +
    '<div class="field"><input id="se-name" value="' + esc(S.boot.settings.app_name) + '" placeholder="Название"></div>' +
    '<div class="field"><input id="se-cur" value="' + esc(S.boot.settings.currency) + '" placeholder="Валюта, например сум"></div>' +
    '<div class="form-err" id="se-err"></div>' +
    '<button class="btn" id="se-ok">Сохранить</button><div style="height:8px"></div>');
  const root = $('.sheet-body', shEl);
  $('#se-ok', root).onclick = async () => {
    try {
      await API.put('/api/settings', {
        app_name: $('#se-name', root).value.trim(),
        currency: $('#se-cur', root).value.trim(),
      });
      close();
      toast('Сохранено');
      onSaved && onSaved();
    } catch (e) {
      $('#se-err', root).textContent = apiErrText(e);
      $('#se-err', root).classList.add('show');
    }
  };
}
