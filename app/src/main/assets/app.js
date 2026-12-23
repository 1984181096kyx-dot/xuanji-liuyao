/* 玄机六爻 —— 前端交互 */
(function () {
  'use strict';
  GZ.init({ terms: GUA_DATA.terms, lunar: GUA_DATA.lunar });

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var ZHI = GZ.ZHI;
  var state = { cast: [], pan: null, sz: null, kind: 'other', step: 1 };
  var KINDS = [['love','感情'],['career','事业'],['money','财运'],['health','健康'],
               ['study','学业'],['travel','出行'],['lost','寻物'],['other','其他']];
  var YAO_MEAN = ['事情的起点、基础', '内部、家里、自己人', '过渡与关口、容易变',
                  '外部环境、身边的人', '核心、主事的人', '事情的终局、最高处'];
  function buildKindGrid() {
    var box = $('#kindGrid'); if (!box) return;
    box.innerHTML = KINDS.map(function (k) {
      return '<div class="kind' + (k[0] === state.kind ? ' on' : '') + '" data-k="' + k[0] +
             '" onclick="window.__setKind(\'' + k[0] + '\')">' + k[1] + '</div>';
    }).join('');
  }
  window.__setKind = function (k) { state.kind = k; buildKindGrid(); };
  var SUBJ = [['自己','问自己'],['对方','问对方'],['朋友','问朋友'],['家人','问家人'],['合作方','问合作方']];
  function buildSubjectGrid() {
    var g = $('#subjGrid'); if (!g) return;
    g.innerHTML = SUBJ.map(function (x) {
      return '<div class="kind' + (x[0] === state.subject ? ' on' : '') + '" data-s="' + x[0] +
        '" onclick="window.__setSubj(\'' + x[0] + '\')">' + x[1] + '</div>';
    }).join('');
  }
  window.__setSubj = function (k) { state.subject = k; buildSubjectGrid(); };

  /* ---------- 工具 ---------- */
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  var ZHI_A = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  function monthZhiOf(y, m) { return ZHI_A[((m + 1) % 12 + 12) % 12]; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var WEEK = ['日','一','二','三','四','五','六'];
  function nowParts() {
    var d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(),
             mi: d.getMinutes(), w: d.getDay() };
  }
  function guaTextByName(short) {
    var arr = GUA_DATA.gua;
    for (var i = 0; i < arr.length; i++) if (arr[i].name === short) return arr[i];
    return null;
  }
  function yaoChar(yang) { return yang ? '▬▬▬▬▬' : '▬▬ ▬▬'; }
  function yaoHtml(yang, moving) {
    var cls = moving ? 'bar mv' : 'bar';
    if (yang) return '<span class="yl"><i class="' + cls + '"></i></span>';
    return '<span class="yl"><i class="' + cls + ' s"></i><i class="' + cls + ' s"></i></span>';
  }

  /* ---------- 导航 ---------- */
  $$('#tabbar div').forEach(function (el) {
    el.addEventListener('click', function () {
      $$('#tabbar div').forEach(function (x) { x.classList.remove('on'); });
      el.classList.add('on');
      $$('main section').forEach(function (s) { s.classList.remove('on'); });
      $('#page-' + el.dataset.p).classList.add('on');
      $('main').scrollTop = 0;
      if (el.dataset.p === 'dict' && !$('#guaGrid').dataset.done) buildDict();
      if (el.dataset.p === 'lr' && !$('#lrAll').dataset.done) buildLrAll();
      if (el.dataset.p === 'xue' && !$('#xueBody').dataset.done) buildXue();
    });
  });
  function goto(p) {
    $$('#tabbar div').forEach(function (x) { x.classList.toggle('on', x.dataset.p === p); });
    $$('main section').forEach(function (s) { s.classList.remove('on'); });
    $('#page-' + p).classList.add('on');
    $('main').scrollTop = 0;
  }

  function setStep(n) {
    state.step = n;
    [1,2,3].forEach(function (i) { var e = $('#st' + i); if (e) e.classList.toggle('on', i <= n); });
  }
  window.setStep = setStep;

  /* ---------- 摇卦 ---------- */
  function setQ(t) { $('#question').value = t; }
  function resetCast() {
    state.cast = []; renderStack(); $('#btnCast').textContent = '摇 第 1 爻';
    setStep(1);
    ['#c1','#c2','#c3'].forEach(function (s) { $(s).classList.remove('back'); });
    $('#castHint').textContent = '静心默念所问之事，连摇六次，自下而上成卦';
  }
  function renderStack() {
    var box = $('#yaoStack'); box.innerHTML = '';
    for (var i = 0; i < state.cast.length; i++) {
      var y = state.cast[i];
      var d = document.createElement('div'); d.className = 'yaorow';
      d.innerHTML = '<span style="width:34px;text-align:right">' + (['初','二','三','四','五','上'][i] + '爻') +
        '</span><span class="b">' + (y.yang
          ? '<i class="' + (y.moving ? 'mv' : '') + '"></i>'
          : '<i class="h ' + (y.moving ? 'mv' : '') + '"></i><i class="h ' + (y.moving ? 'mv' : '') + '"></i>')
        + '</span><span style="width:52px;font-size:11.5px;color:' + (y.moving ? 'var(--red)' : 'var(--ink2)') + '">' +
        y.name + (y.moving ? '动' : '') + '</span>';
      box.appendChild(d);
    }
  }
  function doCast() {
    if (state.cast.length >= 6) { toast('六爻已成，请查看卦盘'); return; }
    var coins = ['#c1','#c2','#c3'].map(function (s) { return $(s); });
    coins.forEach(function (c) { c.classList.remove('roll'); void c.offsetWidth; c.classList.add('roll'); });
    setTimeout(function () {
      var backs = 0;
      coins.forEach(function (c) {
        var isBack = Math.random() < 0.5;
        if (isBack) { c.classList.add('back'); backs++; } else c.classList.remove('back');
      });
      buzz(18);
      var y = LIUYAO.coinToYao(backs);
      y.pos = state.cast.length + 1;
      state.cast.push(y);
      renderStack();
      $('#castHint').innerHTML = '第 ' + state.cast.length + ' 爻：<b style="color:var(--gold)">' + y.name +
        '</b>（' + backs + ' 背）· 这一爻管「' + YAO_MEAN[state.cast.length - 1] + '」';
      if (state.cast.length >= 6) {
        $('#btnCast').textContent = '六 爻 已 成 ✓';
        setTimeout(castDone, 420);
      } else {
        $('#btnCast').textContent = '摇 第 ' + (state.cast.length + 1) + ' 爻';
      }
    }, 560);
  }
  function quickCast() {
    state.cast = LIUYAO.castByCoins();
    renderStack();
    $('#castHint').textContent = '静卦已成（六爻一次生成）';
    $('#btnCast').textContent = '六 爻 已 成 ✓';
    setTimeout(castDone, 300);
  }
  function castDone() {
    var p = nowParts();
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi, ziNextDay: true });
    var pan = LIUYAO.paipan(state.cast, sz, {
      question: $('#question').value.trim(), method: '铜钱摇卦',
      castAt: p.y + '-' + pad2(p.m) + '-' + pad2(p.d) + ' ' + pad2(p.h) + ':' + pad2(p.mi)
    });
    pan._dt = { y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi };
    pan.kind = state.kind; pan.subject = state.subject || '自己';
    showPan(pan); goto('pan');
  }

  /* 时间起卦（梅花法建六爻，再纳甲排盘） */
  function castByTimeNow() {
    var p = nowParts();
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi, ziNextDay: true });
    var yao = LIUYAO.castByTime(sz);
    var pan = LIUYAO.paipan(yao, sz, {
      question: $('#question').value.trim(), method: '时间起卦',
      castAt: p.y + '-' + pad2(p.m) + '-' + pad2(p.d) + ' ' + pad2(p.h) + ':' + pad2(p.mi)
    });
    showPan(pan); goto('pan'); toast('已按此刻时间起卦');
  }
  function castByNumPrompt() {
    var a = prompt('请输入第一个数（先天卦数 1-8，可任意正整数）', '7');
    if (a === null) return;
    var b = prompt('请输入第二个数', '13');
    if (b === null) return;
    var p = nowParts();
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi, ziNextDay: true });
    var yao = LIUYAO.castByNumber(parseInt(a, 10) || 1, parseInt(b, 10) || 1);
    var pan = LIUYAO.paipan(yao, sz, {
      question: $('#question').value.trim(), method: '报数起卦',
      castAt: p.y + '-' + pad2(p.m) + '-' + pad2(p.d) + ' ' + pad2(p.h) + ':' + pad2(p.mi)
    });
    showPan(pan); goto('pan');
  }


  /* ================= 占法宫格首页 ================= */
  var FA = [
    { k: 'cast', ico: '☰', nm: '六爻纳甲', dc: '三枚铜钱摇六次，最正统的占事法', hot: true },
    { k: 'mh',   ico: '✿', nm: '梅花易数', dc: '时间/报数起卦，看体用生克' },
    { k: 'lr',   ico: '⊙', nm: '小六壬',   dc: '掐指一算，三宫定吉凶' },
    { k: 'lq',   ico: '⚄', nm: '灵棋经',   dc: '十二棋掷卦，一百二十五卦' },
    { k: 'qian', ico: '签', nm: '周易卦签', dc: '六十四签，以卦辞断事' },
    { k: 'bz',   ico: '八', nm: '四柱八字', dc: '排年月日时，看十神喜用' },
    { k: 'qm',   ico: '✥', nm: '奇门遁甲', dc: '时家奇门，九宫八门九星' },
    { k: 'hl',   ico: '日', nm: '今日黄历', dc: '建除十二神、宜忌冲煞' },
    { k: 'dict', ico: '▤', nm: '卦典',     dc: '六十四卦原文全录' },
    { k: 'xue',  ico: '❖', nm: '学堂',     dc: '从零学起：怎么起卦怎么断' }
  ];
  function renderHome() {
    var g = $('#homeGrid'); if (!g) return;
    g.innerHTML = FA.map(function (f) {
      return '<div class="gcard' + (f.hot ? ' hot' : '') + '" onclick="window.__go(\'' + f.k + '\')">' +
        '<div class="ico">' + f.ico + '</div>' +
        '<div class="nm">' + f.nm + '</div>' +
        '<div class="dc">' + f.dc + '</div></div>';
    }).join('');
  }
  window.__go = function (k) {
    if (k === 'cast') { goto('cast'); return; }
    goto(k);
    if (k === 'hl') renderHl();
    if (k === 'lq') { /* 等待点击 */ }
    if (k === 'bz') { if (!$('#bzY').value) window.__bzNow(); }
    if (k === 'qm') { /* 等待点击 */ }
    if (k === 'qian') { /* 等待点击 */ }
  };

  /* ================= 周易卦签 ================= */
  window.__runQian = function () {
    var r = QIAN.draw();
    if (!r) { toast('数据未加载'); return; }
    var B = QIAN.jie(r);
    var h = '<div class="card verdict ' + B.level + '">';
    h += '<div class="vlabel">周 易 卦 签 · 第' + r.no + '签</div>';
    h += '<div class="vrow"><div class="vbig">' + r.name + '</div>' +
         '<div class="vpct" style="font-size:26px;color:var(--gold2)">' + r.glyph + '</div></div>';
    h += '<div class="vbar"><i style="width:' + B.percent + '%"></i></div>';
    h += '<div class="vsub" style="font-size:14px;color:var(--ink)">' + esc(B.plain) + '</div></div>';
    h += '<div class="card"><h3>卦 辞</h3><div class="quote">' + esc(r.guaci) + '</div></div>';
    h += '<div class="card"><h3>签 中 爻 · ' + r.yaoName + '</h3><div class="quote">' + esc(r.yao) + '</div></div>';
    if (r.xiang) h += '<div class="card"><h3>象 曰</h3><div class="quote">' + esc(r.xiang) + '</div></div>';
    h += '<div class="card"><h3>怎 么 用</h3>';
    B.advice.forEach(function (a) { h += '<div class="note">' + esc(a) + '</div>'; });
    h += '</div>';
    $('#qianOut').innerHTML = h;
    buzz(30);
  };

  /* ================= 灵棋经 ================= */
  window.__runLq = function () {
    var q = ($('#lqQ') && $('#lqQ').value) || '';
    var r = LINGQI.div(q, 'other');
    var ga = r.gua;
    var h = '<div class="card verdict ' + r.level + '">';
    h += '<div class="vlabel">灵 棋 经 · ' + r.pos + '</div>';
    h += '<div class="vrow"><div class="vbig">' + ga.n + '</div><div class="vpct">' + r.word + ' · ' + r.rank + '</div></div>';
    h += '<div class="vbar"><i style="width:' + r.percent + '%"></i></div>';
    h += '<div class="vsub" style="font-size:14px;color:var(--ink)">' + (ga.x || '') + '</div>';
    if (ga.t) h += '<div class="vyi">' + ga.t + '</div>';
    h += '</div>';
    h += '<div class="card"><h3>象 曰</h3><div class="quote">' + esc(ga.g.replace(/\n/g, '　')) + '</div></div>';
    h += '<div class="card"><h3>诗 曰</h3><div class="quote">' + esc(ga.s.replace(/\n/g, '　')) + '</div></div>';
    h += '<div class="card"><h3>怎 么 做</h3>';
    r.advice.forEach(function (a) { h += '<div class="note">' + esc(a) + '</div>'; });
    h += '</div>';
    $('#lqOut').innerHTML = h;
    buzz(30);
  };

  /* ================= 八字 ================= */
  window.__bzNow = function () {
    var p = nowParts();
    $('#bzY').value = p.y; $('#bzM').value = p.m; $('#bzD').value = p.d; $('#bzH').value = p.h;
  };
  window.__runBz = function () {
    var y = +$('#bzY').value, m = +$('#bzM').value, d = +$('#bzD').value, hh = +($('#bzH').value || 0);
    if (!y || !m || !d) { toast('请填写年月日'); return; }
    var pan = BAZI.paipan({ y: y, m: m, d: d, h: hh, mi: 0, gender: '男' });
    var B = BAZI.jie(pan, 'other');
    var h = '';
    h += '<div class="card verdict ' + B.level + '">';
    h += '<div class="vlabel">四 柱 八 字</div>';
    h += '<div class="vrow"><div class="vbig">' + B.title.split(' · ')[1] + '</div>' +
         '<div class="vpct">' + pan.dayGan + '日主</div></div>';
    h += '<div class="vbar"><i style="width:' + B.percent + '%"></i></div>';
    h += '<div class="vsub" style="font-size:14px;color:var(--ink)">' + esc(B.plain) + '</div></div>';

    h += '<div class="card"><h3>四 柱</h3><div class="bz">';
    pan.pillars.forEach(function (p, i) {
      h += '<div class="bzc"><div class="lb">' + pan.names[i] + '柱</div><div class="gz">' + p + '</div>' +
           '<div class="ss">' + pan.tenGod[i] + '</div></div>';
    });
    h += '</div><div class="muted" style="font-size:11px;margin-top:8px">纳音：' + pan.naYin.join(' / ') + '</div></div>';

    h += '<div class="card"><h3>五 行 分 布</h3>';
    var maxv = Math.max.apply(null, pan.wx) || 1;
    BAZI.WX.forEach(function (w, i) {
      var v = pan.wx[i];
      h += '<div style="margin:5px 0"><div style="display:flex;justify-content:space-between;font-size:12px">' +
           '<span style="color:var(--ink)">' + w + '</span><span style="color:var(--ink2)">' + v + '</span></div>' +
           '<div class="vbar" style="margin:3px 0"><i style="width:' + (v / maxv * 100) + '%"></i></div></div>';
    });
    h += '</div>';

    h += '<div class="card"><h3>为 什 么 这 么 说</h3>';
    B.reasons.forEach(function (r) { h += '<div class="note">' + esc(r) + '</div>'; });
    h += '</div>';
    h += '<div class="card"><h3>你 可 以 怎 么 做</h3>';
    B.advice.forEach(function (r) { h += '<div class="note">' + esc(r) + '</div>'; });
    h += '</div>';
    if (pan.qiyun) {
      h += '<div class="card"><h3>大 运</h3><div class="chips">' +
        '<span class="chip">起运 <b>' + pan.qiyun.age + '岁' + pan.qiyun.month + '月</b></span>' +
        '<span class="chip">' + (pan.dayun.forward ? '顺排' : '逆排') + '</span></div>' +
        '<div style="display:flex;gap:4px;margin-top:8px;overflow-x:auto">';
      pan.dayun.list.forEach(function (dy) {
        h += '<div class="bzc" style="min-width:52px"><div class="lb">' + (dy.age || '') + '岁起</div>' +
             '<div class="gz" style="font-size:14px">' + dy.gan + dy.zhi + '</div></div>';
      });
      h += '</div></div>';
    }
    $('#bzOut').innerHTML = h;
    buzz(30);
  };

  /* ================= 奇门 ================= */
  window.__qmNow = function () { window.__runQm(); };
  window.__runQm = function () {
    var p = nowParts();
    var pan = QIMEN.paipan({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi });
    var Q = QIMEN.jie(pan, 'other');
    var h = '';
    h += '<div class="card verdict ' + Q.level + '">';
    h += '<div class="vlabel">奇 门 遁 甲 · 时家</div>';
    h += '<div class="vrow"><div class="vbig">' + esc(pan.ju) + '</div><div class="vpct">' + pan.yuan + '</div></div>';
    h += '<div class="vbar"><i style="width:' + Q.percent + '%"></i></div>';
    h += '<div class="vsub" style="font-size:14px;color:var(--ink)">' + esc(Q.plain) + '</div>';
    h += '<div class="vyi">' + pan.hourGz + '时 · ' + pan.term + ' · 值符' + pan.zhiFuStar + ' · 值使' + pan.zhiShiDoor + '</div>';
    h += '</div>';

    h += '<div class="card"><h3>九 宫 局</h3><div class="qm">';
    pan.layout.forEach(function (g) {
      var c = pan.cells[g];
      var dl = QIMEN.DOOR_LUCK[c.door];
      var cls = dl && (dl.k === 'bad' || dl.k === 'warn') ? ' bad' : '';
      h += '<div class="qmc' + cls + '">' +
        '<div class="g">' + c.name + c.gong + '</div>' +
        '<div class="st">' + (c.tian || '') + '</div>' +
        '<div class="gan">' + (c.di || '') + '</div>' +
        '<div class="dr">' + (c.door === '中宫' ? '' : (c.door || '')) + '</div>' +
        '<div class="gd">' + (c.god || '') + '</div></div>';
    });
    h += '</div><div class="muted" style="font-size:11px;margin-top:8px;text-align:center">' +
         '上排：巽4 离9 坤2　中排：震3 中5 兑7　下排：艮8 坎1 乾6</div></div>';

    h += '<div class="card"><h3>为 什 么 这 么 说</h3>';
    Q.reasons.forEach(function (r) { h += '<div class="note">' + esc(r) + '</div>'; });
    h += '</div>';
    h += '<div class="card"><h3>你 可 以 怎 么 做</h3>';
    Q.advice.forEach(function (r) { h += '<div class="note">' + esc(r) + '</div>'; });
    h += '</div>';
    $('#qmOut').innerHTML = h;
    buzz(30);
  };

  /* ================= 黄历 ================= */
  function renderHl() {
    var p = nowParts();
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi });
    var info = HUANGLI.dayInfo(sz);
    var B = HUANGLI.jie(info);
    var h = '';
    h += '<div class="card verdict ' + info.luck.k + '">';
    h += '<div class="vlabel">' + p.y + '年' + p.m + '月' + p.d + '日 · ' + info.ganzhi + '日</div>';
    h += '<div class="vrow"><div class="vbig">' + info.jianchu + '日</div><div class="vpct">' + info.luck.w + '</div></div>';
    h += '<div class="vbar"><i style="width:' + B.percent + '%"></i></div>';
    h += '<div class="vsub" style="font-size:14px;color:var(--ink)">' + esc(B.plain) + '</div></div>';

    h += '<div class="card"><h3>宜 · 忌</h3>';
    h += '<div style="display:flex;gap:10px"><div style="flex:1">' +
      '<div style="color:#7fc08a;font-size:12.5px;margin-bottom:5px">宜</div>' +
      info.yi.map(function (y) { return '<div class="note" style="border-left-color:#3f7a4e">' + y + '</div>'; }).join('') +
      '</div><div style="flex:1">' +
      '<div style="color:#d08a8a;font-size:12.5px;margin-bottom:5px">忌</div>' +
      info.ji.map(function (j) { return '<div class="note" style="border-left-color:#7a3f3f">' + j + '</div>'; }).join('') +
      '</div></div></div>';

    h += '<div class="card"><h3>冲 煞</h3><div class="note">' + info.chong.text +
      '　属' + info.chong.shengxiao + '的朋友今天宜静不宜动。</div></div>';
    h += '<div class="card"><h3>怎 么 用</h3>';
    B.advice.forEach(function (a) { h += '<div class="note">' + esc(a) + '</div>'; });
    h += '</div>';
    $('#hlOut').innerHTML = h;
  }

  /* ---------- 每日一卦 ---------- */
  function dailyPan() {
    var p = nowParts();
    var seed = p.y * 10000 + p.m * 100 + p.d;
    var yao = LIUYAO.castByCoins(mulberry32(seed));
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: 12, mi: 0, ziNextDay: true });
    var pan = LIUYAO.paipan(yao, sz, { question: '今日运势', method: '每日一卦' });
    pan._dt = { y: p.y, m: p.m, d: p.d, h: 12, mi: 0 };
    pan.kind = 'other';
    return pan;
  }
  function renderDaily() {
    var box = $('#dailyBox2') || $('#dailyBox'); if (!box) return;
    var pan = dailyPan();
    var yi = BAIHUA.GUA_YI[pan.ben.short] || '';
    var p = nowParts();
    var g = '<div class="yaograph">';
    for (var i = 0; i < 6; i++) {
      var l = pan.ben.lines[i];
      g += '<div class="yaoline">' + (l.yang ? '<i></i>' : '<i class="s"></i><i class="s"></i>') + '</div>';
    }
    g += '</div>';
    box.innerHTML = '<div style="display:flex;align-items:center;gap:12px">' +
      '<div style="flex:0 0 auto">' + g + '</div>' +
      '<div style="flex:1;min-width:0">' +
      '<div style="font-size:17px;color:var(--gold);letter-spacing:.08em">' + pan.ben.name + '</div>' +
      '<div class="muted" style="font-size:12px;margin-top:3px">' + p.m + '月' + p.d + '日 · ' +
      (yi ? yi.slice(0, 24) : '') + '</div></div></div>' +
      '<button class="mini" style="width:100%;margin-top:10px" onclick="window.__openDaily()">看今日这一卦</button>';
    window.__daily = pan;
  }
  window.__openDaily = function () { if (window.__daily) { showPan(window.__daily); goto('pan'); } };

  /* ---------- 解卦渲染 ---------- */
  function yaoGraph(lines, isBian) {
    var h = '<div class="yaograph">';
    for (var i = 0; i < 6; i++) {
      var l = lines[i];
      var cls = (l.moving ? 'mv' : '');
      var mark = (l.isShi ? '世' : l.isYing ? '应' : '');
      h += '<div class="yaoline">';
      if (l.yang) h += '<i class="' + cls + '"></i>';
      else h += '<i class="' + cls + ' s"></i><i class="' + cls + ' s"></i>';
      if (mark) h += '<span class="m">' + mark + '</span>';
      h += '</div>';
    }
    return h + '</div>';
  }
  function guaPair(pan) {
    var h = '<div class="guapair">';
    // 变卦（右）
    if (pan.bian) {
      h += '<div class="guacol"><div class="gname">' + pan.ben.name + '</div>' +
           yaoGraph(pan.ben.lines, false) +
           '<div class="glabel">本卦 · ' + pan.ben.palace + '宫</div></div>';
      h += '<div class="guacol" style="flex:0 0 18px"><div class="arrow">→</div></div>';
      h += '<div class="guacol"><div class="gname">' + pan.bian.name + '</div>' +
           yaoGraph(pan.bian.lines, true) +
           '<div class="glabel">变卦</div></div>';
    } else {
      h += '<div class="guacol"><div class="gname">' + pan.ben.name + '</div>' +
           yaoGraph(pan.ben.lines, false) +
           '<div class="glabel">六爻安静 · ' + pan.ben.palace + '宫</div></div>';
    }
    return h + '</div>';
  }

  function showPan(pan) {
    state.pan = pan;
    var B_ = BAIHUA.jie(pan, pan.kind || 'other', pan.subject || '自己');
    var html = '';

    // ① 卦象
    html += '<div class="card">' + guaPair(pan);
    html += '<div class="chips" style="justify-content:center">' +
            '<span class="chip">' + pan.ben.palace + '宫 <b>' + pan.ben.palaceWx + '</b></span>' +
            '<span class="chip">' + pan.ben.genName + '</span>' +
            '<span class="chip">动爻 <b>' + (pan.moving.length ? pan.moving.join('、') : '无') + '</b></span>' +
            (pan.isLiuChong ? '<span class="chip k"><b>六冲</b></span>' : '') +
            (pan.isLiuHe ? '<span class="chip k"><b>六合</b></span>' : '') +
            (pan.fanYin ? '<span class="chip k"><b>反吟</b></span>' : '') +
            (pan.fuYin ? '<span class="chip k"><b>伏吟</b></span>' : '') +
            '</div></div>';

    // ② 结论
    html += '<div class="card verdict ' + B_.color + '">';
    html += '<div class="vlabel">解 卦 结 果 · ' + esc(B_.kind) +
      (pan.subject && pan.subject !== '自己' ? ' · 代问「' + esc(pan.subject) + '」' : '') + '</div>';
    html += '<div class="vrow"><div class="vbig">' + esc(B_.verdict) + '</div>' +
            '<div class="vpct">把握约 ' + B_.percent + '%</div></div>';
    html += '<div class="vbar"><i style="width:' + B_.percent + '%"></i></div>';
    html += '<div class="muted" style="font-size:10.5px;margin:-4px 0 8px">' +
            '（把握度＝卦象支持这个结论的强弱，不是概率预言）</div>';
    html += '<div class="vsub" style="font-size:14px;color:var(--ink)">' + esc(B_.plain) + '</div>';
    if (pan.question) html += '<div class="vsub" style="margin-top:6px">所问：' + esc(pan.question) + '</div>';
    if (B_.guaYi) html += '<div class="vyi">『' + pan.ben.short + '』卦意：' + esc(B_.guaYi) + '</div>';
    html += '</div>';

    // ③ 为什么
    html += '<div class="card"><h3>为 什 么 这 么 说</h3>';
    B_.reasons.forEach(function (r) { html += '<div class="note">' + esc(r) + '</div>'; });
    html += '</div>';

    // ④ 应期
    html += '<div class="card"><h3>什 么 时 候 见 分 晓</h3>';
    if (B_.dates && B_.dates.length) {
      html += '<div class="tl">';
      B_.dates.forEach(function (d) {
        html += '<div class="tlitem"><b>' + esc(d.t) + '</b><span>' + esc(d.date) + '</span>';
        if (d.days > 0 && d.days < 900) html += '<i>（' + d.days + ' 天后）</i>';
        html += '</div>';
      });
      html += '</div>';
    }
    if (B_.monthDates && B_.monthDates.length) {
      html += '<div class="tl" style="margin-top:6px;opacity:.92">';
      B_.monthDates.forEach(function (d) {
        html += '<div class="tlitem"><b>' + esc(d.t) + '</b><span>' + esc(d.date) + '</span></div>';
      });
      html += '</div>';
    }
    B_.timing.forEach(function (r) { html += '<div class="note" style="margin-top:6px">' + esc(r) + '</div>'; });
    html += '</div>';

    // ⑤ 建议
    html += '<div class="card"><h3>你 可 以 怎 么 做</h3>';
    B_.advice.forEach(function (r) { html += '<div class="note">' + esc(r) + '</div>'; });
    html += '</div>';

    // ⑥ 学习模式
    if (B_.learn && B_.learn.length) {
      html += '<div class="card"><button class="foldbtn" onclick="window.__toggleLearn()" id="learnBtn">' +
              '这一卦是怎么看出来的（学习模式）</button>';
      html += '<div id="learnArea" style="display:none" class="learn">';
      B_.learn.forEach(function (l) {
        html += '<div class="li"><b>' + esc(l.k) + '</b><span>' + esc(l.v) + '</span></div>';
      });
      html += '</div></div>';
    }

    // ⑦ 专业排盘
    html += '<div class="card"><button class="foldbtn" onclick="window.__togglePro()" id="proBtn">' +
            '展开专业排盘（六亲·六神·世应·旬空·神煞）</button>';
    html += '<div id="proArea" style="display:none;margin-top:10px">' + renderPro(pan) + '</div></div>';

    // ⑧ 操作
    html += '<div class="card"><div class="row">';
    html += '<button class="pri" onclick="window.__saveCase()">保存卦例</button>';
    html += '<button onclick="window.__copyCase()">复制排盘</button>';
    html += '</div>';
    html += '<button class="mini" style="width:100%;margin-top:8px" onclick="window.__again()">' +
            '重新问一卦 ↺</button></div>';

    $('#panBody').innerHTML = html;
    window.__lastPan = pan;
    setStep(3);
    buzz(30);
    $('#castHint').textContent = '这一卦已出结果，可回上面重新选事再问';
    $('#btnCast').textContent = '摇 第 1 爻';
    state.cast = []; renderStack();
  }
  window.__again = function () {
    resetCast(); setStep(1); goto('cast');
    $('#question').value = '';
    $('main').scrollTop = 0;
    toast('已重置，请重新选事再摇');
  };
  window.__toggleLearn = function () {
    var a = $('#learnArea'), b = $('#learnBtn');
    if (!a) return;
    var open = a.style.display === 'none';
    a.style.display = open ? 'block' : 'none';
    b.textContent = open ? '收起学习模式' : '这一卦是怎么看出来的（学习模式）';
  };

  window.__togglePro = function () {
    var a = $('#proArea'), b = $('#proBtn');
    if (!a) return;
    var open = a.style.display === 'none';
    a.style.display = open ? 'block' : 'none';
    b.textContent = open ? '收起专业排盘' : '展开专业排盘（六亲·六神·世应·旬空，给懂六爻的人看）';
  };

  function renderPro(pan) {
    var g = guaTextByName(pan.ben.short);
    var sz = pan.sz;
    var h = '';
    h += '<div class="chips">';
    h += '<span class="chip">' + sz.year + '年</span><span class="chip">' + sz.month + '月</span>' +
         '<span class="chip">' + sz.day + '日</span><span class="chip">' + sz.hour + '时</span>';
    h += '<span class="chip">' + pan.method + '</span></div>';
    h += '<div class="muted" style="font-size:12.5px;line-height:1.95;margin:4px 0 8px">';
    h += '农历 ' + (sz.lunar ? sz.lunar.text : '—') + '　节气 ' + (sz.jieqi ? sz.jieqi.name : '—') +
         '<br>旬空 <b style="color:var(--red)">' + sz.xunKong.name + '</b>（' + sz.xunKong.xunShou +
         '旬）　月建 ' + ZHI[sz.monthZhi] + '　日辰 ' + ZHI[sz.dayZhi] + '</div>';
    h += '<div class="chips">';
    h += '<span class="chip">' + pan.ben.palace + '宫 <b>' + pan.ben.palaceWx + '</b></span>';
    h += '<span class="chip">' + pan.ben.genName + '</span>';
    h += '<span class="chip">世 <b>' + pan.ben.shi + '</b> · 应 <b>' + pan.ben.ying + '</b></span>';
    h += '<span class="chip">动爻 <b>' + (pan.moving.length ? pan.moving.join('、') : '无') + '</b></span>';
    (pan.guaFlags || []).forEach(function (f) { h += '<span class="chip k"><b>' + f + '</b></span>'; });
    h += '</div>';

    h += '<table class="pan" style="margin-top:6px"><tbody>';
    var fuMap = {};
    pan.fuShen.forEach(function (f) { fuMap[f.pos] = f; });
    for (var i = 5; i >= 0; i--) {
      var l = pan.ben.lines[i], f = fuMap[i + 1];
      h += '<tr>';
      h += '<td class="gn">' + l.shishen + '</td>';
      h += '<td class="fs">' + (f ? f.liuqin + '<br><span style="font-size:10.5px">' + f.ganZhi + '</span>' : '') + '</td>';
      h += '<td class="qz">' + l.liuqin + ' ' + l.ganZhi + '<span class="kong">' + (l.isKong ? '空' : '') + '</span></td>';
      h += '<td class="yao ' + (l.moving ? 'yao-m' : 'yao-s') + '">' + yaoHtml(l.yang, l.moving) + '</td>';
      h += '<td class="sx">' + (l.isShi ? '世' : l.isYing ? '应' : '') + '</td>';
      h += '<td class="bz">' + (l.moving && l.bian ? l.bian.liuqin + ' ' + l.bian.zhi : '') + '</td>';
      h += '</tr>';
    }
    h += '</tbody></table>';
    h += '<div class="muted" style="font-size:11px;margin:6px 0;text-align:center">六神｜伏神｜本卦｜爻象｜世应｜变卦</div>';
    h += '<div class="hintbox" style="font-size:11.5px;line-height:1.75">' +
      '<b>怎么读这张表</b>：一列 = 一爻，从上往下是上爻到初爻。<br>' +
      '六神（青龙朱雀…）说的是这件事的<b>性质</b>：喜庆、口舌、迟滞、虚惊、刚烈、暗昧。<br>' +
      '「世」是你自己，「应」是对方或事情本身；世应相生则顺，相克则拧。<br>' +
      '六亲（父母/兄弟/子孙/妻财/官鬼）是<b>类比</b>：把卦里的五行换成人事——问财看妻财，问官看官鬼，问文书房车看父母。<br>' +
      '「空」= 这一爻暂时不到位，要等；「动」= 这一爻在变，事情正在起变化；变卦那列是它变成什么。</div>';

    if (g) {
      h += '<div class="hr-s">原 文</div>';
      h += '<div class="quote"><i>' + g.name + ' 卦辞</i>' + esc(g.guaci) + '</div>';
      h += '<div class="quote"><i>象曰</i>' + esc(g.xiang) + '</div>';
      if (pan.moving.length) {
        pan.moving.forEach(function (p) {
          h += '<div class="quote" style="border-left-color:var(--red)"><i>动爻 · ' +
               (['初','二','三','四','五','上'][p - 1]) + '爻</i>' + esc(g.yao[p - 1] || '') + '</div>';
        });
      }
    }
    h += '<div class="hr-s">术 语 断 语</div>';
    var an = JIEGUA.analyze(pan, pan.question);
    h += '<div class="chips"><span class="chip">用神 <b>' + an.yongQin + '</b></span>';
    if (an.wang && an.wang[0]) h += '<span class="chip">旺衰 <b>' + an.wang[0].level + '</b></span>';
    h += '</div>';
    an.notes.forEach(function (n) { h += '<div class="note" style="font-size:12.5px">' + esc(n) + '</div>'; });
    if (an.yingQi) an.yingQi.forEach(function (n) {
      h += '<div class="note" style="font-size:12.5px;color:var(--ink2)">' + esc(n) + '</div>';
    });
    h += '<div class="muted" style="font-size:12px;margin-top:6px">互卦 ' + pan.hu.name +
         '　错卦 ' + pan.cuo.name + '　综卦 ' + pan.zong.name + '</div>';
    return h;
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  /* ---------- 存档 ---------- */
  function loadCases() {
    try { return JSON.parse(localStorage.getItem('xuanji_cases') || '[]'); } catch (e) { return []; }
  }
  function saveCases(arr) {
    try { localStorage.setItem('xuanji_cases', JSON.stringify(arr)); return true; }
    catch (e) { return false; }
  }
  window.__saveCase = function () {
    var pan = state.pan; if (!pan) return;
    var arr = loadCases();
    arr.unshift({
      t: Date.now(), q: pan.question, method: pan.method, castAt: pan.castAt,
      dt: pan._dt || null,
      gua: pan.ben.name, bian: pan.bian ? pan.bian.name : '', moving: pan.moving,
      kind: pan.kind || 'other',
      verdict: (function(){ try { return BAIHUA.jie(pan, pan.kind||'other').verdict; } catch(e){ return ''; } })(),
      sz: { y: pan.sz.year, m: pan.sz.month, d: pan.sz.day, h: pan.sz.hour },
      lines: pan.yaoList.map(function (y) { return { yang: y.yang, moving: y.moving }; }),
      bazi: pan.ben.name
    });
    saveCases(arr.slice(0, 60));
    renderHistory(); toast('已保存到卦例');
  };
  window.__copyCase = function () {
    var pan = state.pan; if (!pan) return;
    var lines = [];
    lines.push('【' + pan.ben.name + (pan.bian ? ' → ' + pan.bian.name : '') + '】' + pan.method);
    lines.push(pan.sz.year + '年 ' + pan.sz.month + '月 ' + pan.sz.day + '日 ' + pan.sz.hour + '时　旬空' + pan.sz.xunKong.name);
    lines.push(pan.ben.palace + '宫' + pan.ben.palaceWx + '　' + pan.ben.genName + '　世' + pan.ben.shi + '应' + pan.ben.ying);
    for (var i = 5; i >= 0; i--) {
      var l = pan.ben.lines[i];
      lines.push(l.shishen + ' ' + l.liuqin + l.ganZhi + ' ' + (l.yang ? '▬▬▬▬▬' : '▬▬ ▬▬') +
        (l.isShi ? ' 世' : l.isYing ? ' 应' : '　') + (l.moving ? ' 动' : '') + (l.isKong ? ' 空' : '') +
        (l.bian ? ' → ' + l.bian.liuqin + l.bian.zhi : ''));
    }
    var txt = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('排盘已复制'); },
        function () { fallbackCopy(txt); });
    } else fallbackCopy(txt);
  };
  function fallbackCopy(t) {
    var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta);
    ta.select(); try { document.execCommand('copy'); toast('排盘已复制'); } catch (e) { toast('复制失败'); }
    document.body.removeChild(ta);
  }
  function renderHistory() {
    var arr = loadCases(), box = $('#historyList');
    if (!arr.length) { box.innerHTML = '<div class="muted">暂无记录</div>'; return; }
    var cnt = { 能成: 0, 五五开: 0, 暂缓: 0, 不成: 0 };
    arr.forEach(function (c) { if (c.verdict && cnt[c.verdict] != null) cnt[c.verdict]++; });
    var total = arr.length;
    var stat = '<div class="chips" style="margin-bottom:6px">' +
      '<span class="chip">共 <b>' + total + '</b> 卦</span>' +
      '<span class="chip">能成 <b>' + cnt['能成'] + '</b></span>' +
      '<span class="chip">五五开 <b>' + cnt['五五开'] + '</b></span>' +
      '<span class="chip">暂缓 <b>' + cnt['暂缓'] + '</b></span>' +
      '<span class="chip">不成 <b>' + cnt['不成'] + '</b></span></div>';
    box.innerHTML = stat + arr.slice(0, 12).map(function (c, i) {
      return '<div class="list-item" onclick="window.__openCase(' + i + ')"><div><b style="color:var(--gold)">' + c.gua + '</b>' +
        (c.bian ? ' → ' + c.bian : '') + '<div class="r">' + esc(c.q || '（未填问题）') + '</div></div>' +
        '<div class="r">' + (c.castAt || '') + '<br><span style="color:var(--red)" onclick="event.stopPropagation();window.__delCase(' + i + ')">删除</span></div></div>';
    }).join('');
  }
  window.__openCase = function (i) {
    var c = loadCases()[i]; if (!c) return;
    var d = c.dt || { y: new Date().getFullYear(), m: 1, d: 1, h: 12, mi: 0 };
    var sz = GZ.siZhu({ y: d.y, m: d.m, d: d.d, h: d.h, mi: d.mi, ziNextDay: true });
    var pan = LIUYAO.paipan(c.lines, sz, { question: c.q, method: c.method, castAt: c.castAt });
    pan._dt = d;
    showPan(pan); goto('pan');
  };
  window.__delCase = function (i) {
    var arr = loadCases(); arr.splice(i, 1);
    saveCases(arr); renderHistory();
  };

  /* ---------- 小六壬 ---------- */
  function buildLrHours() {
    var sel = $('#lrH'), names = ['子（23-01）','丑（01-03）','寅（03-05）','卯（05-07）','辰（07-09）',
      '巳（09-11）','午（11-13）','未（13-15）','申（15-17）','酉（17-19）','戌（19-21）','亥（21-23）'];
    sel.innerHTML = names.map(function (n, i) { return '<option value="' + i + '">' + n + '</option>'; }).join('');
  }
  function lrNow() {
    var p = nowParts();
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi, ziNextDay: true });
    $('#lrM').value = sz.lunar.month; $('#lrD').value = sz.lunar.day; $('#lrH').value = sz.hourZhi;
    runLr(); toast('已填入此刻农历 ' + sz.lunar.text + ' ' + sz.hour + '时');
  }
  function runLr() {
    var m = +$('#lrM').value || 1, d = +$('#lrD').value || 1, h = +$('#lrH').value;
    var r = LITREN.suan(m, d, h);
    var html = '<div class="card"><h3>课 象</h3>';
    html += '<div class="chips">' + r.steps.map(function (s) {
      return '<span class="chip">' + s.label.replace(/（.*）/, '') + ' <b>' + s.gong.name + '</b></span>';
    }).join('') + '</div>';
    html += '<div class="gua-title" style="margin-top:8px">' + r.result.name + '</div>';
    html += '<div class="gua-sub">' + r.result.jue + '　五行属' + r.result.wx + '　' + r.result.shen + '　' + r.result.dir + '</div>';
    html += '<div class="chips" style="justify-content:center"><span class="chip">数字 <b>' + r.result.num + '</b></span></div>';
    html += '<div class="quote" style="border-left-color:var(--gold)"><i>一句话</i>' + (r.result.plain || '') + '</div>';
    html += '<div class="quote"><i>口诀断语</i>' + r.result.duan + '</div>';
    html += '<div class="muted" style="font-size:12.5px;margin-top:6px">' +
      '起课：农历' + m + '月' + d + '日 ' + ZHI[h] + '时 → 三宫落于「' + r.result.name + '」</div>';
    html += '</div>';
    $('#lrOut').innerHTML = html;
  }
  function buildLrAll() {
    $('#lrAll').innerHTML = LITREN.GONG.map(function (g) {
      return '<div style="margin-bottom:10px"><b style="color:var(--gold)">' + g.name +
        '</b> <span class="muted" style="font-size:11.5px">' + g.jue + ' · ' + g.wx + ' · ' + g.shen +
        ' · ' + g.dir + ' · 数' + g.num + '</span><div class="note" style="margin-top:3px">' + g.duan + '</div></div>';
    }).join('');
    $('#lrAll').dataset.done = '1';
  }

  /* ---------- 梅花 ---------- */
  function mhNow() {
    var p = nowParts();
    var sz = GZ.siZhu({ y: p.y, m: p.m, d: p.d, h: p.h, mi: p.mi, ziNextDay: true });
    var r = MEIHUA.byTime(sz);
    renderMh(r, '时间起卦（' + sz.year + sz.month + sz.day + sz.hour + '）');
  }
  function runMh() {
    var a = parseInt($('#mhA').value, 10) || 1, b = parseInt($('#mhB').value, 10) || 1;
    renderMh(MEIHUA.byNumbers(a, b), '数字起卦（' + a + ' / ' + b + '）');
  }
  function renderMh(r, label) {
    var html = '<div class="card"><h3>' + label + '</h3>';
    html += '<div class="gua-title">' + r.ben.name + '</div>';
    html += '<div class="gua-sub">上卦 ' + r.up + '　下卦 ' + r.lo + '　动爻第' + r.dong + '爻</div>';
    html += '<div class="chips" style="justify-content:center">';
    html += '<span class="chip">体 <b>' + r.ti.tri + r.ti.wx + '</b></span>';
    html += '<span class="chip">用 <b>' + r.yong.tri + r.yong.wx + '</b></span>';
    html += '<span class="chip">变 <b>' + r.bianWx + '</b></span>';
    html += '</div>';
    html += '<div style="text-align:center;margin:10px 0"><span class="lucky lv-' + r.guanxi.luck + '">' +
            r.guanxi.code + ' · ' + r.guanxi.luck + '</span></div>';
    html += '<div class="quote">' + r.guanxi.text + '</div>';
    html += '<div class="quote"><i>变卦后（' + r.bian.name + '）</i>' + r.bianGuanxi.text + '</div>';
    html += '<div class="hr-s">卦 象</div>';
    html += '<div class="muted" style="font-size:12.5px">本卦 ' + r.ben.name + '　互卦 ' + r.hu.name +
            '　变卦 ' + r.bian.name + '</div>';
    var g = guaTextByName(r.ben.short);
    if (g) html += '<div class="quote"><i>' + g.name + '·卦辞</i>' + esc(g.guaci) + '</div>';
    html += '</div>';
    $('#mhOut').innerHTML = html;
    goto('mh');
  }

  /* ---------- 学堂 ---------- */
  var XUE = [
    { t: '怎么起卦（三步）', rows: [
      ['第一步 · 选事', '先想清楚要问什么，选一个类别。类别决定卦里看哪一爻（用神），选错会答非所问。'],
      ['第二步 · 静心', '把问题在心里默念三遍，别一边刷手机一边摇。心不定，卦也不定。'],
      ['第三步 · 摇六次', '三枚铜钱落下记一次，连做六次。第一次是最下面那一爻，第六次是最上面。'],
      ['一事一卦', '同一件事不要反复摇。摇一次就够，摇多了是自己跟自己较劲。'],
      ['不要问什么', '不问生死、不问他人隐私、不问与自己无关的事；不问已经有确定答案的事。']
    ]},
    { t: '怎么断卦（四步）', rows: [
      ['一看用神', '先找代表这件事的那一爻：问财看妻财、问官看官鬼、问文书房车看父母、问子女医药看子孙、问朋友竞争看兄弟。'],
      ['二看旺衰', '用神被月建、日辰生扶就旺，被克就衰。旺则事有底气，衰则力不从心。'],
      ['三看动变', '有爻发动就有变化。动爻生用神是帮忙，克用神是阻力；用神自己动，看它变成什么。'],
      ['四定应期', '旺相应在本月，衰则应生扶之日，空则应出空，冲则应合。']
    ]},
    { t: '八卦象义', rows: [
      ['乾 ☰', '天 · 金 · 父 · 首 · 马 · 西北 · 先天数1'],
      ['兑 ☱', '泽 · 金 · 少女 · 口 · 羊 · 西 · 数2'],
      ['离 ☲', '火 · 火 · 中女 · 目 · 雉 · 南 · 数3'],
      ['震 ☳', '雷 · 木 · 长男 · 足 · 龙 · 东 · 数4'],
      ['巽 ☴', '风 · 木 · 长女 · 股 · 鸡 · 东南 · 数5'],
      ['坎 ☵', '水 · 水 · 中男 · 耳 · 豕 · 北 · 数6'],
      ['艮 ☶', '山 · 土 · 少男 · 手 · 狗 · 东北 · 数7'],
      ['坤 ☷', '地 · 土 · 母 · 腹 · 牛 · 西南 · 数8']
    ]},
    { t: '五行生克', rows: [
      ['相生', '木生火 · 火生土 · 土生金 · 金生水 · 水生木'],
      ['相克', '木克土 · 土克水 · 水克火 · 火克金 · 金克木'],
      ['地支六冲', '子午 · 丑未 · 寅申 · 卯酉 · 辰戌 · 巳亥'],
      ['地支六合', '子丑 · 寅亥 · 卯戌 · 辰酉 · 巳申 · 午未']
    ]},
    { t: '六亲取象', rows: [
      ['父母', '生我者。主文书、契约、房屋、车船、长辈、学校、消息'],
      ['官鬼', '克我者。主官职、功名、丈夫、疾病、盗贼、忧患、上级'],
      ['妻财', '我克者。主钱财、货物、妻妾、俸禄、器皿、交易'],
      ['子孙', '我生者。主子女、晚辈、福神、医药、僧道、六畜、平安'],
      ['兄弟', '同我者。主兄弟姐妹、朋友、同事、竞争者、破财劫财']
    ]},
    { t: '六神主事', rows: [
      ['青龙', '喜庆、婚姻、酒色、财喜、正直'],
      ['朱雀', '口舌、文书、信息、是非、官讼'],
      ['勾陈', '田土、房产、迟滞、牵连、牢狱'],
      ['螣蛇', '惊恐、怪异、虚诈、缠绕、梦寐'],
      ['白虎', '凶伤、疾病、丧孝、刚猛、道路'],
      ['玄武', '暗昧、盗贼、私情、欺骗、遗失']
    ]},
    { t: '用神取法', rows: [
      ['问财', '以妻财为用神'],
      ['问官·工作·考试·病·讼', '以官鬼为用神'],
      ['问父母·文书·房车·学业', '以父母为用神'],
      ['问子女·医药·平安·宠物', '以子孙为用神'],
      ['问兄弟·朋友·合伙·竞争', '以兄弟为用神'],
      ['问婚姻', '男以妻财、女以官鬼为用神；兼看世应']
    ]},
    { t: '世应 · 旺衰', rows: [
      ['世爻', '代表求测人自身，宜旺相、宜得日月生扶'],
      ['应爻', '代表对方、他事、环境，与世爻生克定主客'],
      ['旺相', '临月建、得日辰生扶、动而化进'],
      ['休囚', '被月建克制、旬空、化退、被冲'],
      ['月建', '当月之支，主一月之权，能生克卦中诸爻'],
      ['日辰', '当日之支，主一日之权，最重，能冲起静爻']
    ]},
    { t: '神煞速查', rows: [
      ['驿马', '主走动、出行、调动、消息来得快'],
      ['桃花', '主人缘、异性、交际、风流事'],
      ['贵人', '主有人相助、逢凶化吉'],
      ['将星', '主掌权、统领、有威'],
      ['华盖', '主孤高、宗教、文艺、宜静不宜闹']
    ]},
    { t: '卦象分类', rows: [
      ['六冲卦', '乾 坤 震 巽 坎 离 艮 兑 无妄 大壮，主散、主快、主变动'],
      ['六合卦', '泰 否 豫 复 困 节 贲 旅，主成、主合、主迟缓'],
      ['游魂卦', '世在四爻，主心神不定、去而复返'],
      ['归魂卦', '世在三爻，主回归、复旧、收束'],
      ['伏神', '用神不上卦时，取本宫首卦同位之爻为伏神，看能否透出']
    ]}
  ];
  function buildXue() {
    $('#xueBody').innerHTML = XUE.map(function (sec) {
      return '<div class="card"><h3>' + sec.t + '</h3>' + sec.rows.map(function (r) {
        return '<div class="list-item"><div><b style="color:var(--gold);font-size:12.5px">' + r[0] +
          '</b><div class="r" style="color:var(--ink2)">' + r[1] + '</div></div></div>';
      }).join('') + '</div>';
    }).join('');
    $('#xueBody').dataset.done = '1';
  }

  /* ---------- 卦典 ---------- */
  function buildDict() {
    var arr = GUA_DATA.gua;
    $('#guaGrid').innerHTML = arr.map(function (g, i) {
      return '<div class="gua-item" data-i="' + i + '" onclick="window.__openGua(' + i + ')">' +
        '<span>' + (g.glyph || '') + '</span>' + g.name + '<i>' + (g.no) + '</i></div>';
    }).join('');
    $('#guaGrid').dataset.done = '1';
    window.__openGua(0);
  }
  window.__openGua = function (i) {
    var g = GUA_DATA.gua[i];
    $$('#guaGrid .gua-item').forEach(function (el) {
      el.classList.toggle('on', +el.dataset.i === i);
    });
    var html = '<div class="card"><div class="gua-title">' + g.name + '　' + (g.glyph || '') + '</div>';
    html += '<div class="gua-sub">第 ' + g.no + ' 卦</div>';
    html += '<div class="quote"><i>卦辞</i>' + esc(g.guaci) + '</div>';
    html += '<div class="quote"><i>彖曰</i>' + esc(g.tuan || '') + '</div>';
    html += '<div class="quote"><i>象曰</i>' + esc(g.xiang) + '</div>';
    html += '<div class="hr-s">六 爻</div>';
    for (var k = 0; k < g.yao.length; k++) {
      html += '<div class="note" style="padding-left:8px">' + esc(g.yao[k]) +
        (g.xiang_yao[k] ? '<div class="muted" style="font-size:11.5px;margin-left:2px">象曰：' +
          esc(g.xiang_yao[k]) + '</div>' : '') + '</div>';
    }
    html += '</div>';
    $('#dictOut').innerHTML = html;
  };

  /* ---------- 暴露给内联事件 ---------- */
  window.setQ = setQ; window.doCast = doCast; window.resetCast = resetCast;
  window.quickCast = quickCast; window.castByTimeNow = castByTimeNow;
  window.castByNumPrompt = castByNumPrompt; window.runLr = runLr; window.lrNow = lrNow;
  window.runMh = runMh; window.mhNow = mhNow;

  /* ---------- 启动 ---------- */
  renderHome();
  buildKindGrid();
  buildSubjectGrid();
  renderDaily();
  (function(){ var b=$('#btnLq'); if(b) b.addEventListener('click', window.__runLq); })();
  (function(){ var b=$('#btnQian'); if(b) b.addEventListener('click', window.__runQian); })();
  (function firstRun() {
    var seen = false;
    try { seen = !!localStorage.getItem('xuanji_seen'); } catch (e) {}
    if (!seen) {
      var el = document.createElement('div');
      el.className = 'card';
      el.style.borderColor = 'var(--gold2)';
      el.innerHTML = '<h3>第一次用？看这三步</h3>' +
        '<div class="note">① 在上面选一个类别，比如「事业」—— 这决定卦里看哪一爻。</div>' +
        '<div class="note">② 把问题在心里默念三遍，然后连点六次摇卦按钮。</div>' +
        '<div class="note">③ 摇完自动出结果：先看大字结论，再看「为什么」和「什么时候」。</div>' +
        '<button class="mini" style="width:100%;margin-top:8px" onclick="window.__closeTip(this)">明白了</button>';
      var main = $('main');
      var first = $('#page-cast');
      first.insertBefore(el, first.firstChild);
    }
  })();
  window.__closeTip = function (btn) {
    var card = btn.parentNode;
    card.parentNode.removeChild(card);
    try { localStorage.setItem('xuanji_seen', '1'); } catch (e) {}
  };
  buildLrHours();
  renderHistory();
  var p0 = nowParts();
  $('#lrH').value = GZ.siZhu({ y: p0.y, m: p0.m, d: p0.d, h: p0.h, mi: p0.mi }).hourZhi;
})();
