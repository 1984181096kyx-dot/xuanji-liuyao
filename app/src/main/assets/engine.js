/* 干支历引擎：四柱、旬空、农历、节气
 * 数据来源：节气表与农历月首表由 lunar-python（寿星天文历算法）离线生成，
 * 覆盖 1900-2100，JS 端查表，零近似误差。
 */
;(function (root) {
  'use strict';
  var GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  var ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  var SHENGXIAO = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
  var TERM = ['小寒','大寒','立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满','芒种','夏至',
              '小暑','大暑','立秋','处暑','白露','秋分','寒露','霜降','立冬','小雪','大雪','冬至'];
  var LUNAR_MON = ['','正','二','三','四','五','六','七','八','九','十','冬','腊'];
  var LUNAR_DAY = ['','初一','初二','初三','初四','初五','初六','初七','初八','初九','初十',
    '十一','十二','十三','十四','十五','十六','十七','十八','十九','二十',
    '廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];

  var TERMS = null;      // {names:[], items:[[nameIdx,'YYYYMMDDhhmm'], ...]} 升序
  var TERM_KEYS = null;  // 并行 key 数组，便于二分
  var LUNAR = null;      // [[gy,gm,gd,ly,lm,leap,days], ...] 升序
  var LUNAR_JD = null;

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function pad4(n) { return n < 1000 ? ('000' + n).slice(-4) : '' + n; }
  function tkey(y, m, d, h, mi) { return pad4(y) + pad2(m) + pad2(d) + pad2(h) + pad2(mi); }

  function init(data) {
    if (!data || !data.terms || !data.lunar) throw new Error('ganzhi: 缺少数据');
    TERMS = data.terms;
    TERM_KEYS = TERMS.items.map(function (it) { return it[1]; });
    LUNAR = data.lunar;
    LUNAR_JD = LUNAR.map(function (r) { return jdn(r[0], r[1], r[2]); });
  }

  /* 儒略日（整数，格里高利历） */
  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) -
           Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }

  /* 二分：最后一个 key <= k 的下标 */
  function lastLE(arr, k) {
    var lo = 0, hi = arr.length - 1, res = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (arr[mid] <= k) { res = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return res;
  }
  /* 二分：第一个 key >= k 的下标 */
  function firstGE(arr, k) {
    var lo = 0, hi = arr.length - 1, res = arr.length;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (arr[mid] >= k) { res = mid; hi = mid - 1; } else { lo = mid + 1; }
    }
    return res;
  }
  /* 二分：最后一个 jd <= x */
  function lastJdLE(x) {
    var lo = 0, hi = LUNAR_JD.length - 1, res = 0;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (LUNAR_JD[mid] <= x) { res = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return res;
  }

  /* 某公历年内的全部节气（升序），返回 [{idx,name,key,y,m,d,h,mi}] */
  function termsOfYear(y) {
    var start = firstGE(TERM_KEYS, tkey(y, 1, 1, 0, 0));
    var end = firstGE(TERM_KEYS, tkey(y + 1, 1, 1, 0, 0));
    var out = [];
    for (var i = start; i < end; i++) out.push(termAt(i));
    return out;
  }
  function termAt(i) {
    var it = TERMS.items[i], s = it[1];
    return { idx: it[0], name: TERM[it[0]], key: s,
      y: +s.slice(0, 4), m: +s.slice(4, 6), d: +s.slice(6, 8),
      h: +s.slice(8, 10), mi: +s.slice(10, 12) };
  }
  /* 某公历年某个节气（名字）的时刻 */
  function termOfYear(y, name) {
    var idx = TERM.indexOf(name), list = termsOfYear(y);
    for (var i = 0; i < list.length; i++) if (list[i].idx === idx) return list[i];
    return null;
  }
  /* 当前时刻所在的节气（最后一个已过的节气） */
  function currentTerm(y, m, d, h, mi) {
    var i = lastLE(TERM_KEYS, tkey(y, m, d, h, mi));
    return i < 0 ? null : termAt(i);
  }
  /* 下一个节气 */
  function nextTerm(y, m, d, h, mi) {
    var k = tkey(y, m, d, h, mi);
    var i = firstGE(TERM_KEYS, k);
    if (i < TERM_KEYS.length && TERM_KEYS[i] <= k) i++;
    return i < TERM_KEYS.length ? termAt(i) : null;
  }

  /* 由天干、地支求 60 甲子序号 */
  function gzIndex(gan, zhi) { return ((6 * gan - 5 * zhi) % 60 + 60) % 60; }

  /* 日柱序号：0=甲子 */
  function dayIndex(y, m, d) { return ((jdn(y, m, d) + 49) % 60 + 60) % 60; }

  /* 时支序：23:00-00:59 为子(0) */
  function hourZhiIndex(h) { return Math.floor(((h + 1) % 24) / 2); }

  /* 月柱：以「节」为界（立春起寅月） */
  function monthGZ(y, m, d, h, mi, yearGanIdx) {
    var t = currentTerm(y, m, d, h, mi);
    if (!t) return { idx: 0, zhi: 0, gan: 0 };
    var ni = t.idx;
    if (ni % 2 === 1) { // 落在「气」上，向前找本月的「节」
      var k = t.key, i = lastLE(TERM_KEYS, k) - 1, t2 = null;
      while (i >= 0) { t2 = termAt(i); if (t2.idx % 2 === 0) break; i--; }
      if (t2) ni = t2.idx;
    }
    var zhi = ((ni / 2 | 0) + 1) % 12;
    // 五虎遁：寅月干 = (年干 % 5) * 2 + 2
    var yinGan = ((yearGanIdx % 5) * 2 + 2) % 10;
    var gan = ((yinGan + ((zhi - 2 + 12) % 12)) % 10 + 10) % 10;
    return { idx: gzIndex(gan, zhi), zhi: zhi, gan: gan };
  }

  /* 完整四柱 */
  function siZhu(o) {
    // o: {y,m,d,h,mi, ziNextDay:bool}
    var y = o.y, m = o.m, d = o.d, h = o.h, mi = o.mi || 0;
    var ziNextDay = o.ziNextDay !== false;

    // 年柱：立春换年
    var lichun = termOfYear(y, '立春');
    var yE = (lichun && tkey(y, m, d, h, mi) < lichun.key) ? y - 1 : y;
    var yearIdx = ((yE - 4) % 60 + 60) % 60;

    // 日柱：子时换日（23:00 起算次日）
    var jd = jdn(y, m, d);
    if (ziNextDay && h >= 23) jd += 1;
    var dayIdx = ((jd + 49) % 60 + 60) % 60;

    // 月柱
    var mo = monthGZ(y, m, d, h, mi, yearIdx % 10);

    // 时柱：五鼠遁
    var hz = hourZhiIndex(h);
    var hg = ((dayIdx % 10 % 5) * 2 + hz) % 10;
    var hourIdx = gzIndex(hg, hz);

    var out = {
      _jd: jdn(y, m, d), _ymd: [y, m, d],
      yearIdx: yearIdx, monthIdx: mo.idx, dayIdx: dayIdx, hourIdx: hourIdx,
      year: GAN[yearIdx % 10] + ZHI[yearIdx % 12],
      month: GAN[mo.idx % 10] + ZHI[mo.idx % 12],
      day: GAN[dayIdx % 10] + ZHI[dayIdx % 12],
      hour: GAN[hourIdx % 10] + ZHI[hourIdx % 12],
      yearGan: yearIdx % 10, yearZhi: yearIdx % 12,
      monthGan: mo.idx % 10, monthZhi: mo.idx % 12,
      dayGan: dayIdx % 10, dayZhi: dayIdx % 12,
      hourGan: hourIdx % 10, hourZhi: hourIdx % 12,
      shengxiao: SHENGXIAO[yearIdx % 12],
      jieqi: currentTerm(y, m, d, h, mi),
      nextJieqi: nextTerm(y, m, d, h, mi)
    };
    out.xunKong = xunKong(dayIdx);
    out.lunar = solar2lunar(y, m, d);
    return out;
  }

  /* 旬空（以日柱定） */
  function xunKong(dayIdx) {
    var shou = ((dayIdx % 12 - dayIdx % 10) + 12) % 12;
    return { zhi: [(shou + 10) % 12, (shou + 11) % 12],
             name: ZHI[(shou + 10) % 12] + ZHI[(shou + 11) % 12],
             xunShou: GAN[dayIdx % 10] + ZHI[shou] };
  }

  /* 公历 -> 农历 */
  function solar2lunar(y, m, d) {
    if (!LUNAR) return null;
    var jd = jdn(y, m, d), i = lastJdLE(jd), r = LUNAR[i];
    var day = jd - LUNAR_JD[i] + 1;
    if (day > r[6]) day = r[6];
    var lm = r[4], leap = r[5] === 1;
    var gz = (((r[3] - 4) % 60) + 60) % 60;
    return {
      year: r[3], month: lm, day: day, leap: leap,
      monName: (leap ? '闰' : '') + (LUNAR_MON[lm] || lm) + '月',
      text: (leap ? '闰' : '') + (LUNAR_MON[lm] || lm) + '月' + LUNAR_DAY[day],
      ganzhi: GAN[gz % 10] + ZHI[gz % 12],
      shengxiao: SHENGXIAO[gz % 12]
    };
  }

  /* 纳音（60 甲子） */
  var NAYIN = ['海中金','海中金','炉中火','炉中火','大林木','大林木','路旁土','路旁土','剑锋金','剑锋金',
    '山头火','山头火','涧下水','涧下水','城头土','城头土','白蜡金','白蜡金','杨柳木','杨柳木',
    '泉中水','泉中水','屋上土','屋上土','霹雳火','霹雳火','松柏木','松柏木','长流水','长流水',
    '砂中金','砂中金','山下火','山下火','平地木','平地木','壁上土','壁上土','金箔金','金箔金',
    '覆灯火','覆灯火','天河水','天河水','大驿土','大驿土','钗钏金','钗钏金','桑柘木','桑柘木',
    '大溪水','大溪水','沙中土','沙中土','天上火','天上火','石榴木','石榴木','大海水','大海水'];

  root.GZ = {
    GAN: GAN, ZHI: ZHI, TERM: TERM, NAYIN: NAYIN, SHENGXIAO: SHENGXIAO,
    LUNAR_MON: LUNAR_MON, LUNAR_DAY: LUNAR_DAY,
    init: init, jdn: jdn, gzIndex: gzIndex, dayIndex: dayIndex, siZhu: siZhu, xunKong: xunKong,
    solar2lunar: solar2lunar, termsOfYear: termsOfYear, termOfYear: termOfYear,
    currentTerm: currentTerm, nextTerm: nextTerm,
    ganzhiName: function (idx) { return GAN[idx % 10] + ZHI[idx % 12]; },
    zhiIndex: function (ch) { return ZHI.indexOf(ch); },
    ganIndex: function (ch) { return GAN.indexOf(ch); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GZ;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 八卦 / 六十四卦 / 京房纳甲 引擎
 * 规则来源：《周易》经传 + 京房八宫纳甲 + 《增删卜易》《卜筮正宗》通行法
 * 校验：与 4000 组万岁历真值、64 卦名表、纳甲表交叉验证（见 test/）
 */
;(function (root) {
  'use strict';
  var GAN = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
  var ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];

  /* 八卦：bin 自下而上，1=阳 */
  var TRI = {
    '乾': { bin: [1,1,1], wx: '金', xt: 1, ht: 6, img: '天', nat: '健' },
    '兑': { bin: [1,1,0], wx: '金', xt: 2, ht: 7, img: '泽', nat: '悦' },
    '离': { bin: [1,0,1], wx: '火', xt: 3, ht: 9, img: '火', nat: '丽' },
    '震': { bin: [1,0,0], wx: '木', xt: 4, ht: 3, img: '雷', nat: '动' },
    '巽': { bin: [0,1,1], wx: '木', xt: 5, ht: 4, img: '风', nat: '入' },
    '坎': { bin: [0,1,0], wx: '水', xt: 6, ht: 1, img: '水', nat: '陷' },
    '艮': { bin: [0,0,1], wx: '土', xt: 7, ht: 8, img: '山', nat: '止' },
    '坤': { bin: [0,0,0], wx: '土', xt: 8, ht: 2, img: '地', nat: '顺' }
  };
  var TRI_LIST = ['乾','兑','离','震','巽','坎','艮','坤'];

  /* 纳甲地支：内卦(下三爻) / 外卦(上三爻)，自下而上 */
  var NAJIA_ZHI = {
    '乾': [['子','寅','辰'], ['午','申','戌']],
    '坤': [['未','巳','卯'], ['丑','亥','酉']],
    '震': [['子','寅','辰'], ['午','申','戌']],
    '巽': [['丑','亥','酉'], ['未','巳','卯']],
    '坎': [['寅','辰','午'], ['申','戌','子']],
    '离': [['卯','丑','亥'], ['酉','未','巳']],
    '艮': [['辰','午','申'], ['戌','子','寅']],
    '兑': [['巳','卯','丑'], ['亥','酉','未']]
  };
  /* 纳甲天干：内 / 外 */
  var NAJIA_GAN = {
    '乾': ['甲','壬'], '坤': ['乙','癸'], '震': ['庚','庚'], '巽': ['辛','辛'],
    '坎': ['戊','戊'], '离': ['己','己'], '艮': ['丙','丙'], '兑': ['丁','丁']
  };

  /* 八宫卦名表：[上卦][下卦] */
  var NAMES = {
    '乾': { '乾':'乾为天','兑':'天泽履','离':'天火同人','震':'天雷无妄','巽':'天风姤','坎':'天水讼','艮':'天山遁','坤':'天地否' },
    '兑': { '乾':'泽天夬','兑':'兑为泽','离':'泽火革','震':'泽雷随','巽':'泽风大过','坎':'泽水困','艮':'泽山咸','坤':'泽地萃' },
    '离': { '乾':'火天大有','兑':'火泽睽','离':'离为火','震':'火雷噬嗑','巽':'火风鼎','坎':'火水未济','艮':'火山旅','坤':'火地晋' },
    '震': { '乾':'雷天大壮','兑':'雷泽归妹','离':'雷火丰','震':'震为雷','巽':'雷风恒','坎':'雷水解','艮':'雷山小过','坤':'雷地豫' },
    '巽': { '乾':'风天小畜','兑':'风泽中孚','离':'风火家人','震':'风雷益','巽':'巽为风','坎':'风水涣','艮':'风山渐','坤':'风地观' },
    '坎': { '乾':'水天需','兑':'水泽节','离':'水火既济','震':'水雷屯','巽':'水风井','坎':'坎为水','艮':'水山蹇','坤':'水地比' },
    '艮': { '乾':'山天大畜','兑':'山泽损','离':'山火贲','震':'山雷颐','巽':'山风蛊','坎':'山水蒙','艮':'艮为山','坤':'山地剥' },
    '坤': { '乾':'地天泰','兑':'地泽临','离':'地火明夷','震':'地雷复','巽':'地风升','坎':'地水师','艮':'地山谦','坤':'坤为地' }
  };
  /* 简单卦名（去象） */
  var SHORT = {
    '乾为天':'乾','兑为泽':'兑','离为火':'离','震为雷':'震','巽为风':'巽','坎为水':'坎','艮为山':'艮','坤为地':'坤'
  };
  function shortName(full) {
    if (SHORT[full]) return SHORT[full];
    return full.slice(2);
  }

  /* 五行生克 */
  var WX = ['木','火','土','金','水'];
  function wxSheng(a, b) { return (WX.indexOf(a) + 1) % 5 === WX.indexOf(b); }  // a 生 b
  function wxKe(a, b) { return (WX.indexOf(a) + 2) % 5 === WX.indexOf(b); }     // a 克 b
  /* 六亲：以宫五行为「我」 */
  function liuQin(gongWx, yaoWx) {
    if (gongWx === yaoWx) return '兄弟';
    if (wxSheng(yaoWx, gongWx)) return '父母';   // 生我者父母
    if (wxSheng(gongWx, yaoWx)) return '子孙';   // 我生者子孙
    if (wxKe(yaoWx, gongWx)) return '官鬼';      // 克我者官鬼
    if (wxKe(gongWx, yaoWx)) return '妻财';      // 我克者妻财
    return '';
  }
  /* 地支五行 */
  var ZHI_WX = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火',
                 '午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };

  /* 由六爻二进制求上下卦 */
  function triOf3(b) { // b: [下三爻] 或 [上三爻]
    var key = b[0] + '' + b[1] + '' + b[2];
    for (var k in TRI) {
      var t = TRI[k].bin;
      if (t[0] + '' + t[1] + '' + t[2] === key) return k;
    }
    return '乾';
  }
  function binToGua(bin) { // bin 6 位，自下而上
    var lower = triOf3(bin.slice(0, 3)), upper = triOf3(bin.slice(3, 6));
    return { bin: bin.slice(), lower: lower, upper: upper,
             name: NAMES[upper][lower], short: shortName(NAMES[upper][lower]) };
  }
  function nameToBin(name) { // 由「天风姤」这类全名反查六爻
    for (var u in NAMES) for (var l in NAMES[u]) if (NAMES[u][l] === name)
      return TRI[l].bin.concat(TRI[u].bin);
    return null;
  }

  /* 八宫世应表：宫 -> [本宫,一世...五世,游魂,归魂] 的 6 位二进制 */
  var PALACE_GUA = {};       // 卦名 -> {palace, gen(0-7), shi}
  var GEN_NAME = ['本宫','一世','二世','三世','四世','五世','游魂','归魂'];
  var SHI_POS = [6, 1, 2, 3, 4, 5, 4, 3];
  (function buildPalace() {
    for (var p in TRI) {
      var base = TRI[p].bin.concat(TRI[p].bin); // 八纯卦
      var seq = [base];
      var cur = base.slice();
      for (var i = 0; i < 5; i++) {          // 一世~五世
        cur = cur.slice(); cur[i] = cur[i] ? 0 : 1; seq.push(cur.slice());
      }
      var you = cur.slice(); you[3] = you[3] ? 0 : 1;  // 游魂：五世再变第四爻
      seq.push(you);
      var gui = you.slice(); gui[0] = gui[0]?0:1; gui[1] = gui[1]?0:1; gui[2] = gui[2]?0:1;
      seq.push(gui);                          // 归魂：游魂下卦全变
      for (var g = 0; g < 8; g++) {
        var b = seq[g], nm = NAMES[triOf3(b.slice(3,6))][triOf3(b.slice(0,3))];
        PALACE_GUA[nm] = { palace: p, palaceWx: TRI[p].wx, gen: g, genName: GEN_NAME[g],
                           shi: SHI_POS[g], bin: b.slice() };
      }
    }
  })();

  /* 六神（六兽）：以日干起，自初爻向上 */
  var LIUSHEN = ['青龙','朱雀','勾陈','螣蛇','白虎','玄武'];
  function liuShenStart(dayGan) {
    // 甲乙青龙，丙丁朱雀，戊勾陈，己螣蛇，庚辛白虎，壬癸玄武
    var map = { '甲':0,'乙':0,'丙':1,'丁':1,'戊':2,'己':3,'庚':4,'辛':4,'壬':5,'癸':5 };
    return map[dayGan] != null ? map[dayGan] : 0;
  }

  /* 排出一个卦的完整爻位信息（不含变卦） */
  function paipanOne(bin, dayGan) {
    var gua = binToGua(bin);
    var info = PALACE_GUA[gua.name];
    if (!info) throw new Error('未知卦: ' + gua.name);
    var lower = gua.lower, upper = gua.upper;
    var zhiArr = NAJIA_ZHI[lower][0].concat(NAJIA_ZHI[upper][1]);
    var ganArr = [NAJIA_GAN[lower][0], NAJIA_GAN[lower][0], NAJIA_GAN[lower][0],
                  NAJIA_GAN[upper][1], NAJIA_GAN[upper][1], NAJIA_GAN[upper][1]];
    var ls0 = liuShenStart(dayGan || '甲');
    var lines = [];
    for (var i = 0; i < 6; i++) {
      var z = zhiArr[i], zw = ZHI_WX[z];
      lines.push({
        pos: i + 1,                 // 1=初爻
        yang: bin[i] === 1,
        zhi: z,
        zhiWx: zw,
        gan: ganArr[i],
        ganZhi: ganArr[i] + z,
        liuqin: liuQin(info.palaceWx, zw),
        shishen: LIUSHEN[(ls0 + i) % 6],
        isShi: info.shi === i + 1,
        isYing: ((info.shi - 1 + 3) % 6) + 1 === i + 1
      });
    }
    return {
      bin: bin.slice(), name: gua.name, short: gua.short,
      upper: upper, lower: upper === lower ? upper : lower,
      upperTri: upper, lowerTri: lower,
      palace: info.palace, palaceWx: info.palaceWx,
      gen: info.gen, genName: info.genName,
      shi: info.shi, ying: ((info.shi - 1 + 3) % 6) + 1,
      lines: lines,
      symbol: TRI[upper].img + TRI[lower].img
    };
  }

  /* 本宫八纯卦（用于伏神） */
  function palacePure(palace) { return paipanOne(TRI[palace].bin.concat(TRI[palace].bin), '甲'); }

  /* 伏神：本卦所缺六亲，取本宫首卦同位之爻 */
  function fuShen(ben) {
    var pure = palacePure(ben.palace);
    var have = {};
    ben.lines.forEach(function (l) { have[l.liuqin] = true; });
    var out = [];
    for (var i = 0; i < 6; i++) {
      var pl = pure.lines[i];
      if (!have[pl.liuqin]) {
        out.push({ pos: i + 1, liuqin: pl.liuqin, zhi: pl.zhi, zhiWx: pl.zhiWx,
                   ganZhi: pl.ganZhi, under: ben.lines[i].ganZhi });
      }
    }
    return out;
  }

  /* 变卦：动爻阴阳反转 */
  function bianGua(bin, moving) { // moving: [1..6]
    var b = bin.slice();
    moving.forEach(function (p) { b[p - 1] = b[p - 1] ? 0 : 1; });
    return b;
  }

  root.BAGUA = {
    TRI: TRI, TRI_LIST: TRI_LIST, NAMES: NAMES, PALACE_GUA: PALACE_GUA,
    ZHI: ZHI, GAN: GAN, ZHI_WX: ZHI_WX, LIUSHEN: LIUSHEN, GEN_NAME: GEN_NAME,
    triOf3: triOf3, binToGua: binToGua, nameToBin: nameToBin,
    liuQin: liuQin, liuShenStart: liuShenStart,
    paipanOne: paipanOne, palacePure: palacePure, fuShen: fuShen,
    bianGua: bianGua, shortName: shortName
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BAGUA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 六爻排盘引擎（京房纳甲法）
 * 规则：本卦/变卦/互卦/错卦/综卦、世应、六亲、六神、旬空、伏神、月建日辰、动爻
 * 起卦：铜钱摇卦（1:3:3:1）、时间起卦、数字起卦、手工录入
 */
;(function (root) {
  'use strict';
  var B = root.BAGUA, G = root.GZ;
  var ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];

  /* ---- 起卦：铜钱 ---- */
  /* 背数：0背(三正)=老阴交，1背=少阳单，2背=少阴拆，3背(三背)=老阳重 */
  function coinToYao(backs) {
    if (backs === 0) return { yang: false, moving: true, name: '老阴', mark: '交', symbol: '×' };
    if (backs === 1) return { yang: true, moving: false, name: '少阳', mark: '单', symbol: '—' };
    if (backs === 2) return { yang: false, moving: false, name: '少阴', mark: '拆', symbol: '- -' };
    return { yang: true, moving: true, name: '老阳', mark: '重', symbol: '○' };
  }
  function castByCoins(rand) {
    rand = rand || Math.random;
    var out = [];
    for (var i = 0; i < 6; i++) {
      var backs = 0, faces = [];
      for (var j = 0; j < 3; j++) {
        var v = rand() < 0.5 ? 1 : 0; // 1=背
        backs += v; faces.push(v ? '背' : '正');
      }
      var y = coinToYao(backs);
      y.pos = i + 1; y.backs = backs; y.faces = faces;
      out.push(y);
    }
    return out;
  }

  /* ---- 时间起卦：以年月日时数（先天卦数）---- */
  function castByTime(sz) {
    // 上卦 = (年支数 + 月 + 日) % 8，下卦 = (年支数 + 月 + 日 + 时支数) % 8
    var yz = sz.yearZhi + 1, mo = sz.lunar ? sz.lunar.month : 1, dd = sz.lunar ? sz.lunar.day : 1,
        hz = sz.hourZhi + 1;
    var up = mod8(yz + mo + dd), lo = mod8(yz + mo + dd + hz);
    var dong = (yz + mo + dd + hz) % 6 || 6;
    return buildFromTrigrams(up, lo, [dong]);
  }
  function mod8(n) { var r = n % 8; return r === 0 ? 8 : r; }

  /* 先天卦数 -> 卦 */
  var XT = { 1: '乾', 2: '兑', 3: '离', 4: '震', 5: '巽', 6: '坎', 7: '艮', 8: '坤' };
  function buildFromTrigrams(upNum, loNum, moving) {
    var up = B.TRI[XT[upNum]].bin, lo = B.TRI[XT[loNum]].bin;
    var bin = lo.concat(up);
    var out = [];
    for (var i = 0; i < 6; i++)
      out.push({ pos: i + 1, yang: bin[i] === 1, moving: moving.indexOf(i + 1) >= 0,
                 name: moving.indexOf(i + 1) >= 0 ? '动' : '静', symbol: bin[i] ? '—' : '- -' });
    return out;
  }

  /* ---- 数字起卦 ---- */
  function castByNumber(a, b) {
    if (b == null) { b = a; }
    var up = mod8(a), lo = mod8(b), dong = ((a + b) % 6) || 6;
    return buildFromTrigrams(up, lo, [dong]);
  }

  /* ---- 主排盘 ---- */
  /* yaoList: [{yang, moving}] 自下而上 6 爻；sz: GZ.siZhu 结果 */
  function paipan(yaoList, sz, opt) {
    opt = opt || {};
    var bin = yaoList.map(function (y) { return y.yang ? 1 : 0; });
    var moving = [];
    yaoList.forEach(function (y, i) { if (y.moving) moving.push(i + 1); });

    var ben = B.paipanOne(bin, sz.day[0]);
    var bianBin = moving.length ? B.bianGua(bin, moving) : null;
    var bian = bianBin ? B.paipanOne(bianBin, sz.day[0]) : null;
    if (bian) { // 变卦六亲以本卦宫五行为「我」
      bian.lines.forEach(function (l) { l.liuqin = B.liuQin(ben.palaceWx, l.zhiWx); });
    }
    // 互卦：2-3-4 爻为下卦，3-4-5 爻为上卦
    var huBin = [bin[1], bin[2], bin[3], bin[2], bin[3], bin[4]];
    var hu = B.paipanOne(huBin, sz.day[0]);
    // 错卦：六爻全变；综卦：颠倒
    var cuoBin = bin.map(function (x) { return x ? 0 : 1; });
    var zongBin = bin.slice().reverse();
    var cuo = B.paipanOne(cuoBin, sz.day[0]);
    var zong = B.paipanOne(zongBin, sz.day[0]);

    // 旬空标记
    var kong = sz.xunKong.zhi;
    function markKong(lines) {
      lines.forEach(function (l) {
        var zi = ZHI.indexOf(l.zhi);
        l.isKong = kong.indexOf(zi) >= 0;
        l.kongName = l.isKong ? '空' : '';
      });
    }
    markKong(ben.lines); markKong(bian ? bian.lines : []);

    // 伏神
    var fu = B.fuShen(ben);

    // 月建 / 日辰 对每爻的作用
    var monthZhi = sz.monthZhi, dayZhi = sz.dayZhi;
    function relation(zhi) {
      var z = ZHI.indexOf(zhi), m = monthZhi, d = dayZhi;
      return {
        month: zhiRel(z, m), day: zhiRel(z, d),
        monthChong: (z - m + 12) % 12 === 6,
        dayChong: (z - d + 12) % 12 === 6,
        dayHe: (z + d) % 12 === 1 || Math.abs(z - d) === 1,
        kong: kong.indexOf(z) >= 0
      };
    }
    ben.lines.forEach(function (l) {
      l.rel = relation(l.zhi);
      l.moving = moving.indexOf(l.pos) >= 0;
      l.bian = null;
      if (l.moving && bian) {
        var bl = bian.lines[l.pos - 1];
        l.bian = { zhi: bl.zhi, zhiWx: bl.zhiWx, liuqin: bl.liuqin, rel: relation(bl.zhi) };
      }
    });

    // 神煞
    markShenSha(ben.lines, sz);
    if (bian) markShenSha(bian.lines, sz);

    // 三合局 / 反吟伏吟
    var sanhe = sanHeJu(ben.lines, bian ? bian.lines : null, moving);
    var fy = fanYinFuYin(ben, bian);

    // 六冲 / 六合 卦
    var Z = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
    var chongN = 0, heN = 0;
    for (var q = 0; q < 3; q++) {
      var a = Z.indexOf(ben.lines[q].zhi), b2 = Z.indexOf(ben.lines[q + 3].zhi);
      if (((a - b2) % 12 + 12) % 12 === 6) chongN++;
      if ((a + b2) % 12 === 1) heN++;
    }
    var isLiuChong = chongN === 3, isLiuHe = heN === 3;

    // 六亲齐全性 / 缺神
    var qinCount = {};
    ben.lines.forEach(function (l) { qinCount[l.liuqin] = (qinCount[l.liuqin] || 0) + 1; });

    return {
      ben: ben, bian: bian, hu: hu, cuo: cuo, zong: zong,
      moving: moving, fuShen: fu, qinCount: qinCount,
      isLiuChong: isLiuChong, isLiuHe: isLiuHe,
      sanHe: sanhe, fanYin: fy.fan, fuYin: fy.fu,
      xing: zhiXing(ben.lines), jinTui: jinTui(ben.lines),
      guaFlags: (isLiuChong ? ['六冲卦'] : []).concat(isLiuHe ? ['六合卦'] : []),
      sz: sz, yaoList: yaoList,
      castAt: opt.castAt || null, method: opt.method || '铜钱摇卦',
      question: opt.question || '', gender: opt.gender || '', note: opt.note || ''
    };
  }

  /* ===== 神煞（六爻常用，以日支、日干起）===== */
  var ZHI_S = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  var YIMA = { '申':'寅','子':'寅','辰':'寅','寅':'申','午':'申','戌':'申',
               '巳':'亥','酉':'亥','丑':'亥','亥':'巳','卯':'巳','未':'巳' };
  var TAOHUA = { '申':'酉','子':'酉','辰':'酉','寅':'卯','午':'卯','戌':'卯',
                 '巳':'午','酉':'午','丑':'午','亥':'子','卯':'子','未':'子' };
  var JIANGXING = { '申':'子','子':'子','辰':'子','寅':'午','午':'午','戌':'午',
                    '巳':'酉','酉':'酉','丑':'酉','亥':'卯','卯':'卯','未':'卯' };
  var HUAGAI = { '申':'辰','子':'辰','辰':'辰','寅':'戌','午':'戌','戌':'戌',
                 '巳':'丑','酉':'丑','丑':'丑','亥':'未','卯':'未','未':'未' };
  var GUIREN = { '甲':'丑','戊':'丑','庚':'丑','乙':'子','己':'子','丙':'亥','丁':'亥',
                 '壬':'卯','癸':'卯','辛':'寅' };   /* 取其一位代表 */
  function shenShaOf(dayZhiCh, dayGanCh) {
    return { '驿马': YIMA[dayZhiCh], '桃花': TAOHUA[dayZhiCh],
             '将星': JIANGXING[dayZhiCh], '华盖': HUAGAI[dayZhiCh],
             '贵人': GUIREN[dayGanCh] };
  }
  function markShenSha(lines, sz) {
    var map = shenShaOf(ZHI_S[sz.dayZhi], sz.day[0]);
    lines.forEach(function (l) {
      var tags = [];
      for (var k in map) if (map[k] === l.zhi) tags.push(k);
      l.shensha = tags;
    });
    return map;
  }

  /* ===== 三刑 ===== */
  var XING = [
    ['寅','巳','申'], ['丑','戌','未'], ['子','卯'],
    ['辰','辰'], ['午','午'], ['酉','酉'], ['亥','亥']
  ];
  function xingOf(zhi) {
    var out = [];
    XING.forEach(function (g) {
      if (g.indexOf(zhi) >= 0) {
        out.push(g.join(''));
      }
    });
    return out;
  }
  function zhiXing(lines, moving) {
    var res = [];
    lines.forEach(function (l) {
      if (l.moving || l.isKong) {
        var x = xingOf(l.zhi);
        if (x.length) res.push({ pos: l.pos, zhi: l.zhi, x: x });
      }
    });
    return res;
  }

  /* ===== 进神退神 ===== */
  var JIN = { '寅':'卯','申':'酉','巳':'午','亥':'子','丑':'辰','戌':'丑','未':'戌','辰':'未','子':'亥','午':'巳','卯':'寅','酉':'申' };
  function jinTui(lines) {
    var out = [];
    lines.forEach(function (l) {
      if (!l.moving || !l.bian) return;
      if (JIN[l.zhi] === l.bian.zhi) out.push({ pos: l.pos, zhi: l.zhi, bian: l.bian.zhi, kind: '进' });
      else if (JIN[l.bian.zhi] === l.zhi) out.push({ pos: l.pos, zhi: l.zhi, bian: l.bian.zhi, kind: '退' });
    });
    return out;
  }

  /* ===== 十二长生（简化版，按五行论长生旺墓） ===== */
  var CHANGSHENG = {
    '木': { '长生':'亥','帝旺':'卯','墓':'未' },
    '火': { '长生':'寅','帝旺':'午','墓':'戌' },
    '金': { '长生':'巳','帝旺':'酉','墓':'丑' },
    '土': { '长生':'申','帝旺':'子','墓':'辰' },
    '水': { '长生':'申','帝旺':'子','墓':'辰' }
  };
  function changSheng(zhi, wx) {
    var cs = CHANGSHENG[wx]; if (!cs) return null;
    if (zhi === cs['长生']) return '长生';
    if (zhi === cs['帝旺']) return '帝旺';
    if (zhi === cs['墓']) return '入墓';
    return null;
  }

  /* ===== 三合局 ===== */
  var SANHE = [['申','子','辰','水'], ['亥','卯','未','木'],
               ['寅','午','戌','火'], ['巳','酉','丑','金']];
  function sanHeJu(lines, bianLines, moving) {
    var set = {};
    // 动爻 + 其变爻参与成局
    moving.forEach(function (p) {
      set[lines[p - 1].zhi] = 1;
      if (bianLines) set[bianLines[p - 1].zhi] = 1;
    });
    var out = [];
    SANHE.forEach(function (g) {
      if (set[g[0]] && set[g[1]] && set[g[2]]) out.push(g[3] + '局（' + g[0] + g[1] + g[2] + '）');
    });
    return out;
  }

  /* ===== 反吟 / 伏吟 ===== */
  function fanYinFuYin(ben, bian) {
    if (!bian) return { fan: false, fu: false };
    var fan = 0, fu = 0;
    for (var i = 0; i < 6; i++) {
      var a = ZHI_S.indexOf(ben.lines[i].zhi), b = ZHI_S.indexOf(bian.lines[i].zhi);
      if (a === b) fu++;
      if (((a - b) % 12 + 12) % 12 === 6) fan++;
    }
    return { fan: fan === 6, fu: fu === 6, fanN: fan, fuN: fu };
  }

  /* 地支关系：同 / 生 / 克 / 无 */
  var ZHI_ELEM = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火',
                   '午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };
  function wxSheng(a, b) { var W = ['木','火','土','金','水'];
    return (W.indexOf(a) + 1) % 5 === W.indexOf(b); }
  function wxKe(a, b) { var W = ['木','火','土','金','水'];
    return (W.indexOf(a) + 2) % 5 === W.indexOf(b); }

  /* 支对支：返回 '同'|'生我'|'我生'|'克我'|'我克' */
  function zhiRel(zi, other) {
    var a = ZHI_ELEM[ZHI[zi]], b = ZHI_ELEM[ZHI[other]];
    if (a === b) return '比和';
    if (wxSheng(b, a)) return '生我';
    if (wxSheng(a, b)) return '我生';
    if (wxKe(b, a)) return '克我';
    if (wxKe(a, b)) return '我克';
    return '';
  }

  root.LIUYAO = {
    coinToYao: coinToYao, castByCoins: castByCoins, castByTime: castByTime,
    shenShaOf: shenShaOf, SANHE: SANHE, xingOf: xingOf, jinTui: jinTui, changSheng: changSheng,
    castByNumber: castByNumber, buildFromTrigrams: buildFromTrigrams,
    paipan: paipan, zhiRel: zhiRel, ZHI_ELEM: ZHI_ELEM, mod8: mod8, XT: XT
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.LIUYAO;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 小六壬（诸葛马前课）—— 月、日、时 三宫推算
 * 依据通行口诀法：大安起正月，落宫起初一，落宫起子时
 */
;(function (root) {
  'use strict';
  var GONG = [
    { idx: 1, name: '大安', plain: '稳。别折腾，保持现状最有利。', wx: '木', shen: '青龙', dir: '东方', num: '一、五、七',
      jue: '身不动时', duan: '大安事事昌，求谋在东方；失物去不远，宅舍保平安；' +
        '行人身未动，病者主无妨；将军还旧阵，仔细好商量。' },
    { idx: 2, name: '留连', plain: '拖。事情黏住不动，急也没用。', wx: '水', shen: '玄武', dir: '北方', num: '二、八、十',
      jue: '卒未归时', duan: '留连事难成，求谋日未明；官事凡宜缓，去者未回程；' +
        '失物南方见，急讨方称心；更须防口舌，人口且平平。' },
    { idx: 3, name: '速喜', plain: '快。好消息来得急，抓住时机。', wx: '火', shen: '朱雀', dir: '南方', num: '三、六、九',
      jue: '人便至时', duan: '速喜喜来临，求财向南行；失物申未午，逢人路上寻；' +
        '官事有福德，病者无祸侵；田宅六畜吉，行人有信音。' },
    { idx: 4, name: '赤口', plain: '防。容易起口舌争执，说话小心。', wx: '金', shen: '白虎', dir: '西方', num: '四、七、十',
      jue: '官事凶时', duan: '赤口主口舌，官非切要防；失物急去寻，行人有惊慌；' +
        '鸡犬多作怪，病者出西方；更须防咀咒，恐怕染瘟殃。' },
    { idx: 5, name: '小吉', plain: '顺。小有收获，顺着走就行。', wx: '木', shen: '六合', dir: '东方', num: '一、五、七',
      jue: '人来喜时', duan: '小吉最吉昌，路上好商量；阳人来报喜，失物在坤方；' +
        '行人立便至，交易甚是强；凡事皆和合，病者祷上苍。' },
    { idx: 6, name: '空亡', plain: '虚。眼下看不到着落，别指望。', wx: '土', shen: '勾陈', dir: '中央', num: '三、六、九',
      jue: '音信稀时', duan: '空亡事不祥，阴人多乖张；求财无利益，行人有灾殃；' +
        '失物寻不见，官事主刑伤；病人逢暗鬼，祈保保安康。' }
  ];

  /* lunarMonth: 农历月(1-12)，lunarDay: 农历日(1-30)，hourZhi: 时支序(0=子) */
  function suan(lunarMonth, lunarDay, hourZhi) {
    var m = ((lunarMonth - 1) % 6 + 6) % 6;
    var d = ((m + lunarDay - 1) % 6 + 6) % 6;
    var h = ((d + hourZhi) % 6 + 6) % 6;
    return {
      month: GONG[m], day: GONG[d], hour: GONG[h],
      steps: [
        { label: '月宫（起正月）', pos: m + 1, gong: GONG[m] },
        { label: '日宫（起初一）', pos: d + 1, gong: GONG[d] },
        { label: '时宫（起子时）', pos: h + 1, gong: GONG[h] }
      ],
      result: GONG[h]
    };
  }
  /* 三个数（任意）起课：也可用于报数 */
  function suanByNumbers(a, b, c) {
    var m = ((a - 1) % 6 + 6) % 6;
    var d = ((m + b - 1) % 6 + 6) % 6;
    var h = ((d + c - 1) % 6 + 6) % 6;
    return { month: GONG[m], day: GONG[d], hour: GONG[h], result: GONG[h] };
  }

  root.LITREN = { GONG: GONG, suan: suan, suanByNumbers: suanByNumbers };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.LITREN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 梅花易数（邵康节）—— 时间起卦 / 数字起卦 / 体用生克
 * 上卦 = (年支数+月+日) % 8，下卦 = (年支数+月+日+时支数) % 8，动爻 % 6
 */
;(function (root) {
  'use strict';
  var B = root.BAGUA;
  var XT = { 1:'乾', 2:'兑', 3:'离', 4:'震', 5:'巽', 6:'坎', 7:'艮', 8:'坤' };
  var W = ['木','火','土','金','水'];
  function sheng(a, b) { return (W.indexOf(a) + 1) % 5 === W.indexOf(b); }
  function ke(a, b) { return (W.indexOf(a) + 2) % 5 === W.indexOf(b); }

  function mod8(n) { var r = n % 8; return r === 0 ? 8 : r; }
  function mod6(n) { var r = n % 6; return r === 0 ? 6 : r; }

  /* 时间起卦：yearZhi 为地支序(0=子) -> 数用 1-12 */
  function byTime(sz) {
    var y = sz.yearZhi + 1, mo = sz.lunar ? sz.lunar.month : 1, d = sz.lunar ? sz.lunar.day : 1,
        h = sz.hourZhi + 1;
    var up = mod8(y + mo + d);
    var lo = mod8(y + mo + d + h);
    var dong = mod6(y + mo + d + h);
    return build(up, lo, dong);
  }
  function byNumbers(a, b) {
    var up = mod8(a), lo = mod8(b == null ? a : b);
    var dong = mod6(a + (b == null ? a : b));
    return build(up, lo, dong);
  }
  function build(upNum, loNum, dong) {
    var up = XT[upNum], lo = XT[loNum];
    var bin = B.TRI[lo].bin.concat(B.TRI[up].bin);
    var ben = B.binToGua(bin);
    var bianBin = bin.slice();
    bianBin[dong - 1] = bianBin[dong - 1] ? 0 : 1;
    var bian = B.binToGua(bianBin);
    // 互卦：本卦 2-3-4 / 3-4-5
    var huBin = [bin[1], bin[2], bin[3], bin[2], bin[3], bin[4]];
    var hu = B.binToGua(huBin);
    // 体用：动爻所在之卦为用，另一为体（动爻 1-3 为下卦用）
    var yongIsLower = dong <= 3;
    var tiTri = yongIsLower ? up : lo;
    var yongTri = yongIsLower ? lo : up;
    var tiWx = B.TRI[tiTri].wx, yongWx = B.TRI[yongTri].wx;
    var bianTri = B.triOf3(yongIsLower ? bianBin.slice(0,3) : bianBin.slice(3,6));
    var bianWx = B.TRI[bianTri].wx;
    return {
      upNum: upNum, loNum: loNum, dong: dong,
      up: up, lo: lo, ben: ben, bian: bian, hu: hu,
      ti: { tri: tiTri, wx: tiWx }, yong: { tri: yongTri, wx: yongWx },
      bianWx: bianWx,
      guanxi: guanxi(tiWx, yongWx),
      bianGuanxi: guanxi(tiWx, bianWx),
      huWx: null
    };
  }
  function guanxi(ti, yong) {
    if (ti === yong) return { code: '比和', luck: '吉', text: '体用比和，谋事顺遂，所求易成。' };
    if (sheng(yong, ti)) return { code: '用生体', luck: '大吉', text: '用生体，得外力相助，事有进益，求谋有成。' };
    if (sheng(ti, yong)) return { code: '体生用', luck: '小凶', text: '体生用，己力耗泄于外，费力而少成，宜节劳。' };
    if (ke(yong, ti)) return { code: '用克体', luck: '凶', text: '用克体，外力相逼，事多阻滞，宜退守待时。' };
    if (ke(ti, yong)) return { code: '体克用', luck: '中吉', text: '体克用，己能制事，虽劳而有功，可成。' };
    return { code: '', luck: '', text: '' };
  }

  root.MEIHUA = { byTime: byTime, byNumbers: byNumbers, build: build, guanxi: guanxi, XT: XT };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MEIHUA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 六爻断卦规则参考（依《增删卜易》《卜筮正宗》通行法）
 * 输出「用神、旺衰、动变、应期」的结构化参考，不作绝对断言。
 */
;(function (root) {
  'use strict';
  var W = ['木','火','土','金','水'];
  function sheng(a, b) { return (W.indexOf(a) + 1) % 5 === W.indexOf(b); }

  /* 问事类别 -> 用神 */
  var YONGSHEN_MAP = [
    { keys: ['财', '钱', '生意', '买卖', '投资', '股票', '工资', '讨债', '贷', '妻', '货物', '合同款'], qin: '妻财' },
    { keys: ['官', '工作', '事业', '考试', '功名', '求职', '升迁', '官司', '诉讼', '病', '疾', '盗', '夫', '领导', '面试'], qin: '官鬼' },
    { keys: ['父母', '长辈', '文书', '房', '屋', '车', '证', '合同', '学业', '消息', '信', '论文', '考试卷'], qin: '父母' },
    { keys: ['子', '女', '孩子', '怀孕', '生育', '宠物', '下属', '学生', '药', '医', '平安', '出行平安'], qin: '子孙' },
    { keys: ['兄弟', '朋友', '同', '合伙', '合作', '竞争', '比', '同事'], qin: '兄弟' },
    { keys: ['婚', '感情', '恋爱', '对象', '夫', '妻'], qin: '妻财' }
  ];
  function pickYongShen(question) {
    var q = question || '';
    for (var i = 0; i < YONGSHEN_MAP.length; i++) {
      var m = YONGSHEN_MAP[i];
      for (var j = 0; j < m.keys.length; j++) if (q.indexOf(m.keys[j]) >= 0) return m.qin;
    }
    return null;
  }

  /* 旺衰：综合月建、日辰、旬空 */
  function judge(line, sz) {
    var flags = [], score = 0;
    var m = line.rel ? line.rel.month : '', d = line.rel ? line.rel.day : '';
    if (m === '比和') { score += 2; flags.push('临月建（旺）'); }
    else if (m === '生我') { score += 2; flags.push('月建生扶（相）'); }
    else if (m === '克我') { score -= 2; flags.push('月建克制（衰）'); }
    else if (m === '我克') { score -= 1; flags.push('月建耗气'); }
    else if (m === '我生') { score -= 1; flags.push('月建泄气'); }
    if (line.rel && line.rel.monthChong) { score -= 1; flags.push('月破'); }

    if (d === '比和') { score += 1.5; flags.push('临日辰（得日）'); }
    else if (d === '生我') { score += 1.5; flags.push('日辰生扶'); }
    else if (d === '克我') { score -= 1.5; flags.push('日辰克制'); }
    if (line.rel && line.rel.dayChong) { score -= 1.5; flags.push('日冲（暗动或散）'); }

    if (line.isKong) { score -= 1; flags.push('旬空（暂时无力）'); }
    if (line.moving) { score += 0.5; flags.push('发动（动则有变）'); }

    var level = score >= 2 ? '旺相' : score >= 0 ? '中和' : score >= -2 ? '偏弱' : '休囚';
    return { score: score, level: level, flags: flags };
  }

  /* 主分析 */
  function analyze(pan, question) {
    var yongQin = pickYongShen(question);
    var lines = pan.ben.lines;
    var res = { yongQin: yongQin, question: question, notes: [], wang: null };

    if (!yongQin) {
      res.notes.push('未从问题中识别出明确用神：可按问事取用（财→妻财、官→官鬼、文书房车→父母、子女医药→子孙、朋友竞争→兄弟），或直接看世爻与动爻。');
      yongQin = '世爻';
    }
    res.yongQin = yongQin;

    if (yongQin === '世爻') {
      var shiLine = lines[pan.ben.shi - 1];
      res.yongLines = [shiLine];
    } else {
      res.yongLines = lines.filter(function (l) { return l.liuqin === yongQin; });
    }

    if (!res.yongLines.length) {
      var fu = pan.fuShen.filter(function (f) { return f.liuqin === yongQin; });
      if (fu.length) {
        res.notes.push('用神「' + yongQin + '」不上卦，伏于' + fu.map(function (f) {
          return '第' + f.pos + '爻' + f.under + '之下（' + f.ganZhi + '）';
        }).join('、') + '，需看伏神能否透出（得日月生扶、或飞神被冲开）。');
        res.fuYong = fu;
      } else {
        res.notes.push('用神「' + yongQin + '」不上卦且无伏神，事多无着落，宜再看世应与动爻。');
      }
    } else {
      res.wang = res.yongLines.map(function (l) { return judge(l, pan.sz); });
      var l0 = res.yongLines[0];
      res.notes.push('用神「' + yongQin + '」在' + res.yongLines.map(function (l) {
        return '第' + l.pos + '爻（' + l.ganZhi + '，' + (l.isShi ? '世' : l.isYing ? '应' : '闲') + '）';
      }).join('、') + '。');
      var w = res.wang[0];
      res.notes.push('旺衰：' + w.level + '（' + w.flags.join('、') + '）。');
    }

    // 动爻分析
    if (pan.moving.length) {
      pan.moving.forEach(function (p) {
        var l = lines[p - 1];
        var b = l.bian;
        var s = '第' + p + '爻 ' + l.liuqin + l.ganZhi + ' 发动';
        if (b) {
          s += '，化' + b.liuqin + b.zhi;
          var r = b.rel;
          if (r.day === '生我' || r.month === '生我') s += '（回头生，得助）';
          else if (r.day === '克我' || r.month === '克我') s += '（回头克，受制）';
          else if (b.liuqin === l.liuqin) s += '（化进/化退，看地支进退）';
          else if (b.zhiWx && l.zhiWx && sheng(b.zhiWx, l.zhiWx)) s += '（化回头生）';
        }
        res.notes.push(s + '。');
      });
    } else {
      res.notes.push('六爻安静，无动爻，以世应、用神与日月生克为主，事态较平稳。');
    }

    // 世应
    var shi = lines[pan.ben.shi - 1], ying = lines[pan.ben.ying - 1];
    res.shi = shi; res.ying = ying;
    res.notes.push('世爻 ' + shi.liuqin + shi.ganZhi + '，应爻 ' + ying.liuqin + ying.ganZhi +
      '；' + (shi.zhiWx === ying.zhiWx ? '世应比和，主客相安。' :
        sheng(shi.zhiWx, ying.zhiWx) ? '世生应，我求于人，主动付出。' :
        sheng(ying.zhiWx, shi.zhiWx) ? '应生世，人来助我，事有外援。' : '世应相克，主客相争，需调和。'));

    // 应期提示
    res.yingQi = [];
    if (res.yongLines.length) {
      var w0 = res.wang && res.wang[0];
      if (w0 && w0.level === '旺相') res.yingQi.push('用神旺相，应期多在本月内、或值用神之日（' + res.yongLines[0].zhi + '日）。');
      else if (w0 && w0.level === '休囚') res.yingQi.push('用神休囚，应期多在生扶用神之日（' + shengZhi(res.yongLines[0].zhi) + '日）或出空之后。');
      if (res.yongLines[0].isKong) res.yingQi.push('用神旬空，应期在出空之日（' + res.yongLines[0].zhi + '日之后一旬）或冲空之日。');
    }
    res.yingQi.push('六爻应期以「值、合、冲、填实」为要，具体日期需结合实际事象参看。');

    return res;
  }
  function shengZhi(zhi) {
    var ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
    var E = ['水','土','木','木','土','火','火','土','金','金','土','水'];
    var i = ZHI.indexOf(zhi), e = E[i], Wx = ['木','火','土','金','水'];
    var gen = Wx[(Wx.indexOf(e) - 1 + 5) % 5];
    var out = [];
    for (var k = 0; k < 12; k++) if (E[k] === gen) out.push(ZHI[k]);
    return out.join('、') || zhi;
  }

  root.JIEGUA = { analyze: analyze, pickYongShen: pickYongShen, judge: judge, YONGSHEN_MAP: YONGSHEN_MAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.JIEGUA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 白话解卦引擎 —— 把六爻术语翻译成人话
 * 输出：结论 / 把握度 / 理由 / 精确应期 / 建议 / 学习注解
 */
;(function (root) {
  'use strict';

  /* 六十四卦一句话卦意（通行本大意） */
  var GUA_YI = {
    '乾': '刚健有力，宜主动进取，但要守正不骄。',
    '坤': '柔顺承载，宜顺势而为，不宜强出头。',
    '屯': '万事开头难，宜守不宜进，先扎稳根。',
    '蒙': '眼下一片蒙昧，宜请教明白人，别自己瞎摸。',
    '需': '等待的卦，急也没用，养好状态自然有时机。',
    '讼': '争讼之象，能和解就别硬碰，赢了也伤。',
    '师': '要用兵就得有纪律，做事先立规矩、找对人带队。',
    '比': '亲近团结的卦，找人合作、跟对人，成事快。',
    '小畜': '小有积蓄，火候未到，先攒着别急着用。',
    '履': '如踩虎尾，谨慎前行，一步都不能乱。',
    '泰': '通泰之卦，上下通气，是顺的时候。',
    '否': '闭塞不通，硬闯无益，守着等转机。',
    '同人': '与人和同，宜合作、宜公开，别单打独斗。',
    '大有': '大有所获，是丰盛之象，守成比扩张重要。',
    '谦': '谦虚受益，低调反而得利，张扬招损。',
    '豫': '安乐和悦，但要有备无患，别乐过头。',
    '随': '随顺时势，跟对方向就顺，别逆着来。',
    '蛊': '积弊已久，该整顿了，不动手会烂下去。',
    '临': '居高临下，宜以柔待下，事情在往上走。',
    '观': '观察之卦，先看不动，看清了再下手。',
    '噬嗑': '有障碍要咬开，该硬就硬，别拖。',
    '贲': '文饰之美，好看不等于实用，重实质。',
    '剥': '剥落衰退，宜守不宜动，保住本钱最重要。',
    '复': '一阳来复，转机初现，回到正道上就顺。',
    '无妄': '不妄为则吉，老老实实反而无事，投机招灾。',
    '大畜': '大有蓄积，宜养精蓄锐，等大用。',
    '颐': '颐养之卦，管住嘴、养好身，别贪。',
    '大过': '阳刚过盛，非常时期要用非常手段，但风险大。',
    '坎': '重重险陷，硬闯不行，守信守正慢慢涉过。',
    '离': '附丽光明，靠对人、找对平台，柔顺守中。',
    '咸': '感应相通，真诚相感则合，刻意反而远。',
    '恒': '恒久之道，贵在坚持，别三天打鱼两天晒网。',
    '遁': '该退就退，及时抽身是智慧，不是失败。',
    '大壮': '势头正盛，但别仗势妄动，守正才长久。',
    '晋': '晋升前进之象，柔顺上进，一步一步来。',
    '明夷': '光明受伤，宜韬光养晦，别硬出头。',
    '家人': '家道之卦，先安内再攘外，家里理顺了事才顺。',
    '睽': '乖离不合，求同存异，别指望完全一致。',
    '蹇': '行路艰难，宜停下反身修己，别硬闯。',
    '解': '险难解除，该行动就行动，别拖成旧账。',
    '损': '减损之卦，先付出后得益，舍小得大。',
    '益': '增益之卦，见善则迁，有好处要抓住。',
    '夬': '决断之卦，该断就断，拖下去更麻烦。',
    '姤': '不期而遇，防微杜渐，小事别让它变大。',
    '萃': '聚集之卦，聚人聚财，宜成事不宜散。',
    '升': '上升之卦，积小成大，稳着往上走。',
    '困': '困穷之象，守志待时，别在坎上乱撞。',
    '井': '井养不穷，修好自己，自然有人来取。',
    '革': '变革之卦，时机到了就改，顺天应人。',
    '鼎': '鼎新之卦，稳重养贤，新局要慢慢立。',
    '震': '震动惊惧，遇惊不乱，稳住就过去了。',
    '艮': '止之卦，该停就停，适可而止。',
    '渐': '渐进之卦，循序而行，快不得。',
    '归妹': '婚嫁失序，名分不正则多波折，守正为宜。',
    '丰': '丰盛之象，日中则昃，守成防衰。',
    '旅': '旅居在外，柔顺谨慎，别惹事。',
    '巽': '谦逊入微，柔顺渗透，以软办法办硬事。',
    '兑': '和悦之卦，以诚悦人，别光靠嘴。',
    '涣': '涣散之象，人心易散，宜聚不宜散。',
    '节': '节制之卦，适度则安，过头则苦。',
    '中孚': '诚信感物，以诚待人，事多可成。',
    '小过': '小有过越，宜做小事不宜做大事，低调。',
    '既济': '事已成功，守成防乱，别在终点翻船。',
    '未济': '尚未完成，谨慎前行，最后一步最险。'
  };

  /* 问事类别 -> 用神 + 白话对象 + 专属建议 */
  var KINDS = {
    love:   { qin: '官鬼', name: '感情', obj: '这段感情',
      tips: ['主动一点比等对方开口有用，卦里没让你憋着。',
             '别急着要一个明确答案，先看对方实际的行动。'] },
    career: { qin: '官鬼', name: '事业', obj: '这份工作',
      tips: ['把手上的事做扎实，比到处投简历更管用。',
             '如果要动，先确认下家再走，别裸辞。'] },
    money:  { qin: '妻财', name: '财运', obj: '这笔钱',
      tips: ['能守住的先守住，别为了翻本加码。',
             '有进项就落地，别停在账面上。'] },
    health: { qin: '官鬼', name: '健康', obj: '身体状况',
      tips: ['该去查就去查，别自己吓自己，也别硬扛。',
             '作息和饮食先调过来，比吃什么补品都强。'] },
    study:  { qin: '父母', name: '学业', obj: '这次考试/学业',
      tips: ['按部就班刷题比押题靠谱。',
             '把基础题的准确率提上去，分数自然来。'] },
    travel: { qin: '世爻', name: '出行', obj: '这趟出行',
      tips: ['行程留点余量，别把时间卡太死。',
             '证件、票据提前备好，路上少生枝节。'] },
    lost:   { qin: '妻财', name: '寻物', obj: '丢的东西',
      tips: ['先回想最后一次见到它的地方，别急着买新的。',
             '问一问身边人，往往就在熟人手里。'] },
    lawsuit:{ qin: '官鬼', name: '官司', obj: '这场纠纷',
      tips: ['证据比道理重要，该留的记录先留好。',
             '能调解就别硬判，拖久了双方都伤。'] },
    coop:   { qin: '兄弟', name: '合作', obj: '这次合作',
      tips: ['先小人后君子，把分成和退出机制写清楚。',
             '对方的口头承诺别当数，落到纸面再说。'] },
    move:   { qin: '父母', name: '搬迁', obj: '这次搬迁',
      tips: ['先看实际住进去方不方便，别只看房。',
             '合同条款逐条读，押金和退租约定要写死。'] },
    marry:  { qin: '妻财', name: '婚姻', obj: '这段姻缘',
      tips: ['看对方怎么做事，比听他说什么可靠。',
             '家里人的态度早点摸清楚，别到最后才碰壁。'] },
    child:  { qin: '子孙', name: '求子/子女', obj: '子女之事',
      tips: ['身体先调理好，别急着求快。',
             '顺其自然，越是焦虑越是拧。'] },
    other:  { qin: null, name: '所问之事', obj: '这件事',
      tips: ['先把能控制的部分做好，剩下交给时间。',
             '事情没到最后一刻，别提前下结论。'] }
  };

  /* 代占对象：世爻代表谁 */
  var SUBJECTS = {
    '自己':   { who: '你自己', shiWord: '你自己', shiRole: 'self' },
    '对方':   { who: '对方',   shiWord: '对方',   shiRole: 'other' },
    '朋友':   { who: '这位朋友', shiWord: '这位朋友', shiRole: 'other' },
    '家人':   { who: '家人',   shiWord: '家人',   shiRole: 'other' },
    '合作方': { who: '合作方', shiWord: '合作方', shiRole: 'other' },
    '陌生人': { who: '对方',   shiWord: '对方',   shiRole: 'other' }
  };

  var ZHI = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
  var ZHI_WX = { '子':'水','丑':'土','寅':'木','卯':'木','辰':'土','巳':'火',
                 '午':'火','未':'土','申':'金','酉':'金','戌':'土','亥':'水' };
  var W = ['木','火','土','金','水'];
  function wxSheng(a, b) { return (W.indexOf(a) + 1) % 5 === W.indexOf(b); }
  function wxKe(a, b) { return (W.indexOf(a) + 2) % 5 === W.indexOf(b); }

  function pick(kind) { return KINDS[kind] || KINDS.other; }

  /* 儒略日 -> 公历 */
  function jdnToDate(jd) {
    var a = jd + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
    var d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4);
    var m = Math.floor((5 * e + 2) / 153);
    return { y: 100 * b + d - 4800 + Math.floor(m / 10),
             m: m + 3 - 12 * Math.floor(m / 10),
             d: e - Math.floor((153 * m + 2) / 5) + 1 };
  }

  /* 应期：从起卦日往后找符合条件的干支日
     mode: value（值日）| chong（冲日）| he（合日）| sheng（生扶日） */
  function findDay(sz, targetZhi, mode, maxDays) {
    maxDays = maxDays || 90;
    var tz = ZHI.indexOf(targetZhi);
    var jd0 = (sz._jd != null) ? sz._jd : null;
    if (jd0 == null) return null;
    for (var i = 1; i <= maxDays; i++) {
      var jd = jd0 + i;
      var z = ((jd + 49) % 60 + 60) % 12;
      var ok = false;
      if (mode === 'value') ok = (z === tz);
      else if (mode === 'chong') ok = (((z - tz) % 12 + 12) % 12 === 6);
      else if (mode === 'he') ok = ((z + tz) % 12 === 1);
      else if (mode === 'sheng') {
        var zw = ZHI_WX[ZHI[z]], tw = ZHI_WX[ZHI[tz]];
        ok = ((W.indexOf(zw) + 1) % 5 === W.indexOf(tw)) && zw !== tw;
      }
      if (ok) {
        var d = jdnToDate(jd);
        var gi = ((jd + 49) % 60 + 60) % 60;
        var gz = root.GZ.ganzhiName(gi);
        return { days: i, y: d.y, m: d.m, d: d.d,
                 text: d.m + '月' + d.d + '日（' + gz + '日）', ganzhi: gz };
      }
    }
    return null;
  }

  /* 用神多现的取用规则 */
  function chooseYong(list) {
    if (!list || !list.length) return null;
    if (list.length === 1) return list[0];
    var mv = list.filter(function (l) { return l.moving; });
    if (mv.length) return mv[0];
    var se = list.filter(function (l) { return l.isShi || l.isYing; });
    if (se.length) return se[0];
    var clean = list.filter(function (l) { return !l.isKong && !(l.rel && l.rel.monthChong); });
    if (clean.length) return clean[0];
    return list[0];
  }

  function powerWord(sc) {
    if (sc >= 3) return { word: '很有力' };
    if (sc >= 1) return { word: '还算有力' };
    if (sc >= -1) return { word: '力量一般' };
    if (sc >= -3) return { word: '偏弱' };
    return { word: '很弱' };
  }

  /* ===== 主入口 ===== */
  function jie(pan, kindKey, subjectKey) {
    var JG = root.JIEGUA || (typeof JIEGUA !== 'undefined' ? JIEGUA : null);
    var K = pick(kindKey);
    var SUB = SUBJECTS[subjectKey] || SUBJECTS['自己'];
    var isOther = SUB.shiRole !== 'self';
    var yongQin = K.qin || '世爻';
    var lines = pan.ben.lines, sz = pan.sz;
    var reasons = [], learn = [], score = 0;

    var yongLines = yongQin === '世爻' ? [lines[pan.ben.shi - 1]]
      : lines.filter(function (l) { return l.liuqin === yongQin; });
    var fuYong = pan.fuShen.filter(function (f) { return f.liuqin === yongQin; });
    var yongLine = chooseYong(yongLines);
    var yongPos = yongLine ? yongLine.pos : 0;

    if (yongLines.length > 1) {
      learn.push({ k: '用神多现', v: '卦里有 ' + yongLines.length + ' 个「' + yongQin +
        '」，按「动者优先 → 临世应者优先 → 旺相者优先」，取第 ' + yongPos + ' 爻为主。' });
    }

    /* ① 用神在不在卦上 */
    if (!yongLines.length) {
      if (fuYong.length) {
        reasons.push('代表「' + K.obj + '」的那一爻没直接露在卦面上，而是藏在别处（术语叫伏神）—— ' +
          '这件事眼下还没浮出水面，线索是有的，但要等它自己透出来。');
        learn.push({ k: '伏神', v: '用神不上卦，取本宫首卦同位之爻为伏神；飞神被冲开或得日月生扶时才「透出」。' });
        yongLine = lines[fuYong[0].pos - 1];
        score -= 1;
      } else {
        reasons.push('卦里完全看不到代表「' + K.obj + '」的爻 —— 这件事目前几乎没有着落，短期内很难有实质进展。');
        score -= 2.5;
      }
    }

    /* ② 旺衰 */
    var wangScore = 0;
    if (yongLine && yongLines.length) {
      var w = JG.judge(yongLine, sz);
      wangScore = w.score; score += w.score;
      var pw = powerWord(w.score);
      reasons.push('代表「' + K.obj + '」的那一爻，现在' + pw.word + '（' + w.flags.join('、') + '）—— ' +
        (w.score >= 1 ? '底子是够的，事情有基础。' :
         w.score >= -1 ? '不好不坏，成不成主要看后面怎么走。' :
         '眼下比较吃力，硬推效果不好。'));
      learn.push({ k: '旺衰', v: '看用神被月建、日辰生扶还是克制：' + w.flags.join('、') +
        '，综合 ' + w.score.toFixed(1) + ' 分（≥2 旺相，0 左右中和，≤-2 休囚）。' });
    }

    /* ③ 动爻 */
    if (pan.moving.length) {
      var help = 0, harm = 0, helpTxt = [], harmTxt = [];
      pan.moving.forEach(function (p) {
        var l = lines[p - 1], bb = l.bian;
        if (!bb) return;
        var bianSheng = bb.rel && (bb.rel.day === '生我' || bb.rel.month === '生我');
        var bianKe = bb.rel && (bb.rel.day === '克我' || bb.rel.month === '克我');
        if (yongPos && l.pos === yongPos) {
          if (bianSheng) { help += 2; helpTxt.push('事情本身在往好方向转'); }
          else if (bianKe) { harm += 2; harmTxt.push('事情本身上出了岔子'); }
          return;
        }
        if (yongLine) {
          if (wxSheng(l.zhiWx, yongLine.zhiWx)) { help += 1.5; helpTxt.push('有外力在帮'); }
          else if (wxKe(l.zhiWx, yongLine.zhiWx)) { harm += 1.5; harmTxt.push('有股力量压着它'); }
        }
      });
      score += help - harm;
      if (helpTxt.length) reasons.push('卦里有爻在动，方向有利：' + helpTxt.join('；') + '。');
      if (harmTxt.length) reasons.push('卦里有爻在动，方向不利：' + harmTxt.join('；') + '，这一点要留神。');
      if (pan.moving.length >= 3)
        reasons.push('这一卦动了 ' + pan.moving.length + ' 个爻，说明事情正在剧烈变化中，别拿眼前一个结果当定论。');
    } else {
      reasons.push('六个爻都没动，事情暂时是稳的，短期按现在的样子走，不会大起大落。');
    }

    /* ④ 世爻（代占时 = 所问的那个人） */
    var shi = lines[pan.ben.shi - 1];
    var wShi = JG.judge(shi, sz);
    score += wShi.score * 0.4;
    if (isOther) {
      if (wShi.score >= 1) reasons.push('代表「' + SUB.who + '」的那一爻有力 —— 对方状态不错，有能力、有条件，事情在他那边是顺的。');
      else if (wShi.score <= -1) reasons.push('代表「' + SUB.who + '」的那一爻偏弱 —— 对方眼下状态或资源不太够，未必是他不想做，是条件还没到。');
      learn.push({ k: '世爻', v: '代占时世爻代表「' + SUB.who + '」（第 ' + pan.ben.shi + ' 爻），不是问卦人。应爻代表事情本身或问卦人。' });
    } else {
      if (wShi.score >= 1) reasons.push('代表你自己的那一爻有力 —— 主动权在你手上，你有条件推动这件事。');
      else if (wShi.score <= -1) reasons.push('代表你自己的那一爻偏弱 —— 你现在的状态或资源不太够，先把自己的事理顺。');
      learn.push({ k: '世爻', v: '世爻代表你自己（第 ' + pan.ben.shi + ' 爻），得月日生扶则主动，受克则力弱。' });
    }

    /* ⑤ 世应 */
    var ying = lines[pan.ben.ying - 1];
    if (isOther) {
      var shiWx = shi.zhiWx, yingWx = ying.zhiWx;
      if (shiWx === yingWx) reasons.push('「' + SUB.who + '」和这件事（或你）同气相求，谈得拢。');
      else if (wxSheng(yingWx, shiWx)) reasons.push('事情（或你）在往「' + SUB.who + '」那边使劲 —— 对方会顺水推舟，事情好办。');
      else if (wxSheng(shiWx, yingWx)) reasons.push('「' + SUB.who + '」在往事情那边使劲 —— 对方主动、多付出。');
      else reasons.push('「' + SUB.who + '」和这件事之间有点互相牵制，谁也不肯先让步。');
      learn.push({ k: '世应', v: '代占：世 = ' + SUB.who + '（第 ' + pan.ben.shi + ' 爻），应 = 事情本身或问卦人（第 ' +
        pan.ben.ying + ' 爻）。' });
    } else {
      if (shi.zhiWx === ying.zhiWx) reasons.push('你和对方（或这件事本身）同气相求，谈得拢。');
      else if (wxSheng(shi.zhiWx, ying.zhiWx)) reasons.push('你在往对方那边使劲 —— 你更主动、付出更多的一方。');
      else if (wxSheng(ying.zhiWx, shi.zhiWx)) reasons.push('对方（或外部条件）在往你这边使劲 —— 你会得到帮助。');
      else reasons.push('你和对方（或这件事本身）有点互相牵制，需要有人先退一步。');
      learn.push({ k: '世应', v: '世 = 你（第 ' + pan.ben.shi + ' 爻），应 = 对方或事情本身（第 ' +
        pan.ben.ying + ' 爻）；世应相生则顺，相克则拧。' });
    }

    /* ⑥ 卦性 */
    if (pan.isLiuChong) { score -= 1; reasons.push('这是「六冲卦」：容易散、容易变，来得快去得也快，别指望慢慢拖很久。'); learn.push({ k: '六冲', v: '六冲卦上下爻两两相冲，主散、主快、主变动。' }); }
    if (pan.isLiuHe) { score += 1; reasons.push('这是「六合卦」：容易成也容易拖，合在一起难分开，要有耐心。'); learn.push({ k: '六合', v: '六合卦上下爻两两相合，主成、主合、主迟缓。' }); }
    if (pan.fanYin) { score -= 1.5; reasons.push('这卦是「反吟」：本来变去六爻全冲，主反反复复、事与原违，容易推倒重来。'); learn.push({ k: '反吟', v: '变卦地支与本卦一一相冲，主反复折腾。' }); }
    if (pan.fuYin) { score -= 1; reasons.push('这卦是「伏吟」：本来变去地支全同，主原地打转、欲进不能。'); learn.push({ k: '伏吟', v: '变卦地支与本卦一一相同，主呻吟、停滞。' }); }
    if (pan.sanHe && pan.sanHe.length) {
      score += 1;
      reasons.push('动爻还凑成了「' + pan.sanHe.join('、') + '」，几股力量合在一起，事情会被人和事推着走。');
      learn.push({ k: '三合', v: '动爻与其变爻凑成 ' + pan.sanHe.join('、') + '，合力成形。' });
    }

    /* ⑦ 旬空 / 月破 / 神煞 */
    var kongFlg = false, poFlg = false;
    if (yongLine && yongLines.length) {
      if (yongLine.isKong) {
        score -= 0.8; kongFlg = true;
        reasons.push('关键那一爻现在「空着」（旬空）—— 不是没有，是暂时没到位。');
        learn.push({ k: '旬空', v: '日柱定旬，空亡之支暂时无力，出空后才填实。' });
      }
      if (yongLine.rel && yongLine.rel.monthChong) {
        score -= 1; poFlg = true;
        reasons.push('关键那一爻被当月冲了一下（月破），这个月内不顺，过了这月会缓。');
      }
      if (yongLine.rel && yongLine.rel.dayChong && !yongLine.moving)
        reasons.push('日辰冲了关键爻，事情会被「顶」一下，有些反复，但未必是坏事。');
      if (yongLine.shensha && yongLine.shensha.length) {
        var ss = yongLine.shensha;
        reasons.push('关键那一爻还带着「' + ss.join('、') + '」—— ' +
          (ss.indexOf('驿马') >= 0 ? '事情要走动、要跑一趟。' :
           ss.indexOf('桃花') >= 0 ? '和人情、异性、交际有关。' :
           ss.indexOf('贵人') >= 0 ? '会有人搭把手。' :
           ss.indexOf('华盖') >= 0 ? '偏孤独、宜闭门做事。' : '另有一层牵连。'));
      }
    }

    /* ⑦b 三刑 / 进退神 / 长生 */
    if (pan.xing && pan.xing.length) {
      var xs = pan.xing.filter(function (x) { return x.pos === yongPos || x.pos === yongPos - 3 || x.pos === yongPos + 3; });
      if (xs.length) {
        score -= 1;
        reasons.push('卦里带「' + xs[0].x.join('') + '」之刑（' + xs[0].zhi + ' 爻），主刑伤、是非、纠缠，这件事容易卡在人情或规矩上。');
        learn.push({ k: '三刑', v: '寅巳申、丑戌未、子卯为三刑，动爻或用神逢之，主刑伤是非。' });
      }
    }
    if (pan.jinTui && pan.jinTui.length) {
      var jt = pan.jinTui.filter(function (x) { return x.pos === yongPos || x.pos === yongPos - 3 || x.pos === yongPos + 3; });
      if (jt.length) {
        if (jt[0].kind === '进') { score += 1; reasons.push('关键爻「化进神」（' + jt[0].zhi + '→' + jt[0].bian + '），事情在往前走，越来越顺。'); }
        else { score -= 1; reasons.push('关键爻「化退神」（' + jt[0].zhi + '→' + jt[0].bian + '），事情在往后退，本来能成的会缩回去。'); }
        learn.push({ k: '进退神', v: '动爻化进（寅→卯、申→酉）主前进，化退（卯→寅、酉→申）主后退。' });
      }
    }

    /* ⑧ 精确应期 */
    var dates = [];
    if (yongLine && yongLines.length && sz._jd != null) {
      if (kongFlg) { var dk = findDay(sz, yongLine.zhi, 'chong', 45); if (dk) dates.push({ t: '出空填实', date: dk.text, days: dk.days }); }
      if (poFlg) dates.push({ t: '出月转好', date: '本月不利，下个节气之后', days: 999 });
      var dv = findDay(sz, yongLine.zhi, 'value', 70);
      if (dv) dates.push({ t: '用神值日', date: dv.text, days: dv.days });
      var dh = findDay(sz, yongLine.zhi, 'he', 70);
      if (dh) dates.push({ t: '用神合日', date: dh.text, days: dh.days });
      var ds = findDay(sz, yongLine.zhi, 'sheng', 70);
      if (ds) dates.push({ t: '生扶之日', date: ds.text, days: ds.days });
    }

    // 值月 / 冲月：往后数月，地支月建与用神相同为值月，相冲为变动月（远期，单独列出）
    var monthDates = [];
    if (yongLine && yongLines.length) {
      for (var mi = 1; mi <= 8; mi++) {
        var mZhi = ZHI[((mi + 1) % 12 + 12) % 12];
        if (mZhi === yongLine.zhi) { monthDates.push({ t: '用神值月', date: mi + '月（' + mZhi + '月）' }); break; }
        if (((ZHI.indexOf(mZhi) - ZHI.indexOf(yongLine.zhi)) % 12 + 12) % 12 === 6) {
          monthDates.push({ t: '用神冲月（变动月）', date: mi + '月（' + mZhi + '月）' }); break;
        }
      }
    }
    var PRI = { '出空填实': 1, '用神值日': 2, '用神合日': 3, '生扶之日': 4, '出月转好': 5 };
    dates.sort(function (x, y) {
      var px = PRI[x.t] || 9, py = PRI[y.t] || 9;
      if (px !== py) return px - py;
      return x.days - y.days;
    });
    dates = dates.slice(0, 3);
    dates = dates.concat(monthDates);

    /* 结论 */
    if (score > 8) score = 8;
    if (score < -8) score = -8;
    var level, title, color, plain, verdict;
    if (score >= 3) {
      level = 'good'; color = 'good'; title = '能成，而且条件不错'; verdict = '能成';
      plain = '简单说：这事办得成，趁现在动，别自己给自己设坎。';
    } else if (score >= 1) {
      level = 'good'; color = 'good'; title = '能成，但要花点力气'; verdict = '能成';
      plain = '简单说：方向是对的，过程要磨，肯下功夫就有结果。';
    } else if (score >= -1.2) {
      level = 'ok'; color = 'ok'; title = '一半一半，看你怎么做'; verdict = '五五开';
      plain = '简单说：没有定数，接下来这一步怎么走，结果就往哪边偏。';
    } else if (score >= -3.2) {
      level = 'warn'; color = 'warn'; title = '眼下不顺，先缓一缓'; verdict = '暂缓';
      plain = '简单说：现在硬来得吃亏，等条件变好再推，会省很多力。';
    } else {
      level = 'bad'; color = 'bad'; title = '这条路暂时走不通'; verdict = '不成';
      plain = '简单说：短期别硬闯，换个时间或换个法子，比死磕划算。';
    }
    var pc = Math.max(8, Math.min(92, Math.round(50 + score * 5)));

    var timing = [];
    if (pan.isLiuChong) timing.push('快的话几天内就有动静（六冲主快）。');
    if (pan.isLiuHe) timing.push('慢，可能要拖上一两个月（六合主慢）。');
    if (kongFlg) timing.push('关键爻旬空，要等「出空」，大约十来天。');
    if (wangScore >= 2) timing.push('用神有力，这个月内就该有回音。');
    if (wangScore <= -2) timing.push('用神偏弱，一般要等一个到一个半月才见分晓。');
    if (!timing.length) timing.push('时间上没有特别强的信号，大概一个月左右见分晓。');

    var advice = (K.tips || []).slice();
    if (score >= 0.8) advice.unshift('时机是对的，该出手就出手，别犹豫到错过。');
    else if (score <= -0.8) advice.unshift('现在不是硬推的时候，把能准备的准备好，等信号。');
    else advice.unshift('别急也别拖，先把最关键的一步做掉，再看反应。');
    if (pan.moving.length >= 3) advice.push('这卦变化很多，先把最坏情况想清楚，再决定要不要动。');

    return {
      kind: K.name, obj: K.obj, yongQin: yongQin, yongPos: yongPos,
      score: Math.round(score * 10) / 10,
      level: level, title: title, color: color, plain: plain,
      verdict: verdict, percent: pc,
      reasons: reasons, timing: timing, dates: dates, monthDates: monthDates, advice: advice,
      learn: learn, guaYi: GUA_YI[pan.ben.short] || '',
      movingCount: pan.moving.length,
      shiWord: wShi.score >= 1 ? '你状态不错' : wShi.score <= -1 ? '你状态偏弱' : '你状态平常'
    };
  }

  root.BAIHUA = { jie: jie, KINDS: KINDS, GUA_YI: GUA_YI, chooseYong: chooseYong, findDay: findDay };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BAIHUA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 灵棋经 —— 十二棋掷卦，一百二十五卦
 * 上四棋、中四棋、下四棋，各数阳面得 0-4，三数合为一卦。
 * 卦辞典出《灵棋经》原文（象曰 + 诗曰）。
 */
;(function (root) {
  'use strict';

  var DATA = root.LINGQI_DATA || {};
  var POS = ['吉', '利', '亨', '通', '成', '富', '贵', '安', '喜', '泰', '进', '升', '得', '合', '和', '宁', '遂', '荣', '益', '善'];
  var NEG = ['凶', '不利', '灾', '祸', '困', '危', '损', '败', '丧', '破', '病', '讼', '忧', '悔', '吝', '难', '阻', '亡', '孤', '贫'];

  function key(u, m, l) { return u + ',' + m + ',' + l; }

  function look(u, m, l) {
    return DATA[key(u, m, l)] || null;
  }

  /* 掷十二棋：三组各四枚，每枚一面为阳 */
  function cast(rnd) {
    rnd = rnd || Math.random;
    var g = [0, 0, 0];
    for (var grp = 0; grp < 3; grp++) {
      var n = 0;
      for (var i = 0; i < 4; i++) if (rnd() >= 0.5) n++;
      g[grp] = n;
    }
    return g;
  }

  /* 按原文关键词判倾向 */
  function scoreOf(rec) {
    var txt = (rec.g || '') + (rec.s || '') + (rec.t || '');
    var sc = 0, i;
    for (i = 0; i < POS.length; i++) {
      var c = txt.split(POS[i]).length - 1;
      sc += c * 0.6;
    }
    for (i = 0; i < NEG.length; i++) {
      var c2 = txt.split(NEG[i]).length - 1;
      sc -= c2 * 0.9;
    }
    return sc;
  }

  function levelOf(sc) {
    if (sc >= 2.5) return { k: 'good', w: '大吉', t: '上上' };
    if (sc >= 0.8) return { k: 'good', w: '吉', t: '上' };
    if (sc >= -0.6) return { k: 'ok', w: '平', t: '中' };
    if (sc >= -2.2) return { k: 'warn', w: '小凶', t: '下' };
    return { k: 'bad', w: '凶', t: '下下' };
  }

  /* 棋位说明 */
  function posName(u, m, l) {
    var s = [];
    var CN = ['零', '一', '二', '三', '四'];
    s.push('上' + CN[u]); s.push('中' + CN[m]); s.push('下' + CN[l]);
    return s.join(' · ');
  }

  function div(question, kindKey, rnd) {
    var g = cast(rnd);
    var rec = look(g[0], g[1], g[2]) || { n: '无卦', x: '', g: '', s: '', t: '' };
    var sc = scoreOf(rec);
    var lv = levelOf(sc);
    var advice = [];
    // 从原文取行动建议
    var txt = rec.g || '';
    if (/宜出遠行|宜出远行/.test(txt)) advice.push('宜出门、宜走动、宜主动出击');
    if (/不利伏韜|不利伏韬|不利/.test(txt)) advice.push('不宜藏着不动、别拖');
    if (/利|吉/.test(txt)) advice.push('按卦象里说的方向做，是顺的');
    if (/凶|灾|祸/.test(txt)) advice.push('避其锋芒，这段时间别冒进');
    if (!advice.length) advice.push('依卦象所示，稳着走，别急躁');
    return {
      gua: rec,
      pos: posName(g[0], g[1], g[2]),
      numbers: g,
      score: Math.round(sc * 10) / 10,
      level: lv.k, word: lv.w, rank: lv.t,
      percent: Math.max(8, Math.min(92, Math.round(50 + sc * 6))),
      advice: advice,
      question: question || ''
    };
  }

  root.LINGQI = { cast: cast, div: div, look: look, posName: posName };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.LINGQI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 四柱八字 —— 排盘、十神、五行、旺衰、大运、白话
 * 干支历由 ganzhi.js 提供（含立春换年、节气换月、晚子时）
 */
;(function (root) {
  'use strict';

  var GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var WX = ['木', '火', '土', '金', '水'];
  var GAN_WX = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  var GAN_YANG = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0];
  var ZHI_WX = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];

  var HIDDEN = {
    '子': ['癸'], '丑': ['己', '癸', '辛'], '寅': ['甲', '丙', '戊'], '卯': ['乙'],
    '辰': ['戊', '乙', '癸'], '巳': ['丙', '庚', '戊'], '午': ['丁', '己'],
    '未': ['己', '丁', '乙'], '申': ['庚', '壬', '戊'], '酉': ['辛'],
    '戌': ['戊', '辛', '丁'], '亥': ['壬', '甲']
  };

  var NAYIN = ['海中金','炉中火','大林木','路旁土','剑锋金','山头火','涧下水','城头土','白蜡金','杨柳木',
    '泉中水','屋上土','霹雳火','松柏木','长流水','砂中金','山下火','平地木','壁上土','金箔金',
    '覆灯火','天河水','大驿土','钗钏金','桑柘木','大溪水','沙中土','天上火','石榴木','大海水'];
  function naYin(pillar) {
    var gi = GAN.indexOf(pillar[0]), zi = ZHI.indexOf(pillar[1]);
    var idx = ((6 * gi - 5 * zi) % 60 + 60) % 60;
    return NAYIN[Math.floor(idx / 2)];
  }

  var SHISHEN = {
    '比肩': '同类帮扶，主兄弟朋友、竞争、自立',
    '劫财': '同类争夺，主破财、合伙生变、冲动',
    '食神': '我生之同，主福气、才艺、饮食、子女（女命）',
    '伤官': '我生之异，主才华外露、不服管、口舌',
    '偏财': '我克之同，主横财、投机、父亲、男命情人',
    '正财': '我克之异，主正当收入、妻子（男命）、务实',
    '七杀': '克我之同，主压力、竞争、魄力、小人',
    '正官': '克我之异，主名誉、职位、约束、丈夫（女命）',
    '偏印': '生我之同，主偏门学问、宗教、孤独、继母',
    '正印': '生我之异，主学业、文书、母亲、庇荫'
  };

  function ganWx(g) { return GAN_WX[GAN.indexOf(g)]; }
  function zhiWx(z) { return ZHI_WX[ZHI.indexOf(z)]; }
  function isYang(g) { return GAN_YANG[GAN.indexOf(g)] === 1; }

  /* 十神：以日干为我 */
  function shiShen(dayGan, targetGan) {
    var a = ganWx(dayGan), b = ganWx(targetGan);
    var same = isYang(dayGan) === isYang(targetGan);
    var d = ((b - a) % 5 + 5) % 5;
    if (d === 0) return same ? '比肩' : '劫财';
    if (d === 1) return same ? '食神' : '伤官';
    if (d === 2) return same ? '偏财' : '正财';
    if (d === 3) return same ? '七杀' : '正官';
    if (d === 4) return same ? '偏印' : '正印';
    return '';
  }

  /* 地支藏干十神 */
  function zhiShiShen(dayGan, zhi) {
    return (HIDDEN[zhi] || []).map(function (g) {
      return { gan: g, ss: shiShen(dayGan, g) };
    });
  }

  /* 月令旺衰：日主在月支的状态 */
  var WANG = { 0: ['旺', '相', '休', '囚', '死'], 1: ['相', '旺', '死', '休', '囚'],
               2: ['死', '相', '旺', '囚', '休'], 3: ['囚', '死', '相', '旺', '休'],
               4: ['休', '囚', '死', '相', '旺'] };
  function yueLingState(dayWx, monthZhiWx) {
    // 月支当令五行为旺，我生者相，生我者休，克我者囚，我克者死
    var d = ((monthZhiWx - dayWx) % 5 + 5) % 5;
    // d=0 同我→旺；d=1 我生→相；d=4 生我→休；d=3 克我→囚；d=2 我克→死
    if (d === 0) return '旺';
    if (d === 1) return '相';
    if (d === 4) return '休';
    if (d === 3) return '囚';
    return '死';
  }

  /* 五行统计（含藏干，本气权重高） */
  function wxCount(pillars) {
    var c = [0, 0, 0, 0, 0];
    pillars.forEach(function (p) {
      c[ganWx(p[0])] += 1;
      var h = HIDDEN[p[1]] || [];
      h.forEach(function (g, i) { c[ganWx(g)] += i === 0 ? 1 : 0.4; });
    });
    return c.map(function (x) { return Math.round(x * 10) / 10; });
  }

  /* 日主强弱 */
  function strength(dayGan, pillars, monthZhi) {
    var dw = ganWx(dayGan);
    var score = 0, why = [];
    var st = yueLingState(dw, zhiWx(monthZhi));
    var stScore = { '旺': 3, '相': 2, '休': -1, '囚': -2, '死': -2.5 }[st];
    score += stScore;
    why.push('生于' + monthZhi + '月，日主处「' + st + '」地');

    // 通根：地支藏干或本气同我
    var roots = 0;
    pillars.forEach(function (p) {
      if (zhiWx(p[1]) === dw) { roots++; }
      else if ((HIDDEN[p[1]] || []).some(function (g) { return ganWx(g) === dw; })) roots += 0.5;
    });
    score += roots * 0.8;
    if (roots > 0) why.push('地支有 ' + roots + ' 处通根');

    // 比劫印星帮扶
    var help = 0, drain = 0;
    pillars.forEach(function (p, i) {
      if (i === 2) return; // 跳日干自身
      var gw = ganWx(p[0]);
      if (gw === dw) help += 1;
      else if (((dw - gw) % 5 + 5) % 5 === 1) help += 1;   // 生我
      else drain += 0.8;
    });
    score += help * 0.7 - drain * 0.2;
    why.push('天干中帮扶 ' + help + ' 个、耗泄 ' + drain.toFixed(1) + ' 分力');

    var level = score >= 3 ? '偏强' : score >= 1 ? '中和偏强' : score >= -1 ? '中和' : score >= -3 ? '中和偏弱' : '偏弱';
    return { score: Math.round(score * 10) / 10, level: level, why: why, state: st };
  }

  /* 大运 */
  function daYun(sz, gender, years) {
    var yGan = sz.year[0], yZhi = sz.year[1];
    var yangYear = isYang(yGan);
    var forward = (yangYear && gender === '男') || (!yangYear && gender === '女');
    var mGan = GAN.indexOf(sz.month[0]), mZhi = ZHI.indexOf(sz.month[1]);
    var out = [];
    for (var i = 1; i <= (years || 8); i++) {
      var gi = forward ? (mGan + i) % 10 : ((mGan - i) % 10 + 10) % 10;
      var zi = forward ? (mZhi + i) % 12 : ((mZhi - i) % 12 + 12) % 12;
      out.push({ idx: i, gan: GAN[gi], zhi: ZHI[zi], age: i * 10 - 10 + (i === 1 ? 0 : 0) });
    }
    return { forward: forward, list: out };
  }

  /* 起运岁数（简化：按出生到相邻节气天数 / 3） */
  function qiYun(sz, forward) {
    try {
      var GZ = root.GZ;
      var cur = sz.jieqi, nxt = sz.nextJieqi;
      if (!cur || !nxt) return null;
      var jdNow = sz._jd;
      var jdCur = GZ.jdn(cur.y, cur.m, cur.d);
      var jdNxt = GZ.jdn(nxt.y, nxt.m, nxt.d);
      var days = forward ? (jdNxt - jdNow) : (jdNow - jdCur);
      if (days <= 0) days = 1;
      var ageF = days / 3;
      var age = Math.floor(ageF);
      var mon = Math.round((ageF - age) * 12);
      if (mon === 12) { age++; mon = 0; }
      return { age: age, month: mon, days: days,
               term: forward ? nxt.name : cur.name };
    } catch (e) { return null; }
  }

  /* 主入口 */
  function paipan(opts) {
    var sz = root.GZ.siZhu(opts);
    var pillars = [sz.year, sz.month, sz.day, sz.hour];
    var dayGan = sz.day[0];
    var names = ['年', '月', '日', '时'];

    var tenGod = pillars.map(function (p, i) {
      return i === 2 ? '日主' : shiShen(dayGan, p[0]);
    });
    var hiddenGod = pillars.map(function (p) {
      return zhiShiShen(dayGan, p[1]);
    });
    var wx = wxCount(pillars);
    var str = strength(dayGan, pillars, sz.month[1]);
    var dy = daYun(sz, opts.gender || '男', 8);
    var qy = qiYun(sz, dy.forward);

    // 喜用（简化：身强喜克泄耗，身弱喜生扶）
    var dw = ganWx(dayGan);
    var xi;
    if (str.score >= 1) {
      xi = [WX[(dw + 2) % 5], WX[(dw + 1) % 5], WX[(dw + 3) % 5]];
    } else {
      xi = [WX[(dw + 4) % 5], WX[dw]];
    }

    return {
      sz: sz, pillars: pillars, names: names, dayGan: dayGan,
      tenGod: tenGod, hiddenGod: hiddenGod, wx: wx,
      strength: str, dayun: dy, qiyun: qy,
      xiYong: xi, gender: opts.gender || '男',
      lunar: opts.lunarText || '',
      naYin: pillars.map(function (p) { return naYin(p); })
    };
  }

  /* 白话 */
  function jie(pan, kindKey) {
    var st = pan.strength;
    var dw = WX[ganWx(pan.dayGan)];
    var reasons = [];
    reasons.push('你的日主是「' + pan.dayGan + '」（' + dw + '），' +
      (st.score >= 1 ? '整体偏强，属于能扛事、主意正的命。'
       : st.score >= -1 ? '整体中和，属于可塑性比较强的命。'
       : '整体偏弱，属于要靠外援、靠贵人的命。'));
    reasons.push(st.why.join('；') + '。');
    var maxWx = 0, maxI = 0;
    pan.wx.forEach(function (v, i) { if (v > maxWx) { maxWx = v; maxI = i; } });
    reasons.push('五行里「' + WX[maxI] + '」最旺（' + maxWx + ' 分），' +
      '「' + WX[(maxI + 2) % 5] + '」相对不足，这是你要留意的地方。');

    var advice = [];
    if (st.score >= 1) {
      advice.push('身强宜泄宜克：多做输出型的事（表达、创作、带团队），别一味往里囤。');
      advice.push('喜用五行是「' + pan.xiYong.slice(0, 2).join('、') + '」，往这两个方向走会顺。');
    } else {
      advice.push('身弱宜生宜扶：多借助团队、长辈、平台的力量，别硬扛。');
      advice.push('喜用五行是「' + pan.xiYong.join('、') + '」，多接触这些属性的人和环境。');
    }

    var timing = [];
    if (pan.qiyun) timing.push('约 ' + pan.qiyun.age + ' 岁 ' + pan.qiyun.month + ' 个月起运，' +
      '起运节气为「' + pan.qiyun.term + '」。');
    timing.push('大运' + (pan.dayun.forward ? '顺' : '逆') + '排，每十年一换。');

    return {
      kind: '四柱八字', dayGan: pan.dayGan,
      title: pan.dayGan + '日主 · ' + st.level,
      plain: '简单说：你的命局是「' + st.level + '」的格局，喜用「' + pan.xiYong.slice(0, 2).join('、') + '」。',
      level: st.score >= 3 ? 'good' : st.score >= -3 ? 'ok' : 'warn',
      percent: Math.max(20, Math.min(88, Math.round(50 + st.score * 7))),
      reasons: reasons, advice: advice, timing: timing,
      learn: [
        { k: '日主', v: '日柱天干代表你自己，其余七字都拿它当参照来定十神。' },
        { k: '旺衰', v: '看日主在月令的状态（旺相休囚死）、地支通根、天干帮扶，综合打分。' },
        { k: '喜用', v: '身强喜克泄耗，身弱喜生扶；喜用五行就是对你有利的方向。' }
      ]
    };
  }

  root.BAZI = { paipan: paipan, naYin: naYin, jie: jie, shiShen: shiShen, HIDDEN: HIDDEN, SHISHEN: SHISHEN, GAN: GAN, ZHI: ZHI, WX: WX };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BAZI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 时家奇门遁甲 —— 定局、地盘三奇六仪、天盘九星、八门、八神
 * 定局用拆补法（以日柱符头定上中下元），排盘用转盘（阳顺阴逆）
 */
;(function (root) {
  'use strict';

  var GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

  /* 九宫：洛书数 -> 方位名 */
  var GONG_NAME = { 1: '坎', 2: '坤', 3: '震', 4: '巽', 5: '中', 6: '乾', 7: '兑', 8: '艮', 9: '离' };
  /* 显示布局：4 9 2 / 3 5 7 / 8 1 6 */
  var LAYOUT = [4, 9, 2, 3, 5, 7, 8, 1, 6];

  /* 九星（按宫位固定序） */
  var STAR_OF_GONG = { 1: '天蓬', 2: '天芮', 3: '天冲', 4: '天辅', 5: '天禽', 6: '天心', 7: '天柱', 8: '天任', 9: '天英' };
  var STAR_ORDER = ['天蓬', '天芮', '天冲', '天辅', '天禽', '天心', '天柱', '天任', '天英'];

  /* 八门（按宫位固定序，中宫无门） */
  var DOOR_OF_GONG = { 1: '休门', 2: '死门', 3: '伤门', 4: '杜门', 6: '开门', 7: '惊门', 8: '生门', 9: '景门' };
  var DOOR_ORDER = ['休门', '死门', '伤门', '杜门', '开门', '惊门', '生门', '景门'];

  var GOD_ORDER = ['值符', '腾蛇', '太阴', '六合', '白虎', '玄武', '九地', '九天'];

  /* 六仪三奇 */
  var QIYI = ['戊', '己', '庚', '辛', '壬', '癸', '丁', '丙', '乙'];
  /* 旬首 -> 六仪 */
  var XUN_YI = { '甲子': '戊', '甲戌': '己', '甲申': '庚', '甲午': '辛', '甲辰': '壬', '甲寅': '癸' };
  var YUNS = ['甲子', '甲戌', '甲申', '甲午', '甲辰', '甲寅'];

  /* 二十四节气 -> 阳/阴遁 + 三元局数 [上,中,下] */
  var JU = {
    '冬至': ['阳', 1, 7, 4], '惊蛰': ['阳', 1, 7, 4],
    '小寒': ['阳', 2, 8, 5],
    '大寒': ['阳', 3, 9, 6], '春分': ['阳', 3, 9, 6],
    '雨水': ['阳', 9, 6, 1],
    '清明': ['阳', 4, 1, 7], '立夏': ['阳', 4, 1, 7],
    '立春': ['阳', 8, 5, 2],
    '谷雨': ['阳', 5, 2, 8], '小满': ['阳', 5, 2, 8],
    '芒种': ['阳', 6, 3, 9],
    '夏至': ['阴', 9, 3, 6], '白露': ['阴', 9, 3, 6],
    '小暑': ['阴', 8, 2, 5],
    '大暑': ['阴', 7, 1, 4], '秋分': ['阴', 7, 1, 4],
    '立秋': ['阴', 2, 5, 8],
    '寒露': ['阴', 6, 9, 3], '霜降': ['阴', 6, 9, 3],
    '处暑': ['阴', 1, 4, 7],
    '小雪': ['阴', 5, 8, 2], '立冬': ['阴', 5, 8, 2],
    '大雪': ['阴', 4, 7, 1]
  };

  function ganIdx(g) { return GAN.indexOf(g); }

  /* 日柱 -> 符头与三元 */
  function sanYuan(dayGan, dayZhi) {
    var gi = ganIdx(dayGan), zi = ZHI.indexOf(dayZhi);
    // 往前推直到天干为甲或己
    var back = gi % 5;   // 甲=0,己=5 -> back 0；乙丙丁戊 -> 1..4
    var headGi = (gi - back + 10) % 10;
    var headZi = ((zi - back) % 12 + 12) % 12;
    var headZhi = ZHI[headZi];
    var yuan;
    if ('子午卯酉'.indexOf(headZhi) >= 0) yuan = 0;      // 上元
    else if ('寅申巳亥'.indexOf(headZhi) >= 0) yuan = 1; // 中元
    else yuan = 2;                                       // 下元
    return { head: GAN[headGi] + headZhi, yuan: yuan, yuanName: ['上元', '中元', '下元'][yuan] };
  }

  /* 宫序：阳遁 1->9 顺，阴遁 9->1 逆 */
  function gongSeq(yin, start) {
    var out = [];
    for (var i = 0; i < 9; i++) {
      out.push(yin ? ((start - i - 1 + 9) % 9) + 1 : ((start - 1 + i) % 9) + 1);
    }
    return out;
  }

  function paipan(opts, sz) {
    var GZ = root.GZ;
    if (!sz) sz = GZ.siZhu(opts);
    var hourGz = sz.hour;
    var dayGz = sz.day;

    // ① 定局：按节气与三元
    var termName = (sz.jieqi && sz.jieqi.name) || sz.monthTerm || '冬至';
    // 只取「节」（不用中气），中气归入上一个节
    var JIE_ONLY = ['立春','惊蛰','清明','立夏','芒种','小暑','立秋','白露','寒露','立冬','大雪','小寒'];
    if (JIE_ONLY.indexOf(termName) < 0) {
      var ZHONG2JIE = { '雨水':'立春','春分':'惊蛰','谷雨':'清明','小满':'立夏','夏至':'芒种',
                        '大暑':'小暑','处暑':'立秋','秋分':'白露','霜降':'寒露','小雪':'立冬',
                        '冬至':'大雪','大寒':'小寒' };
      termName = ZHONG2JIE[termName] || '冬至';
    }
    var ju = JU[termName] || ['阳', 1, 7, 4];
    var sy = sanYuan(dayGz[0], dayGz[1]);
    var yin = ju[0] === '阴';
    var juNum = ju[1 + sy.yuan];

    // ② 地盘：六仪三奇入九宫
    var seq = gongSeq(yin, juNum);
    var diPan = {};   // gong -> 干
    QIYI.forEach(function (g, i) { diPan[seq[i]] = g; });

    // ③ 旬首、值符、值使
    var hourGan = hourGz[0], hourZhi = hourGz[1];
    var hgi = ganIdx(hourGan), hzi = ZHI.indexOf(hourZhi);
    var xunBack = hgi % 5;
    var xunHead = YUNS[Math.floor((((hgi - xunBack) % 60 + 60) % 60) / 10) % 6] ||
                  YUNS[((hgi - xunBack) % 12 + 12) % 12];
    // 直接按时干支距甲子的差算旬
    var hourIndex = GZ.gzIndex(ganIdx(hourGan), hzi);
    var xunStart = hourIndex - (hourIndex % 10);
    var xunHeadGz = GZ.ganzhiName(xunStart);
    var zhiFuYi = XUN_YI[xunHeadGz] || '戊';

    var zhiFuGong = 0, zhiShiGong = 0;
    for (var g = 1; g <= 9; g++) if (diPan[g] === zhiFuYi) zhiFuGong = g;
    zhiShiGong = zhiFuGong;

    var zhiFuStar = STAR_OF_GONG[zhiFuGong] || '天禽';
    var zhiShiDoor = DOOR_OF_GONG[zhiShiGong] || null;

    // ④ 天盘九星：值符随时干
    var hourGong = 0;
    for (var g2 = 1; g2 <= 9; g2++) if (diPan[g2] === hourGan) hourGong = g2;
    if (!hourGong) { // 时干为甲，用旬首仪
      for (var g3 = 1; g3 <= 9; g3++) if (diPan[g3] === zhiFuYi) hourGong = g3;
    }

    var tianPan = {};   // gong -> {star, gan}
    // 九星：值符星落 hourGong，其余沿宫序 1..9 顺（阳）逆（阴）排列
    var origStarGong = STAR_ORDER.indexOf(zhiFuStar) + 1;
    for (var gs1 = 1; gs1 <= 9; gs1++) {
      var off = gs1 - hourGong;
      var idxS = yin ? ((origStarGong - 1) - off) : ((origStarGong - 1) + off);
      idxS = ((idxS % 9) + 9) % 9;
      tianPan[gs1] = { star: STAR_ORDER[idxS], gan: diPan[gs1] };
    }

    // 八门：值使门落时支宫，其余按宫序平移（跳过中宫）
    var G8 = [1, 2, 3, 4, 6, 7, 8, 9];
    var hourZhiGong = { '子': 1, '丑': 8, '寅': 8, '卯': 3, '辰': 4, '巳': 4, '午': 9, '未': 2, '申': 2, '酉': 7, '戌': 6, '亥': 6 };
    var menGong = hourZhiGong[hourZhi] || 1;
    if (menGong === 5) menGong = 2;
    var origDoorPos = DOOR_ORDER.indexOf(zhiShiDoor);
    if (origDoorPos < 0) origDoorPos = 0;
    var curPos = G8.indexOf(menGong); if (curPos < 0) curPos = 0;
    var shift = curPos - origDoorPos;
    var doors = {};
    for (var gd = 0; gd < 8; gd++) {
      var idxD = yin ? (origDoorPos - (gd - origDoorPos)) : gd;
      idxD = yin ? (origDoorPos - (gd - curPos)) : (gd - shift);
      idxD = ((idxD % 8) + 8) % 8;
      doors[G8[gd]] = DOOR_ORDER[idxD];
    }

    // 八神：值符神起于值符星宫，沿宫序排（阳顺阴逆）
    var gods = {};
    var startG = hourGong === 5 ? 2 : hourGong;
    var startPos = G8.indexOf(startG); if (startPos < 0) startPos = 0;
    for (var ge = 0; ge < 8; ge++) {
      var posA = G8.indexOf(G8[ge]);
      var idxG2 = yin ? ((posA - startPos) % 8 + 8) % 8 : ((posA - startPos) % 8 + 8) % 8;
      gods[G8[ge]] = GOD_ORDER[yin ? ((startPos - posA) % 8 + 8) % 8 : idxG2];
    }

    /* 组装九宫 */
    var cells = {};
    for (var g4 = 1; g4 <= 9; g4++) {
      cells[g4] = {
        gong: g4, name: GONG_NAME[g4],
        di: diPan[g4] || '',
        tian: tianPan[g4] ? tianPan[g4].star : '',
        door: doors[g4] || (g4 === 5 ? '中宫' : ''),
        god: gods[g4] || '',
        isZhiFu: g4 === hourGong,
        isZhiShi: g4 === menGong
      };
    }

    return {
      sz: sz, ju: (yin ? '阴遁' : '阳遁') + juNum + '局',
      yin: yin, juNum: juNum, term: termName,
      yuan: sy.yuanName, head: sy.head,
      zhiFuStar: zhiFuStar, zhiFuGong: zhiFuGong,
      zhiShiDoor: zhiShiDoor, zhiShiGong: menGong,
      xunHead: xunHeadGz,
      cells: cells, layout: LAYOUT,
      hourGz: hourGz, dayGz: dayGz
    };
  }

  /* 门吉凶 */
  var DOOR_LUCK = {
    '休门': { k: 'good', t: '吉', d: '休养生息、求人办事、和合' },
    '生门': { k: 'good', t: '吉', d: '生财、置业、谋事有成' },
    '开门': { k: 'good', t: '吉', d: '开业、求职、公开办事' },
    '景门': { k: 'ok', t: '平', d: '文书、考试、宣传，虚多实少' },
    '杜门': { k: 'ok', t: '平', d: '闭塞、躲藏、技术性事务' },
    '伤门': { k: 'warn', t: '凶', d: '争斗、伤损、讨债可，求财难' },
    '惊门': { k: 'warn', t: '凶', d: '口舌、官非、惊恐' },
    '死门': { k: 'bad', t: '大凶', d: '死丧、破败，诸事不宜' }
  };
  var STAR_LUCK = {
    '天蓬': { k: 'warn', d: '主盗贼、水险，宜暗中行事' },
    '天任': { k: 'good', d: '主稳重、田土，宜守成' },
    '天冲': { k: 'ok', d: '主行动、冲撞，宜快不宜慢' },
    '天辅': { k: 'good', d: '主文书、教化，宜学习考试' },
    '天英': { k: 'ok', d: '主光明、虚华，宜宣传不宜实' },
    '天芮': { k: 'bad', d: '主疾病、损耗，宜求医不宜谋事' },
    '天柱': { k: 'warn', d: '主口舌、破坏，宜守不宜攻' },
    '天心': { k: 'good', d: '主医药、谋略，宜策划' },
    '天禽': { k: 'good', d: '主中正、贵人，百事皆宜' }
  };

  /* 白话解读 */
  function jie(pan, kindKey) {
    var reasons = [], advice = [], timing = [];
    reasons.push('此局为「' + pan.ju + '」，' + pan.term + ' ' + pan.yuan +
      '，值符「' + pan.zhiFuStar + '」落' + GONG_NAME[pan.zhiFuGong] + '宫，值使「' +
      pan.zhiShiDoor + '」落' + GONG_NAME[pan.zhiShiGong] + '宫。');

    // 找吉门所在宫
    var goodDoors = [], badDoors = [];
    for (var g = 1; g <= 9; g++) {
      var c = pan.cells[g];
      if (c.door && DOOR_LUCK[c.door]) {
        if (DOOR_LUCK[c.door].k === 'good') goodDoors.push(GONG_NAME[g] + '宫' + c.door);
        if (DOOR_LUCK[c.door].k === 'bad' || DOOR_LUCK[c.door].k === 'warn') badDoors.push(GONG_NAME[g] + '宫' + c.door);
      }
    }
    if (goodDoors.length) reasons.push('吉门在：' + goodDoors.join('、') + '—— 这几方宜办事、宜求人。');
    if (badDoors.length) reasons.push('凶门在：' + badDoors.join('、') + '—— 这几个方向要避开，尤其不宜签约、谈判。');

    var zf = pan.cells[pan.zhiFuGong];
    if (zf) {
      var dl = DOOR_LUCK[zf.door];
      if (dl) reasons.push('值符所临为「' + zf.door + '」（' + dl.t + '），' + dl.d + '，' +
        '这是本局最要紧的一个落点。');
    }
    advice.push('选吉门所在的方位去办事，避开凶门方位。');
    advice.push('奇门重「时空合一」：同一件事，换个时辰、换个方向，结果会不一样。');
    timing.push('奇门局只对「当下这个时辰」有效，过了这个时辰要重新起局。');

    var sc = 0;
    goodDoors.forEach(function () { sc += 1.2; });
    badDoors.forEach(function () { sc -= 0.8; });
    var lv = sc >= 2 ? 'good' : sc >= 0 ? 'ok' : 'warn';

    return {
      kind: '奇门遁甲',
      title: pan.ju + ' · ' + pan.zhiFuStar + '值符',
      plain: '简单说：这一局吉门在' + (goodDoors[0] || '不明显') +
        '，办事往那个方向、那个时辰去，事半功倍。',
      level: lv, percent: Math.max(20, Math.min(88, Math.round(50 + sc * 8))),
      reasons: reasons, advice: advice, timing: timing,
      learn: [
        { k: '定局', v: '按节气和日柱符头定阴阳遁与局数（拆补法）。' },
        { k: '值符', v: '时辰所在旬的旬首六仪所落之宫，即值符星与值使门。' },
        { k: '八门', v: '开休生为三吉门，死惊伤为凶门，杜景为平。' }
      ]
    };
  }

  root.QIMEN = { paipan: paipan, jie: jie, DOOR_LUCK: DOOR_LUCK, STAR_LUCK: STAR_LUCK, GONG_NAME: GONG_NAME };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.QIMEN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 黄历 —— 建除十二神、冲煞、吉神宜忌、白话
 * 建除以月建为纲：月支当日为「建」，依次除、满、平、定、执、破、危、成、收、开、闭。
 */
;(function (root) {
  'use strict';

  var ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var SHEN = ['建', '除', '满', '平', '定', '执', '破', '危', '成', '收', '开', '闭'];

  var YI_JI = {
    '建': { yi: ['出行', '上任', '会友', '上书'], ji: ['动土', '开仓', '掘井'] },
    '除': { yi: ['扫舍', '求医', '祛病', '解除'], ji: ['嫁娶', '开市', '远行'] },
    '满': { yi: ['祭祀', '祈福', '开市', '交易'], ji: ['服药', '栽种', '诉讼'] },
    '平': { yi: ['修路', '平治', '涂泥'], ji: ['开渠', '栽种', '嫁娶'] },
    '定': { yi: ['嫁娶', '订盟', '宴会', '安床'], ji: ['诉讼', '出行', '搬迁'] },
    '执': { yi: ['捕捉', '狩猎', '修造', '立约'], ji: ['开市', '搬家', '远行'] },
    '破': { yi: ['破屋', '坏垣', '求医'], ji: ['诸事不宜', '嫁娶', '开市', '签约'] },
    '危': { yi: ['祈福', '安神', '静养'], ji: ['登高', '行船', '冒险'] },
    '成': { yi: ['开市', '嫁娶', '入学', '签约', '出行'], ji: ['诉讼', '破土'] },
    '收': { yi: ['纳财', '收账', '入仓', '买物'], ji: ['开市', '出行', '嫁娶'] },
    '开': { yi: ['开市', '开业', '出行', '求医', '上任'], ji: ['安葬', '破土'] },
    '闭': { yi: ['安葬', '筑堤', '埋藏', '静养'], ji: ['开市', '出行', '求医'] }
  };

  /* 建除十二神 */
  function jianChu(dayZhi, monthZhi) {
    var dz = ZHI.indexOf(dayZhi), mz = ZHI.indexOf(monthZhi);
    var idx = ((dz - mz) % 12 + 12) % 12;
    return { idx: idx, name: SHEN[idx], full: SHEN[idx] + '日' };
  }

  /* 日冲：日支冲的对宫生肖 */
  var SHENGXIAO = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
  function chong(dayZhi) {
    var i = ZHI.indexOf(dayZhi);
    var t = (i + 6) % 12;
    return { zhi: ZHI[t], shengxiao: SHENGXIAO[t], text: '冲' + SHENGXIAO[t] + '（' + ZHI[t] + '）' };
  }

  /* 当日吉凶等级 */
  function luckOf(shen) {
    if (shen === '成' || shen === '开' || shen === '定' || shen === '除') return { k: 'good', w: '吉' };
    if (shen === '破' || shen === '闭' || shen === '危') return { k: 'bad', w: '凶' };
    return { k: 'ok', w: '平' };
  }

  function dayInfo(sz) {
    var dayZhi = sz.day[1], monthZhi = sz.month[1];
    var jc = jianChu(dayZhi, monthZhi);
    var yj = YI_JI[jc.name];
    var lk = luckOf(jc.name);
    return {
      date: sz._ymd, ganzhi: sz.day, zhi: dayZhi,
      jianchu: jc.name, jianchuIdx: jc.idx,
      yi: yj.yi, ji: yj.ji,
      chong: chong(dayZhi),
      luck: lk,
      shengxiao: sz.shengxiao
    };
  }

  function jie(info) {
    var reasons = [], advice = [];
    reasons.push('今天是' + info.ganzhi + '日，值「' + info.jianchu + '」日。');
    reasons.push('「' + info.jianchu + '」日宜：' + info.yi.join('、') + '；忌：' + info.ji.join('、') + '。');
    reasons.push(info.chong.text + '，属' + info.chong.shengxiao + '的人今天要多留意。');
    advice.push('要办大事，挑「成」「开」「定」日；要收账、入库，挑「收」日；');
    advice.push('「破」「闭」日别签合同、别开张，容易反复。');
    if (info.jianchu === '破') advice.push('今天诸事宜静不宜动，能把事往后挪就往后挪。');
    return {
      kind: '黄历', title: info.ganzhi + '日 · ' + info.jianchu + '日',
      plain: '简单说：今天' + info.luck.w + '，宜' + info.yi[0] + '，忌' + info.ji[0] + '。',
      level: info.luck.k, percent: info.luck.k === 'good' ? 72 : info.luck.k === 'bad' ? 32 : 52,
      reasons: reasons, advice: advice,
      timing: ['黄历以日为最小单位，跨过子时（23:00）就换一天。'],
      learn: [
        { k: '建除十二神', v: '以月建为纲，月支当日为「建」，顺排十二神，各有所宜所忌。' },
        { k: '日冲', v: '日支与对宫相冲，被冲的生肖当日宜静。' }
      ]
    };
  }

  root.HUANGLI = { dayInfo: dayInfo, jie: jie, jianChu: jianChu, YI_JI: YI_JI, SHEN: SHEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HUANGLI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* 周易卦签 —— 六十四签，摇签得卦，以卦辞为主断
 * 数据源：data.js 的 GUA_DATA.gua（通行本卦爻辞）
 */
;(function (root) {
  'use strict';

  function data() {
    var D = root.GUA_DATA || (typeof GUA_DATA !== 'undefined' ? GUA_DATA : null);
    return D && D.gua ? D.gua : null;
  }

  var YAO_NAME = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];

  function draw(rnd) {
    var g = data();
    if (!g) return null;
    rnd = rnd || Math.random;
    var n = Math.floor(rnd() * 64);
    var rec = g[n];
    var yi = Math.floor(rnd() * rec.yao.length);
    var guaYi = (root.BAIHUA && root.BAIHUA.GUA_YI && root.BAIHUA.GUA_YI[rec.name]) || '';
    return {
      no: rec.no, name: rec.name, glyph: rec.glyph,
      guaci: rec.guaci, tuan: rec.tuan || '', xiang: rec.xiang || '',
      yao: rec.yao[yi], yaoName: YAO_NAME[yi] || '', yaoIdx: yi,
      guaYi: guaYi
    };
  }

  function jie(r) {
    var reasons = [], advice = [];
    var txt = r.guaci + (r.yao || '');
    var pos = ['元亨', '利', '吉', '无咎', '亨', '贞吉'];
    var neg = ['凶', '厉', '吝', '悔', '不利'];
    var sc = 0;
    pos.forEach(function (w) { sc += (txt.split(w).length - 1) * 0.7; });
    neg.forEach(function (w) { sc -= (txt.split(w).length - 1) * 1.0; });
    if (sc > 3) sc = 3; if (sc < -3) sc = -3;

    reasons.push('你抽到的是第 ' + r.no + ' 签「' + r.name + '」' + r.glyph + '。');
    reasons.push('卦辞：' + r.guaci);
    reasons.push('签中爻（' + r.yaoName + '）：' + r.yao);
    if (r.guaYi) reasons.push('卦意：' + r.guaYi);

    advice.push('这一签重在「卦辞」本身，看清楚它说的是什么情境，对照自己的事。');
    advice.push('抽到签里的那一爻，往往是事情的关键点，重点想那一句。');

    var lv = sc >= 1.5 ? 'good' : sc >= -0.8 ? 'ok' : 'warn';
    return {
      kind: '周易卦签', title: '第' + r.no + '签 · ' + r.name,
      plain: '简单说：' + (r.guaYi || '看卦辞所言，对号入座。'),
      level: lv, percent: Math.max(18, Math.min(90, Math.round(50 + sc * 9))),
      reasons: reasons, advice: advice,
      timing: ['签以所问之事为准，一般三个月内见分晓；急事则看当下的爻辞。'],
      learn: [
        { k: '卦辞', v: '六十四卦每卦的总断语，是这一签的主旨。' },
        { k: '爻辞', v: '六爻各有其辞，签中抽到的那一爻常是事情的关键。' }
      ]
    };
  }

  root.QIAN = { draw: draw, jie: jie };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.QIAN;
})(typeof globalThis !== 'undefined' ? globalThis : this);
