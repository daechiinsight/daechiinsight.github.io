/* 5대 고전 사주 명리관 — 순수 JavaScript 만세력·해설 엔진 (공개 사이트·오프라인 공용)
   Python 엔진(saju_engine.py / saju_text.py)과 같은 계산·문장을 같은 순서로 구현합니다.
   데이터 표(SAJU_TABLES)는 tables.js 에서 불러옵니다. 개인 정보는 어디에도 저장하지 않습니다. */
(function (global) {
  "use strict";
  const T = global.SAJU_TABLES;
  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const STEM_KO = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const BRANCH_KO = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  const ELEMENTS = ["목", "화", "토", "금", "수"];
  const ELEM_HANJA = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  const STEM_ELEM = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
  const BRANCH_ELEM = ["수", "토", "목", "목", "토", "화", "화", "토", "금", "금", "토", "수"];
  const JIJANGGAN = {
    0: [[9, "본기"]], 1: [[9, "초기"], [5, "중기"], [7, "본기"]], 2: [[4, "초기"], [2, "중기"], [0, "본기"]],
    3: [[1, "본기"]], 4: [[1, "초기"], [9, "중기"], [4, "본기"]], 5: [[4, "초기"], [6, "중기"], [2, "본기"]],
    6: [[2, "초기"], [5, "중기"], [3, "본기"]], 7: [[3, "초기"], [1, "중기"], [5, "본기"]],
    8: [[4, "초기"], [8, "중기"], [6, "본기"]], 9: [[7, "본기"]],
    10: [[7, "초기"], [3, "중기"], [4, "본기"]], 11: [[8, "초기"], [0, "본기"]],
  };
  const JIJANG_WEIGHTS = { 1: [100], 2: [30, 70], 3: [20, 30, 50] };
  const SIPSIN_GROUPS = { 비견: "비겁", 겁재: "비겁", 식신: "식상", 상관: "식상", 편재: "재성", 정재: "재성", 편관: "관성", 정관: "관성", 편인: "인성", 정인: "인성" };
  const UNSEONG = ["장생", "목욕", "관대", "건록", "제왕", "쇠", "병", "사", "묘", "절", "태", "양"];
  const UNSEONG_HANJA = { 장생: "長生", 목욕: "沐浴", 관대: "冠帶", 건록: "建祿", 제왕: "帝旺", 쇠: "衰", 병: "病", 사: "死", 묘: "墓", 절: "絕", 태: "胎", 양: "養" };
  const UNSEONG_START = { 0: 11, 1: 6, 2: 2, 3: 9, 4: 2, 5: 9, 6: 5, 7: 0, 8: 8, 9: 3 };
  const JEOLGI_META = T.JEOLGI_META; // [[name, hanja, zhiIdx] x12] — 소한(0)부터
  const PILLAR_LABELS = { year: "년주", month: "월주", day: "일주", hour: "시주" };
  const PILLAR_ORDER = ["year", "month", "day", "hour"];
  const DAY_MS = 86400000;

  // 태어난 도시별 지역시 보정표 — 표준시(동경 135도)와 도시 경도의 차이(분). offset_min = 시계에서 빼는 분.
  // 시태양시(진태양시)를 켜면 날짜별 균시차를 이 값에 합산한다.
  const CITY_TABLE = [
    { code: "seoul", name: "서울특별시", short: "서울", offset_min: 32 },
    { code: "incheon", name: "인천광역시", short: "인천", offset_min: 33 },
    { code: "suwon", name: "수원·경기 남부", short: "수원·경기", offset_min: 32 },
    { code: "daejeon", name: "대전·세종", short: "대전·세종", offset_min: 30 },
    { code: "cheongju", name: "청주", short: "청주", offset_min: 30 },
    { code: "chuncheon", name: "춘천", short: "춘천", offset_min: 29 },
    { code: "daegu", name: "대구", short: "대구", offset_min: 26 },
    { code: "busan", name: "부산", short: "부산", offset_min: 24 },
    { code: "gangneung", name: "강릉", short: "강릉", offset_min: 24 },
    { code: "ulsan", name: "울산", short: "울산", offset_min: 23 },
    { code: "gwangju", name: "광주", short: "광주", offset_min: 32 },
    { code: "jeonju", name: "전주", short: "전주", offset_min: 31 },
    { code: "jeju", name: "제주", short: "제주", offset_min: 34 },
    { code: "none", name: "표준시 그대로", short: "표준시", offset_min: 0 },
  ];
  const CITY_BY_CODE = {}; CITY_TABLE.forEach((c) => { CITY_BY_CODE[c.code] = c; });
  const DEFAULT_CITY = "seoul";
  function cityLabel(c) {
    if (c.code === "none") return `${c.name} (보정 없음, 0분)`;
    if (c.code === DEFAULT_CITY) return `${c.name} (기본, -${c.offset_min}분)`;
    return `${c.name} (-${c.offset_min}분)`;
  }

  // ── 유틸
  function mod(a, n) { return ((a % n) + n) % n; }
  function elemCycle(e, step) { return ELEMENTS[(ELEMENTS.indexOf(e) + step) % 5]; }
  function ganzhiIndex(gan, zhi) { for (let i = 0; i < 60; i++) if (i % 10 === gan && i % 12 === zhi) return i; throw new Error("ganzhi"); }
  function sipsinName(dayStem, otherStem) {
    const de = STEM_ELEM[dayStem], oe = STEM_ELEM[otherStem];
    const sameYY = (dayStem % 2) === (otherStem % 2);
    const diff = mod(ELEMENTS.indexOf(oe) - ELEMENTS.indexOf(de), 5);
    if (diff === 0) return sameYY ? "비견" : "겁재";
    if (diff === 1) return sameYY ? "식신" : "상관";
    if (diff === 2) return sameYY ? "편재" : "정재";
    if (diff === 3) return sameYY ? "편관" : "정관";
    return sameYY ? "편인" : "정인";
  }
  function sipsinGroup(name) { return SIPSIN_GROUPS[name]; }
  function elementGroupOf(dayStem, elem) {
    const diff = mod(ELEMENTS.indexOf(elem) - ELEMENTS.indexOf(STEM_ELEM[dayStem]), 5);
    return ["비겁", "식상", "재성", "관성", "인성"][diff];
  }
  function unseongOf(dayStem, branch) {
    const start = UNSEONG_START[dayStem];
    const step = dayStem % 2 === 0 ? mod(branch - start, 12) : mod(start - branch, 12);
    return UNSEONG[step];
  }
  function jdn(y, m, d) {
    const a = Math.floor((14 - m) / 12);
    const yy = y + 4800 - a;
    const mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function pad2(n) { return String(n).padStart(2, "0"); }

  // ── 절기 (tables.js: 각 해 12절 "MMDDHHMM" KST)
  function termsOfYear(year) {
    const arr = T.JEOLGI[String(year)];
    if (!arr) return [];
    return arr.map((s, i) => {
      const mm = parseInt(s.slice(0, 2), 10), dd = parseInt(s.slice(2, 4), 10), hh = parseInt(s.slice(4, 6), 10), mi = parseInt(s.slice(6, 8), 10);
      return { t: Date.UTC(year, mm - 1, dd, hh, mi), name: JEOLGI_META[i][0], hanja: JEOLGI_META[i][1], zhi: JEOLGI_META[i][2],
               text: `${year}-${pad2(mm)}-${pad2(dd)} ${pad2(hh)}:${pad2(mi)}` };
    });
  }
  function termsWindow(year) {
    const all = termsOfYear(year - 1).concat(termsOfYear(year), termsOfYear(year + 1));
    all.sort((a, b) => a.t - b.t);
    return all;
  }

  // ── 음양력 (tables.js: 1900~2050 KARI 데이터)
  function dayNum(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS); }
  function dayNumToYMD(n) { const dt = new Date(n * DAY_MS); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; }
  function lunarYearInfo(y) {
    const e = T.LUNAR[String(y)];
    if (!e) return null;
    const smm = parseInt(e.s.slice(0, 2), 10), sdd = parseInt(e.s.slice(2, 4), 10);
    const start = dayNum(e.sy, smm, sdd);
    const months = [];
    let off = 0;
    for (let m = 1; m <= 12; m++) {
      const idxNormal = months.length;
      months.push({ m, leap: false, startOff: off, len: e.l[months.length] });
      off += e.l[months.length - 1];
      if (e.leap === m) {
        months.push({ m, leap: true, startOff: off, len: e.l[months.length] });
        off += e.l[months.length - 1];
      }
    }
    return { start, startY: e.sy, startM: smm, startD: sdd, months, total: off, leap: e.leap };
  }
  function lunarToSolar(y, m, d, leap) {
    const info = lunarYearInfo(y);
    if (!info) return { error: "지원 범위(음력 1900~2050년) 밖의 날짜입니다." };
    const mi = info.months.find((x) => x.m === m && x.leap === !!leap);
    if (!mi) return { error: "해당 음력 날짜가 없습니다. 윤달 여부와 날짜를 확인해 주세요." };
    if (d < 1 || d > mi.len) return { error: "해당 음력 달에 없는 날입니다." };
    const n = info.start + mi.startOff + (d - 1);
    return { ymd: dayNumToYMD(n), dayNum: n };
  }
  function solarToLunar(y, m, d) {
    const n = dayNum(y, m, d);
    for (let yr = y; yr >= y - 1; yr--) {
      const info = lunarYearInfo(yr);
      if (!info) continue;
      const diff = n - info.start;
      if (diff < 0 || diff >= info.total) continue;
      for (const mo of info.months) {
        if (diff >= mo.startOff && diff < mo.startOff + mo.len) {
          return { year: yr, month: mo.m, day: diff - mo.startOff + 1, leap: mo.leap, text: `${yr}년 ${mo.leap ? "윤" : ""}${mo.m}월 ${diff - mo.startOff + 1}일` };
        }
      }
    }
    return { year: 0, month: 0, day: 0, leap: false, text: "음력 변환 범위 밖" };
  }

  // ── 사주 4주 계산
  function kstParts(dateStr, minutes) {
    const [y, m, d] = dateStr.split("-").map(Number);
    if (minutes == null) return { t: Date.UTC(y, m - 1, d, 12, 0), y, m, d, minutes: null };
    const hh = Math.floor(minutes / 60), mi = minutes % 60;
    return { t: Date.UTC(y, m - 1, d, hh, mi), y, m, d, minutes };
  }
  // dateStr/minutes: 도시·시태양시 보정을 마친 지역시 — 일주(자정 경계)·시주에 사용
  // absDateStr/absMinutes: 실제 표준시(KST) 출생 시각 — 연주·월주(절기 경계)·대운에 사용 (생략 시 지역시와 같음)
  // yajasi=true: 야자시/조자시 분리(자정에 일주 전환, 23시대는 전날 일주 + 다음 날 일간 기준 자시)
  // yajasi=false: 전통 자시(23:00부터 다음 날 일주로 전환)
  function computePillars(dateStr, minutes, absDateStr, absMinutes, yajasi) {
    if (yajasi === undefined || yajasi === null) yajasi = true;
    const P = kstParts(dateStr, minutes);
    const A = (absDateStr != null) ? kstParts(absDateStr, absMinutes) : P;
    const birthT = A.t;
    const terms = termsWindow(A.y);
    const yTerms = termsOfYear(A.y);
    const ipchun = yTerms.find((x) => x.name === "입춘");
    const sajuYear = birthT >= ipchun.t ? A.y : A.y - 1;
    const yearIdx = mod(sajuYear - 4, 60);
    const yearGan = yearIdx % 10, yearZhi = yearIdx % 12;
    const prevList = terms.filter((x) => x.t <= birthT);
    const nextList = terms.filter((x) => x.t > birthT);
    const prevTerm = prevList[prevList.length - 1];
    const nextTerm = nextList[0];
    const monthZhi = prevTerm.zhi;
    const monthForm = ((yearGan % 5) * 2 + 2) % 10;
    const monthGan = mod(monthForm + mod(monthZhi - 2, 12), 10);
    const monthIdx = ganzhiIndex(monthGan, monthZhi);
    const calDayIdx = mod(jdn(P.y, P.m, P.d) + 49, 60);
    let dayIdx = calDayIdx;
    let hour = null;
    if (minutes != null) {
      const h = Math.floor(minutes / 60);
      const hourZhi = mod(Math.floor((h + 1) / 2), 12);
      let hourGan;
      if (h === 23) {
        // 자시(子時)의 시주 천간은 자시가 속한 날(다음 날) 일간으로 정한다(오자둔·시두법).
        const zishiRefGan = (calDayIdx + 1) % 10;
        if (!yajasi) dayIdx = (calDayIdx + 1) % 60;  // 전통 자시: 23:00부터 다음 날 일주
        hourGan = (zishiRefGan * 2 + hourZhi) % 10;
      } else {
        // 조자시(00:00~00:59)를 포함한 나머지 시각은 그날 일간 기준
        hourGan = ((calDayIdx % 10) * 2 + hourZhi) % 10;
      }
      hour = { idx: ganzhiIndex(hourGan, hourZhi), gan: hourGan, zhi: hourZhi };
    }
    const dayGan = dayIdx % 10, dayZhi = dayIdx % 12;
    return { y: A.y, m: A.m, d: A.d, minutes, birthT, sajuYear,
      year: { idx: yearIdx, gan: yearGan, zhi: yearZhi }, month: { idx: monthIdx, gan: monthGan, zhi: monthZhi },
      day: { idx: dayIdx, gan: dayGan, zhi: dayZhi }, hour, prevTerm, nextTerm, ipchun };
  }

  // ── 합·충·형·파·해·원진
  const STEM_HE = { "0-5": "토", "1-6": "금", "2-7": "수", "3-8": "목", "4-9": "화" };
  const STEM_HE_NAME = { "0-5": "甲己合土", "1-6": "乙庚合金", "2-7": "丙辛合水", "3-8": "丁壬合木", "4-9": "戊癸合火" };
  const STEM_CHONG = new Set(["0-6", "1-7", "2-8", "3-9"]);
  const BRANCH_HE = { "0-1": "토", "2-11": "목", "3-10": "화", "4-9": "금", "5-8": "수", "6-7": "토" };
  const BRANCH_HE_NAME = { "0-1": "子丑合土", "2-11": "寅亥合木", "3-10": "卯戌合火", "4-9": "辰酉合金", "5-8": "巳申合水", "6-7": "午未合土(火)" };
  const BRANCH_CHONG = new Set(["0-6", "1-7", "2-8", "3-9", "4-10", "5-11"]);
  const BRANCH_PO = new Set(["0-9", "3-6", "1-4", "7-10", "2-11", "5-8"]);
  const BRANCH_HAI = new Set(["0-7", "1-6", "2-5", "3-4", "8-11", "9-10"]);
  const BRANCH_WONJIN = new Set(["0-7", "1-6", "2-9", "3-8", "4-11", "5-10"]);
  const BRANCH_XING = new Set(["2-5", "5-8", "2-8", "1-10", "7-10", "1-7", "0-3"]);
  const SELF_XING = new Set([4, 6, 9, 11]);
  const SAMHAP = [
    { set: new Set([8, 0, 4]), elem: "수", name: "申子辰 水局" },
    { set: new Set([2, 6, 10]), elem: "화", name: "寅午戌 火局" },
    { set: new Set([5, 9, 1]), elem: "금", name: "巳酉丑 金局" },
    { set: new Set([11, 3, 7]), elem: "목", name: "亥卯未 木局" },
  ];
  const BANGHAP = [
    { set: new Set([2, 3, 4]), elem: "목", name: "寅卯辰 木方" },
    { set: new Set([5, 6, 7]), elem: "화", name: "巳午未 火方" },
    { set: new Set([8, 9, 10]), elem: "금", name: "申酉戌 金方" },
    { set: new Set([11, 0, 1]), elem: "수", name: "亥子丑 水方" },
  ];
  function pairKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
  function branchPairRels(a, b) {
    const out = [];
    if (a === b) { if (SELF_XING.has(a)) out.push(["형", `${BRANCH_KO[a]}${BRANCH_KO[b]} 자형`]); return out; }
    const k = pairKey(a, b);
    if (BRANCH_HE[k]) out.push(["육합", BRANCH_HE_NAME[k]]);
    if (BRANCH_CHONG.has(k)) out.push(["충", `${BRANCH_KO[a]}${BRANCH_KO[b]}충`]);
    if (BRANCH_XING.has(k)) out.push(["형", `${BRANCH_KO[a]}${BRANCH_KO[b]}형`]);
    if (BRANCH_PO.has(k)) out.push(["파", `${BRANCH_KO[a]}${BRANCH_KO[b]}파`]);
    if (BRANCH_HAI.has(k)) out.push(["해", `${BRANCH_KO[a]}${BRANCH_KO[b]}해`]);
    if (BRANCH_WONJIN.has(k)) out.push(["원진", `${BRANCH_KO[a]}${BRANCH_KO[b]}원진`]);
    return out;
  }
  function stemPairRels(a, b) {
    const out = [];
    const k = pairKey(a, b);
    if (STEM_HE[k]) out.push(["천간합", STEM_HE_NAME[k]]);
    if (STEM_CHONG.has(k)) out.push(["천간충", `${STEM_KO[a]}${STEM_KO[b]}충`]);
    return out;
  }
  function groupRels(branchesWithPos) {
    const out = [];
    const uniq = new Set(branchesWithPos.map((x) => x[0]));
    for (const g of SAMHAP) {
      const hit = branchesWithPos.filter((x) => g.set.has(x[0]));
      const hb = new Set(hit.map((x) => x[0]));
      if (hb.size === 3) out.push({ kind: "삼합", detail: g.name + " 성립", elem: g.elem, positions: hit.map((x) => x[1]) });
      else if (hb.size === 2) out.push({ kind: "반합", detail: `${g.name} 중 ${Array.from(hb).sort((a, b) => a - b).map((b) => BRANCH_KO[b]).join("")} 반합`, elem: g.elem, positions: hit.map((x) => x[1]) });
    }
    for (const g of BANGHAP) {
      const hit = branchesWithPos.filter((x) => g.set.has(x[0]));
      const hb = new Set(hit.map((x) => x[0]));
      if (hb.size === 3) out.push({ kind: "방합", detail: g.name + " 성립", elem: g.elem, positions: hit.map((x) => x[1]) });
    }
    return out;
  }

  // ── 신살
  const CHEONEUL = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [0, 8], 5: [0, 8], 2: [11, 9], 3: [11, 9], 8: [5, 3], 9: [5, 3], 7: [6, 2] };
  const MUNCHANG = { 0: 5, 1: 6, 2: 8, 3: 9, 4: 8, 5: 9, 6: 11, 7: 0, 8: 2, 9: 3 };
  const YANGIN = { 0: 3, 2: 6, 4: 6, 6: 9, 8: 0 };
  const DOHWA = { 8: 9, 0: 9, 4: 9, 2: 3, 6: 3, 10: 3, 5: 6, 9: 6, 1: 6, 11: 0, 3: 0, 7: 0 };
  const YEOKMA = { 8: 2, 0: 2, 4: 2, 2: 8, 6: 8, 10: 8, 5: 11, 9: 11, 1: 11, 11: 5, 3: 5, 7: 5 };
  const HWAGAE = { 8: 4, 0: 4, 4: 4, 2: 10, 6: 10, 10: 10, 5: 1, 9: 1, 1: 1, 11: 7, 3: 7, 7: 7 };
  const WOLDEOK = { 2: 2, 6: 2, 10: 2, 8: 8, 0: 8, 4: 8, 11: 0, 3: 0, 7: 0, 5: 6, 9: 6, 1: 6 };
  const HAKDANG = { 0: 11, 1: 6, 2: 2, 3: 9, 4: 2, 5: 9, 6: 5, 7: 0, 8: 8, 9: 3 };
  const MUNGOK = { 0: 11, 1: 0, 2: 2, 3: 3, 4: 2, 5: 3, 6: 5, 7: 6, 8: 8, 9: 9 };
  const CHEONJU = { 0: 5, 1: 6, 2: 5, 3: 6, 4: 8, 5: 9, 6: 11, 7: 0, 8: 2, 9: 3 };
  const AMROK = { 0: 11, 1: 10, 2: 8, 3: 7, 4: 8, 5: 7, 6: 5, 7: 4, 8: 2, 9: 1 };
  const HYEONCHIM_STEMS = new Set([0, 7]);
  const HYEONCHIM_BRANCHES = new Set([3, 6, 7, 8]);
  const SINSAL12_NAMES = ["장성살", "반안살", "역마살", "육해살", "화개살", "겁살", "재살", "천살", "지살", "년살", "월살", "망신살"];
  const SAMHAP_WANG = { 8: 0, 0: 0, 4: 0, 2: 6, 6: 6, 10: 6, 5: 9, 9: 9, 1: 9, 11: 3, 3: 3, 7: 3 };
  function sinsal12Of(yearZhi, branch) { return SINSAL12_NAMES[mod(branch - SAMHAP_WANG[yearZhi], 12)]; }
  function emptyBranches(dayIdx) {
    const xunStartBranch = mod(dayIdx - (dayIdx % 10), 12);
    return [mod(xunStartBranch + 10, 12), mod(xunStartBranch + 11, 12)];
  }
  function computeSinsal(dayGan, yearZhi, dayZhi, dayIdx, branches, stems) {
    const out = [];
    function add(name, hanja, where, desc, kind) {
      if (where && where.length) out.push({ name, hanja, where, desc, kind: kind || "길신" });
    }
    const whereOf = (arr, val) => arr.filter((x) => x[0] === val).map((x) => x[1]);
    add("천을귀인", "天乙貴人", branches.filter((x) => CHEONEUL[dayGan].includes(x[0])).map((x) => x[1]),
      "가장 큰 길신. 어려울 때 사람이 돕고, 위기를 넘기는 힘이 있다.");
    add("문창귀인", "文昌貴人", whereOf(branches, MUNCHANG[dayGan]), "글·학문·표현의 재능. 시험과 기록, 강의에서 빛을 본다.");
    add("월덕귀인", "月德貴人", whereOf(stems, WOLDEOK[yearZhi]), "그 달의 덕을 받는 길신. 인덕과 완충력이 좋다.");
    const targets = [];
    for (const [base, tag] of [[yearZhi, "년지"], [dayZhi, "일지"]]) {
      targets.push([DOHWA[base], tag, "도화살", "桃花煞", "이성·대중의 시선을 끄는 매력과 감각. 과하면 감정 기복."]);
      targets.push([YEOKMA[base], tag, "역마살", "驛馬煞", "이동·여행·환경 변화가 많은 활동성."]);
      targets.push([HWAGAE[base], tag, "화개살", "華蓋煞", "예술·종교·학문에 깊이 들어가는 고독한 탐구심."]);
    }
    for (const [target, tag, name, hanja, desc] of targets) {
      const where = whereOf(branches, target);
      if (where.length) add(name, hanja, where, desc + ` (${tag} 기준)`, "신살");
    }
    if (dayGan in YANGIN) add("양인살", "羊刃煞", whereOf(branches, YANGIN[dayGan]), "강한 결단과 승부욕, 칼날 같은 기세. 과하면 다치거나 충돌한다.", "신살");
    if ([16, 46, 28, 34].includes(dayIdx)) add("괴강살", "魁罡煞", ["일주"], "범 같은 기세와 리더의 카리스마. 기복이 크고 결단이 빠르다.", "신살");
    const eb = emptyBranches(dayIdx);
    add("공망", "空亡", branches.filter((x) => eb.includes(x[0])).map((x) => x[1]),
      `${BRANCH_KO[eb[0]]}${BRANCH_KO[eb[1]]} 공망. 그 자리의 기운이 비어 허무·초월·도록(道錄)으로 흐르기 쉽다.`, "특수");
    add("학당귀인", "學堂貴人", whereOf(branches, HAKDANG[dayGan]),
      "배움과 가르침의 별. 새것을 익히고 남에게 전하는 힘. (일간의 장생 자리)");
    add("문곡귀인", "文曲貴人", whereOf(branches, MUNGOK[dayGan]), "깊이 파고드는 공부와 감각·표현의 별. 말과 글, 예술의 재능.");
    add("천주귀인", "天柱貴人", whereOf(branches, CHEONJU[dayGan]), "먹고사는 일과 의식주의 복. 생활의 기둥이 튼튼해진다.");
    add("암록", "暗祿", whereOf(branches, AMROK[dayGan]), "드러나지 않는 록. 위기 때 의외의 도움이 들어오는 숨은 복.");
    const hc = stems.filter((x) => HYEONCHIM_STEMS.has(x[0])).map((x) => x[1]).concat(branches.filter((x) => HYEONCHIM_BRANCHES.has(x[0])).map((x) => x[1]));
    add("현침살", "懸針殺", hc, "바늘처럼 뾰족한 글자의 살. 한 번에 핵심을 꿰뚫는 전문성, 또는 정곡을 찌르는 날카로운 말끝.", "신살");
    return out;
  }

  // ── 명식(원국) 만들기
  function buildChart(cp) {
    const dayGan = cp.day.gan, dayZhi = cp.day.zhi;
    const dayElem = STEM_ELEM[dayGan];
    const pillars = [];
    for (const key of PILLAR_ORDER) {
      if (key === "hour" && !cp.hour) { pillars.push({ key: "hour", label: "시주", unknown: true }); continue; }
      const p = cp[key];
      const gan = p.gan, zhi = p.zhi;
      const g = { idx: gan, ko: STEM_KO[gan], han: STEMS[gan], elem: STEM_ELEM[gan], elem_hanja: ELEM_HANJA[STEM_ELEM[gan]], yy: gan % 2 === 0 ? "양" : "음" };
      const z = { idx: zhi, ko: BRANCH_KO[zhi], han: BRANCHES[zhi], elem: BRANCH_ELEM[zhi], elem_hanja: ELEM_HANJA[BRANCH_ELEM[zhi]], yy: zhi % 2 === 0 ? "양" : "음" };
      g.sipsin = key === "day" ? "일간" : sipsinName(dayGan, gan);
      g.sipsin_group = key === "day" ? "비겁" : sipsinGroup(g.sipsin);
      const mainStem = JIJANGGAN[zhi][JIJANGGAN[zhi].length - 1][0];
      z.sipsin = sipsinName(dayGan, mainStem);
      z.sipsin_group = sipsinGroup(z.sipsin);
      const jj = [];
      const roles = JIJANGGAN[zhi];
      const ws = JIJANG_WEIGHTS[roles.length];
      roles.forEach(([sIdx, role], i) => {
        const ss = sipsinName(dayGan, sIdx);
        jj.push({ idx: sIdx, ko: STEM_KO[sIdx], han: STEMS[sIdx], elem: STEM_ELEM[sIdx], role, weight: ws[i], sipsin: ss, sipsin_group: sipsinGroup(ss) });
      });
      const us = unseongOf(dayGan, zhi);
      pillars.push({ key, label: PILLAR_LABELS[key], unknown: false, idx: p.idx, ganzhi: STEMS[gan] + BRANCHES[zhi], ganzhi_ko: STEM_KO[gan] + BRANCH_KO[zhi],
        gan: g, zhi: z, jijanggan: jj, unseong: us, unseong_hanja: UNSEONG_HANJA[us], sinsal12: sinsal12Of(cp.year.zhi, zhi) });
    }
    const elemW = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    const groupW = { 비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0 };
    let totalW = 0;
    for (const pl of pillars) {
      if (pl.unknown) continue;
      elemW[pl.gan.elem] += 100; groupW[pl.gan.sipsin_group] += 100; totalW += 100;
      for (const j of pl.jijanggan) { elemW[j.elem] += j.weight; groupW[j.sipsin_group] += j.weight; totalW += j.weight; }
    }
    const elemPct = {}, groupPct = {};
    for (const e of ELEMENTS) elemPct[e] = Math.floor(elemW[e] * 1000 / totalW + 0.5) / 10;
    for (const k in groupW) groupPct[k] = Math.floor(groupW[k] * 1000 / totalW + 0.5) / 10;

    const supElems = new Set([dayElem, elemCycle(dayElem, 4)]);
    let supW = 0, totS = 0;
    for (const pl of pillars) {
      if (pl.unknown) continue;
      supW += supElems.has(pl.gan.elem) ? 100 : 0; totS += 100;
      const bw = pl.key === "month" ? 250 : (pl.key === "day" ? 150 : 100);
      for (const j of pl.jijanggan) { const wj = Math.floor(bw * j.weight / 100); supW += supElems.has(j.elem) ? wj : 0; totS += wj; }
    }
    const strengthIndex = Math.floor(supW * 1000 / totS + 0.5) / 10;
    let verdict, vhanja, vdesc;
    if (strengthIndex < 12) { verdict = "극약"; vhanja = "極弱"; vdesc = "일간의 뿌리와 기운이 거의 없어 인성·비겁의 도움이 절실한 구조입니다."; }
    else if (strengthIndex < 24) { verdict = "태약"; vhanja = "太弱"; vdesc = "일간이 매우 가벼워 주변의 생조(인성·비겁)가 크게 작용하는 구조입니다."; }
    else if (strengthIndex < 38) { verdict = "신약"; vhanja = "身弱"; vdesc = "일간이 약한 편이라 인성의 생조와 비겁의 지지가 힘이 되는 구조입니다."; }
    else if (strengthIndex < 48) { verdict = "중화신약"; vhanja = "中和身弱"; vdesc = "전체 기운은 중화에 가깝지만 일간이 살짝 기운 구조입니다. 조후와 인성 보강이 균형을 잡아줍니다."; }
    else if (strengthIndex <= 52) { verdict = "중화"; vhanja = "中和"; vdesc = "일간이 균형 잡힌 중화 구조입니다. 계절의 온도(조후)에 따라 용신이 유연하게 움직입니다."; }
    else if (strengthIndex < 62) { verdict = "중화신강"; vhanja = "中和身强"; vdesc = "중화에 가깝되 일간이 살짝 강한 구조입니다. 식상·재성으로 기운을 흘려주면 좋습니다."; }
    else if (strengthIndex < 76) { verdict = "신강"; vhanja = "身强"; vdesc = "일간이 강해 자기주장과 추진력이 큽니다. 식상·재성·관성으로 설기·제어가 필요합니다."; }
    else if (strengthIndex < 88) { verdict = "태강"; vhanja = "太强"; vdesc = "일간이 지나치게 왕성해 기운이 막히기 쉽습니다. 강한 설기·극제가 필요합니다."; }
    else { verdict = "극왕"; vhanja = "極旺"; vdesc = "일간이 극도로 왕성해 한쪽으로 쏠린 구조입니다. 세력을 흘려보내는 오행이 급선무입니다."; }

    const monthBranch = cp.month.zhi;
    const monthMain = JIJANGGAN[monthBranch][JIJANGGAN[monthBranch].length - 1][0];
    const deukryeong = supElems.has(STEM_ELEM[monthMain]);
    const tonggeun = pillars.some((pl) => !pl.unknown && pl.jijanggan.some((j) => j.elem === dayElem));

    const monthRoles = JIJANGGAN[monthBranch];
    const visibleStems = pillars.filter((pl) => !pl.unknown && pl.key !== "day").map((pl) => [pl.gan.idx, pl.label]);
    let chosen = null;
    for (let ri = monthRoles.length - 1; ri >= 0; ri--) {
      const [sIdx, role] = monthRoles[ri];
      for (const [gIdx, lbl] of visibleStems) { if (gIdx === sIdx) { chosen = [sIdx, role, lbl]; break; } }
      if (chosen) break;
    }
    if (!chosen) { const [sIdx, role] = monthRoles[monthRoles.length - 1]; chosen = [sIdx, role, null]; }
    const gyeokSipsin = sipsinName(dayGan, chosen[0]);
    const gyeokMap = { 비견: ["건록격", "建祿格"], 겁재: ["월겁격", "月劫格"], 식신: ["식신격", "食神格"], 상관: ["상관격", "傷官格"], 편재: ["편재격", "偏財格"], 정재: ["정재격", "正財格"], 편관: ["칠살격", "七殺格"], 정관: ["정관격", "正官格"], 편인: ["편인격", "偏印格"], 정인: ["정인격", "正印格"] };
    const gyeokguk = { name: gyeokMap[gyeokSipsin][0], hanja: gyeokMap[gyeokSipsin][1], sipsin: gyeokSipsin, group: sipsinGroup(gyeokSipsin),
      source_stem: { idx: chosen[0], ko: STEM_KO[chosen[0]], han: STEMS[chosen[0]] }, source_role: chosen[1], transparent: chosen[2] !== null, transparent_at: chosen[2] };

    const natalInter = [];
    const present = pillars.filter((pl) => !pl.unknown);
    for (let i = 0; i < present.length; i++) for (let k = i + 1; k < present.length; k++) {
      const a = present[i], b = present[k];
      for (const [kind, detail] of stemPairRels(a.gan.idx, b.gan.idx)) natalInter.push({ kind, detail, positions: [a.label, b.label], where: "천간" });
      for (const [kind, detail] of branchPairRels(a.zhi.idx, b.zhi.idx)) natalInter.push({ kind, detail, positions: [a.label, b.label], where: "지지" });
    }
    for (const gr of groupRels(present.map((pl) => [pl.zhi.idx, pl.label]))) natalInter.push({ kind: gr.kind, detail: gr.detail, positions: gr.positions, where: "지지", elem: gr.elem });

    // 12신살 (년지 기준) + 기둥별 신살 요약(현침 제외한 일반)
    const sinsal = computeSinsal(dayGan, cp.year.zhi, dayZhi, cp.day.idx, present.map((pl) => [pl.zhi.idx, pl.label]), present.map((pl) => [pl.gan.idx, pl.label]));
    // 4주별 신살: 각 지지에 대응하는 주된 신살들
    const pillarSinsal = { 년주: [], 월주: [], 일주: [], 시주: [] };
    for (const s of sinsal) for (const w of s.where) { if (pillarSinsal[w] && !pillarSinsal[w].includes(s.name)) pillarSinsal[w].push(s.name); }

    return {
      saju_year: cp.sajuYear,
      day_master: { gan: dayGan, ko: STEM_KO[dayGan], han: STEMS[dayGan], elem: dayElem, elem_hanja: ELEM_HANJA[dayElem],
        yy: dayGan % 2 === 0 ? "양" : "음", label: `${STEM_KO[dayGan]}${dayElem}(${STEMS[dayGan]}${ELEM_HANJA[dayElem]})`, short_label: STEM_KO[dayGan] + dayElem },
      pillars, elements: elemPct, elem_weights: Object.fromEntries(ELEMENTS.map((e) => [e, Math.round(elemW[e]) / 100])),
      groups: groupPct,
      strength: { index: strengthIndex, verdict, hanja: vhanja, desc: vdesc, deukryeong, tonggeun },
      gyeokguk, natal_interactions: natalInter, sinsal, pillar_sinsal: pillarSinsal,
      ilju: { idx: cp.day.idx, ganzhi: STEMS[dayGan] + BRANCHES[dayZhi], ganzhi_ko: STEM_KO[dayGan] + BRANCH_KO[dayZhi] },
      month_branch: monthBranch,
    };
  }

  // ── 용신
  function seasonOf(monthBranch) {
    const idx = mod(monthBranch - 2, 12);
    let season;
    if ([0, 1, 2].includes(idx)) season = "봄";
    else if ([3, 4, 5].includes(idx)) season = "여름";
    else if ([6, 7, 8].includes(idx)) season = "가을";
    else season = "겨울";
    let phase;
    if ([0, 1].includes(idx)) phase = "이른봄";
    else if ([3, 4].includes(idx)) phase = "한여름";
    else if ([6, 7].includes(idx)) phase = "깊은가을";
    else if ([9, 10].includes(idx)) phase = "한겨울";
    else phase = "환절기(토월)";
    return { season, phase, month_idx: idx };
  }
  function computeYongsin(chart) {
    const dayGan = chart.day_master.gan, dayElem = chart.day_master.elem;
    const eidx = ELEMENTS.indexOf(dayElem);
    const monthBranch = chart.month_branch;
    const sea = seasonOf(monthBranch);
    const mIdx = sea.month_idx;
    const pct = chart.elements;
    const si = chart.strength.index;
    const johuList = T.GUNGTONG_TABLE[String(dayGan)][mIdx];
    const johuPrimary = johuList[0], johuSecondary = johuList.length > 1 ? johuList[1] : null;
    const weak = si < 48, strong = si >= 52;
    const eIn = mod(eidx + 4, 5), eBi = eidx, eSik = mod(eidx + 1, 5), eJae = mod(eidx + 2, 5), eGwan = mod(eidx + 3, 5);
    const pick = (cands) => {
      if (cands.includes(johuPrimary)) return johuPrimary;
      let best = cands[0];
      for (const e of cands) { if (pct[e] > pct[best]) best = e; }
      return best;
    };
    let eokbu, eokbuReason;
    if (weak) { eokbu = pick([ELEMENTS[eIn], ELEMENTS[eBi]]); eokbuReason = T.EOKBU_REASONS.weak.replace("{index}", si).replace("{yong}", eokbu).replace("{hanja}", ELEM_HANJA[eokbu]).replace("{group}", elementGroupOf(dayGan, eokbu)); }
    else if (strong) { eokbu = pick([ELEMENTS[eSik], ELEMENTS[eJae], ELEMENTS[eGwan]]); eokbuReason = T.EOKBU_REASONS.strong.replace("{index}", si).replace("{yong}", eokbu).replace("{hanja}", ELEM_HANJA[eokbu]).replace("{group}", elementGroupOf(dayGan, eokbu)); }
    else { eokbu = johuPrimary; eokbuReason = T.EOKBU_REASONS.neutral.replace("{index}", si).replace("{yong}", eokbu).replace("{hanja}", ELEM_HANJA[eokbu]).replace("{group}", elementGroupOf(dayGan, eokbu)); }
    const gSipsin = chart.gyeokguk.sipsin;
    let gIdx;
    if (gSipsin === "비견" || gSipsin === "겁재") gIdx = weak ? eIn : eJae;
    else if (gSipsin === "식신" || gSipsin === "상관") gIdx = weak ? eIn : eSik;
    else if (gSipsin === "편재" || gSipsin === "정재") gIdx = weak ? eIn : eJae;
    else if (gSipsin === "편관" || gSipsin === "정관") gIdx = weak ? eIn : eGwan;
    else gIdx = strong ? eJae : eGwan;
    const gyeokElem = ELEMENTS[gIdx];
    const gyeokReason = (T.GYEOK_YONGSIN_REASON[gSipsin] || "격국의 성격을 살리는 오행을 취합니다.").replace("{elem}", gyeokElem).replace("{hanja}", ELEM_HANJA[gyeokElem]).replace("{group}", elementGroupOf(dayGan, gyeokElem));
    const vote = {};
    for (const [e, w] of [[johuPrimary, 2.0], [eokbu, 2.0], [gyeokElem, 1.0]]) vote[e] = (vote[e] || 0) + w;
    if (johuSecondary) vote[johuSecondary] = (vote[johuSecondary] || 0) + 0.5;
    const pref = { [johuPrimary]: 3, [eokbu]: 2, [gyeokElem]: 1, [johuSecondary || "_"]: 0 };
    let primary = ELEMENTS[0], bestScore = -1;
    for (const e of ELEMENTS) { const sc = (vote[e] || 0) * 10 + (pref[e] != null ? pref[e] : -1); if (sc > bestScore) { bestScore = sc; primary = e; } }
    const pi = ELEMENTS.indexOf(primary);
    const obj = (e, role, meaning) => ({ elem: e, hanja: ELEM_HANJA[e], role, group: elementGroupOf(dayGan, e), label: `${e}(${ELEM_HANJA[e]}·${elementGroupOf(dayGan, e)})`, pct: pct[e], meaning });
    const hui = ELEMENTS[mod(pi + 4, 5)], gi = ELEMENTS[mod(pi + 3, 5)], gu = ELEMENTS[mod(pi + 2, 5)], han = ELEMENTS[mod(pi + 1, 5)];
    const M = T.YONSIN_MEANING;
    return {
      primary: obj(primary, "용신", M.용신), johu: { elem: johuPrimary, hanja: ELEM_HANJA[johuPrimary], group: elementGroupOf(dayGan, johuPrimary), label: `${johuPrimary}(${ELEM_HANJA[johuPrimary]}·${elementGroupOf(dayGan, johuPrimary)})`, list: johuList, list_text: johuList.map((e) => `${e}(${ELEM_HANJA[e]})`).join("·") },
      eokbu: { elem: eokbu, hanja: ELEM_HANJA[eokbu], group: elementGroupOf(dayGan, eokbu), label: `${eokbu}(${ELEM_HANJA[eokbu]}·${elementGroupOf(dayGan, eokbu)})`, reason: eokbuReason },
      gyeok: { elem: gyeokElem, hanja: ELEM_HANJA[gyeokElem], group: elementGroupOf(dayGan, gyeokElem), label: `${gyeokElem}(${ELEM_HANJA[gyeokElem]}·${elementGroupOf(dayGan, gyeokElem)})`, reason: gyeokReason },
      hui: obj(hui, "희신", M.희신), gi: obj(gi, "기신", M.기신), gu: obj(gu, "구신", M.구신), han: obj(han, "한신", M.한신),
      votes: vote, season: sea, day_elem: dayElem, day_gan: dayGan, johu_primary: johuPrimary,
    };
  }

  const FAV_SCORE = { 용신: 3.0, 희신: 2.0, 한신: 0.5, 구신: -2.0, 기신: -3.0 };
  const REL_SCORE = { 충: -1.6, 천간충: -1.0, 형: -1.2, 파: -0.8, 해: -0.8, 원진: -0.7, 천간합: 0.9, 육합: 0.9, 반합: 0.5, 삼합: 1.3, 방합: 0.9 };
  function favorLabel(elem, yong) {
    if (elem === yong.primary.elem) return "용신";
    if (elem === yong.hui.elem) return "희신";
    if (elem === yong.gi.elem) return "기신";
    if (elem === yong.gu.elem) return "구신";
    return "한신";
  }
  function interactionsAgainst(gan, zhi, label, natal, extra) {
    const out = [];
    const targets = natal.filter((pl) => !pl.unknown).map((pl) => [pl.gan.idx, pl.zhi.idx, pl.label]);
    if (extra) targets.push([extra.gan, extra.zhi, extra.label]);
    for (const [gIdx, zIdx, lbl] of targets) {
      for (const [kind, detail] of stemPairRels(gan, gIdx)) out.push({ kind, detail, with: lbl, where: "천간" });
      for (const [kind, detail] of branchPairRels(zhi, zIdx)) out.push({ kind, detail, with: lbl, where: "지지" });
    }
    const brs = targets.map(([, zIdx, lbl]) => [zIdx, lbl]).concat([[zhi, label]]);
    const seen = new Set();
    for (const gr of groupRels(brs)) {
      if (gr.positions.includes(label)) {
        const key = gr.kind + "|" + gr.detail;
        if (!seen.has(key)) { seen.add(key); out.push({ kind: gr.kind, detail: gr.detail, with: "원국", where: "지지", elem: gr.elem }); }
      }
    }
    return out;
  }
  function scoreOf(favStem, favBranch, inter, yong) {
    let s = FAV_SCORE[favStem] * 0.9 + FAV_SCORE[favBranch] * 1.0;
    for (const it of inter) {
      s += REL_SCORE[it.kind] || 0;
      if (["천간합", "육합", "삼합", "방합", "반합"].includes(it.kind)) {
        if ((it.kind === "삼합" || it.kind === "방합") && it.elem === yong.primary.elem) s += 0.6;
      }
    }
    return Math.floor(s * 100 + 0.5) / 100;
  }
  function makeSeun(year, chart, yong, daeunPillar) {
    const idx = mod(year - 4, 60);
    const gan = idx % 10, zhi = idx % 12;
    const dayGan = chart.day_master.gan;
    const stemSipsin = sipsinName(dayGan, gan);
    const mainStem = JIJANGGAN[zhi][JIJANGGAN[zhi].length - 1][0];
    const branchSipsin = sipsinName(dayGan, mainStem);
    const favS = favorLabel(STEM_ELEM[gan], yong), favB = favorLabel(BRANCH_ELEM[zhi], yong);
    const extra = daeunPillar ? { gan: daeunPillar.gan, zhi: daeunPillar.zhi, label: "대운" } : null;
    const inter = interactionsAgainst(gan, zhi, "세운", chart.pillars, extra);
    const score = scoreOf(favS, favB, inter, yong);
    let tag, tagDesc;
    if (score >= 1.5) { tag = "능동"; tagDesc = "기운이 열리는 해 — 먼저 움직이고 기회를 잡기 좋습니다."; }
    else if (score <= -1.5) { tag = "방어"; tagDesc = "기운이 눌리는 해 — 지키고 정비하며 무리한 확장을 피하세요."; }
    else { tag = "조율"; tagDesc = "무난하되 변수가 있는 해 — 균형과 속도 조절이 열쇠입니다."; }
    return { year, idx, ganzhi: STEMS[gan] + BRANCHES[zhi], ganzhi_ko: STEM_KO[gan] + BRANCH_KO[zhi], gan, zhi,
      stem_elem: STEM_ELEM[gan], branch_elem: BRANCH_ELEM[zhi], stem_sipsin: stemSipsin, stem_group: sipsinGroup(stemSipsin),
      branch_sipsin: branchSipsin, branch_group: sipsinGroup(branchSipsin), unseong: unseongOf(dayGan, zhi),
      fav_stem: favS, fav_branch: favB, score, tag, tag_desc: tagDesc, interactions: inter };
  }
  function computeLuck(cp, chart, yong, gender, todayStr) {
    const yearGan = cp.year.gan;
    const yangYear = yearGan % 2 === 0;
    const forward = (yangYear && gender === "male") || ((!yangYear) && gender === "female");
    const days = forward ? (cp.nextTerm.t - cp.birthT) / DAY_MS : (cp.birthT - cp.prevTerm.t) / DAY_MS;
    const startYears = days / 3.0;
    let yrs = Math.floor(startYears);
    let mos = Math.round((startYears - yrs) * 12);
    if (mos >= 12) { yrs += 1; mos = 0; }
    let daesu = Math.round(startYears);
    if (daesu < 1) daesu = 1;
    const today = todayStr ? new Date(todayStr + "T00:00:00Z") : new Date();
    const birthDay = Date.UTC(cp.y, cp.m - 1, cp.d);
    const ageYears = (today.getTime() - birthDay) / DAY_MS / 365.2422;
    const dayGan = chart.day_master.gan;
    const monthIdx = cp.month.idx;
    const shiftDir = forward ? 1 : -1;
    const daeun = [];
    for (let k = 0; k < 9; k++) {
      const idx = mod(monthIdx + shiftDir * (k + 1), 60);
      const gan = idx % 10, zhi = idx % 12;
      const favS = favorLabel(STEM_ELEM[gan], yong), favB = favorLabel(BRANCH_ELEM[zhi], yong);
      const inter = interactionsAgainst(gan, zhi, "대운", chart.pillars, null);
      const score = scoreOf(favS, favB, inter, yong);
      const startAge = daesu + 10 * k;
      const startYear = Math.floor(cp.y + startYears + 10 * k);
      const curAgeStart = startYears + 10 * k;
      const isCur = curAgeStart <= ageYears && ageYears < curAgeStart + 10;
      const stemSipsin = sipsinName(dayGan, gan);
      const mainStem = JIJANGGAN[zhi][JIJANGGAN[zhi].length - 1][0];
      const branchSipsin = sipsinName(dayGan, mainStem);
      daeun.push({ k, idx, ganzhi: STEMS[gan] + BRANCHES[zhi], ganzhi_ko: STEM_KO[gan] + BRANCH_KO[zhi], gan, zhi,
        stem_sipsin: stemSipsin, stem_group: sipsinGroup(stemSipsin), branch_sipsin: branchSipsin, branch_group: sipsinGroup(branchSipsin),
        unseong: unseongOf(dayGan, zhi), stem_elem: STEM_ELEM[gan], branch_elem: BRANCH_ELEM[zhi],
        fav_stem: favS, fav_branch: favB, score, interactions: inter,
        start_age: startAge, end_age: startAge + 9, start_year: startYear, end_year: startYear + 9, is_current: isCur });
    }
    const cur = daeun.find((d) => d.is_current);
    const prev = cp.prevTerm, next = cp.nextTerm;
    return { forward, direction_text: forward ? "순행(順行)" : "역행(逆行)", days_to_term: Math.round(days * 100) / 100,
      start_years: Math.round(startYears * 100) / 100, start_text: `생후 ${yrs}년 ${mos}개월`, daesu,
      start_age_float: Math.round(startYears * 100) / 100, current_k: cur ? cur.k : null, age: Math.round(ageYears * 10) / 10,
      daeun, prev_term: { name: prev.name, hanja: prev.hanja, time: prev.text }, next_term: { name: next.name, hanja: next.hanja, time: next.text } };
  }

  // ── 월운 (선택한 세운 연도의 1~12월)
  function monthlyLuck(year, chart, yong, daeunPillar) {
    const dayGan = chart.day_master.gan;
    const out = [];
    const branchByMonth = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0]; // Jan丑 ... Dec子
    for (let m = 1; m <= 12; m++) {
      const zhi = branchByMonth[m - 1];
      const sajuY = m === 1 ? year - 1 : year;
      const yStem = mod(sajuY - 4, 10);
      const form = ((yStem % 5) * 2 + 2) % 10;
      const offset = mod(zhi - 2, 12);
      const gan = mod(form + offset, 10);
      const stemSipsin = sipsinName(dayGan, gan);
      const mainStem = JIJANGGAN[zhi][JIJANGGAN[zhi].length - 1][0];
      const branchSipsin = sipsinName(dayGan, mainStem);
      const favS = favorLabel(STEM_ELEM[gan], yong), favB = favorLabel(BRANCH_ELEM[zhi], yong);
      const extra = daeunPillar ? { gan: daeunPillar.gan, zhi: daeunPillar.zhi, label: "대운" } : null;
      const inter = interactionsAgainst(gan, zhi, "월운", chart.pillars, extra);
      const score = scoreOf(favS, favB, inter, yong);
      out.push({ month: m, idx: ganzhiIndex(gan, zhi), gan, zhi, ganzhi: STEMS[gan] + BRANCHES[zhi], ganzhi_ko: STEM_KO[gan] + BRANCH_KO[zhi],
        stem_elem: STEM_ELEM[gan], branch_elem: BRANCH_ELEM[zhi], stem_sipsin: stemSipsin, stem_group: sipsinGroup(stemSipsin),
        branch_sipsin: branchSipsin, branch_group: sipsinGroup(branchSipsin), unseong: unseongOf(dayGan, zhi),
        fav_stem: favS, fav_branch: favB, score, interactions: inter });
    }
    return out;
  }

  // ── 입력 해석 + 분석
  function resolveInput(p) {
    const dateStr = String(p.date || "").trim();
    const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!mm) return { error: "생년월일을 정확히 입력해 주세요 (예: 2000-01-01)." };
    const y = +mm[1], mo = +mm[2], d = +mm[3];
    let base;
    try { base = new Date(Date.UTC(y, mo - 1, d)); if (base.getUTCFullYear() !== y || base.getUTCMonth() !== mo - 1 || base.getUTCDate() !== d) throw new Error(); }
    catch (e) { return { error: "올바른 생년월일을 입력해 주세요." }; }
    const lunar = !!p.lunar, leap = !!p.leap;
    let solarY = y, solarM = mo, solarD = d, lunarText;
    if (lunar) {
      const r = lunarToSolar(y, mo, d, leap);
      if (r.error) return { error: r.error };
      solarY = r.ymd.y; solarM = r.ymd.m; solarD = r.ymd.d;
      lunarText = `음력 ${y}년 ${leap ? "윤" : ""}${mo}월 ${d}일`;
    } else {
      if (y < 1900 || y > 2050) return { error: "1900년부터 2050년까지 지원합니다." };
      const li = solarToLunar(y, mo, d);
      lunarText = `음력 ${li.text}`;
    }
    if (solarY < 1900 || solarY > 2050) return { error: "1900년부터 2050년까지 지원합니다." };
    const timeStr = p.time;
    const timeUnknown = !!p.time_unknown || !timeStr;
    let minutes = null;
    if (!timeUnknown) {
      const tm = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr));
      if (!tm) return { error: "태어난 시간을 정확히 입력해 주세요 (예: 08:30)." };
      const hh = +tm[1], mi = +tm[2];
      if (hh < 0 || hh > 23 || mi < 0 || mi > 59) return { error: "태어난 시간을 정확히 입력해 주세요 (예: 08:30)." };
      minutes = hh * 60 + mi;
    }
    const cityRaw = String(p.city || DEFAULT_CITY);
    const city = CITY_BY_CODE[cityRaw] || CITY_BY_CODE[DEFAULT_CITY];
    const taiyangshiOn = !!p.taiyangshi;
    const yajasi = (p.yajasi === undefined || p.yajasi === null) ? true : !!p.yajasi;
    const regionMin = city.offset_min;
    let taiyangshi = { applied: false, city: city.code, city_name: city.name, city_short: city.short,
      region_min: regionMin, eot_applied: taiyangshiOn, eot_min: 0, offset_min: 0, corrected_time: null,
      date_changed: false, yajasi, day_boundary: yajasi ? "midnight" : "23h", note: "" };
    const inputSolar = { y: solarY, m: solarM, d: solarD };
    const inputMinutes = minutes;
    const inputTimeText = timeUnknown ? "시간 모름" : `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
    if (minutes != null) {
      // 지역시 보정(도시 경도차) + 시태양시(진태양시)를 켜면 날짜별 균시차를 합산
      const n = Math.floor((Date.UTC(solarY, solarM - 1, solarD) - Date.UTC(solarY, 0, 1)) / DAY_MS) + 1;
      const b = 2 * Math.PI * (n - 81) / 364.0;
      const eot = taiyangshiOn ? (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) : 0;
      const offsetExact = regionMin - eot;
      const offsetMin = Math.floor(offsetExact + 0.5);
      const t = Date.UTC(solarY, solarM - 1, solarD, Math.floor(minutes / 60), minutes % 60) - offsetMin * 60000;
      const dt = new Date(t);
      const corrY = dt.getUTCFullYear(), corrM = dt.getUTCMonth() + 1, corrD = dt.getUTCDate();
      const dateChanged = (corrY !== solarY || corrM !== solarM || corrD !== solarD);
      solarY = corrY; solarM = corrM; solarD = corrD;
      minutes = dt.getUTCHours() * 60 + dt.getUTCMinutes();
      const eotInt = Math.floor(eot + 0.5);
      const eotTxt = (eotInt >= 0 ? "+" : "") + eotInt;
      const sumTxt = ((-offsetMin) >= 0 ? "+" : "") + (-offsetMin);
      let note;
      if (regionMin > 0 && taiyangshiOn) note = `${city.name} -${regionMin}분, 균시차 ${eotTxt}분 · 합계 ${sumTxt}분`;
      else if (regionMin > 0) note = `${city.name} -${regionMin}분 (지역시 보정)`;
      else if (taiyangshiOn) note = `표준시 그대로, 균시차 ${eotTxt}분 · 합계 ${sumTxt}분`;
      else note = "표준시 그대로 (보정 없음)";
      taiyangshi = { applied: offsetMin !== 0, city: city.code, city_name: city.name, city_short: city.short,
        region_min: regionMin, eot_applied: taiyangshiOn,
        eot_min: taiyangshiOn ? Math.floor(eot * 10 + 0.5) / 10 : 0,
        offset_min: offsetMin,
        corrected_time: `${solarY}-${pad2(solarM)}-${pad2(solarD)} ${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`,
        date_changed: dateChanged, yajasi, day_boundary: yajasi ? "midnight" : "23h", note };
    } else {
      taiyangshi.note = "시간 모름 — 보정 미적용";
    }
    let gender = p.gender || "female";
    if (gender !== "male" && gender !== "female") gender = "female";
    const memo = String(p.memo || "").trim().slice(0, 180);
    const todayStr = /^\d{4}-\d{2}-\d{2}$/.test(p.today || "") ? p.today : new Date().toISOString().slice(0, 10);
    return { solar: `${solarY}-${pad2(solarM)}-${pad2(solarD)}`, inputSolar, inputMinutes, lunarText, timeUnknown, minutes,
      timeText: timeUnknown ? "시간 모름" : `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`,
      inputTimeText, yajasi,
      gender, genderText: gender === "male" ? "남성" : "여성", memo, today: todayStr, taiyangshi };
  }

  function analyze(p) {
    const inp = resolveInput(p);
    if (inp.error) return { ok: false, error: inp.error };
    const cp = computePillars(inp.solar, inp.minutes,
      `${inp.inputSolar.y}-${pad2(inp.inputSolar.m)}-${pad2(inp.inputSolar.d)}`, inp.inputMinutes, inp.yajasi);
    const chart = buildChart(cp);
    const yong = computeYongsin(chart);
    const luck = computeLuck(cp, chart, yong, inp.gender, inp.today);
    const cur = luck.daeun.find((d) => d.is_current) || null;
    const seun = {};
    for (const y of [2026, 2027, 2028, 2029, 2030]) seun[String(y)] = makeSeun(y, chart, yong, cur);
    const result = {
      ok: true,
      meta: { solar: `${inp.inputSolar.y}-${pad2(inp.inputSolar.m)}-${pad2(inp.inputSolar.d)}`,
        solar_text: `${inp.inputSolar.y}년 ${inp.inputSolar.m}월 ${inp.inputSolar.d}일`,
        lunar_text: inp.lunarText, time_text: inp.timeText, input_time_text: inp.inputTimeText, time_unknown: inp.timeUnknown,
        gender: inp.gender, gender_text: inp.genderText, memo: inp.memo, today: inp.today,
        saju_year: cp.sajuYear, prev_term: luck.prev_term, next_term: luck.next_term, taiyangshi: inp.taiyangshi, warnings: [] },
      chart, yong, luck, seun: Object.fromEntries(Object.entries(seun)),
      _cp: { y: cp.y, m: cp.m, d: cp.d, minutes: cp.minutes },
    };
    if (global.__buildNarrative) global.__buildNarrative(result);
    return result;
  }

  // (내보내기는 파일 끝에서)
  let _exports = { analyze, computePillars, buildChart, computeYongsin, computeLuck, makeSeun, monthlyLuck,
    lunarToSolar, solarToLunar, interactionHelpers: { branchPairRels, stemPairRels, groupRels },
    CITIES: CITY_TABLE, cityLabel, DEFAULT_CITY };
  global.__SAJU_EXPORTS = _exports;
})(typeof window !== "undefined" ? window : globalThis);

/* ──────────────────────────────────────────────
   5대 고전 해설 · 15문항 · 궁합 · 가족 밸런스 (Python saju_text.py 포팅)
   ────────────────────────────────────────────── */
(function (global) {
  "use strict";
  const T = global.SAJU_TABLES;
  const ELEM_HANJA = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  function mod(a, n) { return ((a % n) + n) % n; }
  const ELEMENTS = ["목", "화", "토", "금", "수"];
  const BRANCH_KO = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  const STEM_KO = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const STEM_ELEM = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
  const BRANCH_ELEM = ["수", "토", "목", "목", "토", "화", "화", "토", "금", "금", "토", "수"];
  const CORE = global.__SAJU_EXPORTS;

  // ── 헬퍼
  function hasBatchim(w) {
    if (!w) return false;
    const ch = w[w.length - 1];
    const code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 !== 0;
    return false;
  }
  function josa(w, b, v) { return w + (hasBatchim(w) ? b : v); }
  function present(chart) { return chart.pillars.filter((p) => !p.unknown); }
  function pillarStr(pl) { return `${pl.gan.ko}${pl.zhi.ko}(${pl.ganzhi})`; }
  function pillarsLine(chart) { return chart.pillars.map((pl) => pl.unknown ? "시주 미상" : `${pl.label} ${pillarStr(pl)}`).join(" · "); }
  function pillarsShort(chart) { return chart.pillars.map((pl) => pl.unknown ? "시주미상" : pl.ganzhi).join(" "); }
  function groupsText(chart) {
    const g = chart.groups;
    return Object.keys(g).sort((a, b) => g[b] - g[a]).map((k) => `${k}(${T.SIPSIN_INFO[k].hanja}) ${g[k]}%`).join(" · ");
  }
  function elementsText(chart) { const e = chart.elements; return ELEMENTS.map((k) => `${k}${ELEM_HANJA[k]} ${e[k]}%`).join(" · "); }
  function topGroup(chart) { const g = chart.groups; const k = Object.keys(g).sort((a, b) => g[b] - g[a])[0]; return [k, g[k]]; }
  function lowElements(chart, n) { return ELEMENTS.slice().sort((a, b) => chart.elements[a] - chart.elements[b]).slice(0, n || 2); }
  function gyeokStr(chart) { return `${chart.gyeokguk.name}(${chart.gyeokguk.hanja})`; }
  function strengthStr(chart) { return `${chart.strength.verdict}(${chart.strength.hanja}, 지수 ${chart.strength.index})`; }
  function yongShort(y) { const p = y.primary; return `${p.elem}(${p.hanja}·${p.group})`; }
  function dakunBestWorst(luck) { const ds = luck.daeun; let best = ds[0], worst = ds[0]; for (const d of ds) { if (d.score > best.score) best = d; if (d.score < worst.score) worst = d; } return [best, worst]; }
  function interBrief(inter) { return inter.length ? inter.map((it) => `${it.with} ${it.detail}`).join(" / ") : "두드러진 합·충 없음"; }
  function relKinds(inter) { return Array.from(new Set(inter.map((it) => it.kind))).sort(); }
  function relText(inter, limit) {
    if (!inter.length) return "";
    return inter.slice(0, limit || 4).map((it) => `${it.with} ${it.detail}`).join(", ");
  }
  function qsec(h, o) { const d = { h }; if (o) { if (o.paras) d.paras = o.paras; if (o.bullets) d.bullets = o.bullets; if (o.rows) d.rows = o.rows; if (o.tag) d.tag = o.tag; } return d; }
  function yearSummary(s) { return `${s.year}년 ${s.ganzhi_ko}(${s.ganzhi}) — 천간 ${s.stem_sipsin}(${s.stem_group}), 지지 ${s.branch_sipsin}(${s.branch_group}), 12운성 ${s.unseong}, ${s.tag}`; }

  // ══════════════════════════════════════════════
  // 5대 고전 해설
  // ══════════════════════════════════════════════
  function buildClassics(result) {
    const chart = result.chart, yong = result.yong, luck = result.luck;
    const dm = chart.day_master, dmi = T.DAY_MASTER[String(dm.gan)];
    const dayPl = chart.pillars[2], ilju = T.ILJU60[chart.ilju.idx];
    const pct = chart.elements, [topG, topP] = topGroup(chart);
    const monthZhi = BRANCH_KO[chart.month_branch], season = yong.season;
    const presentP = present(chart);

    const stemSipsin = presentP.filter((pl) => pl.key !== "day").map((pl) => `${pl.label} 천간 ${pl.gan.ko}(${pl.gan.han})는 ${pl.gan.sipsin}`);
    const zhiSipsin = presentP.map((pl) => `${pl.label} ${pl.zhi.ko}(${pl.zhi.han})는 ${pl.zhi.sipsin}`);
    const rootTxt = chart.strength.tonggeun ? "지지에 같은 오행의 뿌리를 두어 통근(通根)했습니다" : "지지에 같은 오행의 뿌리가 없어 뿌리내림이 가볍습니다";
    const ryeongTxt = chart.strength.deukryeong ? "월령을 얻어(得令) 계절의 힘을 받았습니다" : "월령을 얻지 못해(失令) 계절의 기운은 내 편이 아닙니다";
    const yeonhae = { key: "yeonhae", no: "①", name: "연해자평", hanja: "淵海子平", tag: "뼈대 · 일간의 성정과 천간지지 구조",
      epigraph: "人稟天地 五行之氣 — 사람은 천지의 오기를 받아 태어난다",
      sections: [
        { h: "고전의 원래 관점", kind: "original", paras: [
          "《연해자평(淵海子平)》은 옛 명리서를 집대성해 명나라 때 널리 퍼진 사주 명리의 첫 종합 교재로 알려져 있습니다. 이 책은 '일간(日干)이 곧 나 자신'이라고 보는 뼈대 위에서, 태어난 달의 기운(월령)을 얻었는지, 천간과 지지가 서로 어떤 관계로 얽혔는지를 먼저 읽습니다.",
          "《계선편(繼善篇)》은 \"사람이 태어나면 팔자가 있으니 부귀빈천이 그 안에 정해져 있다\"고 시작합니다. 곧 한 사람의 성정과 기질은 천간·지지 여덟 글자에 이미 새겨져 있고, 그것이 사회적 역할로 드러나는 모습을 읽는 것이 이 책의 출발점입니다.",
        ]},
        { h: "이 사주에 비추어 본 뼈대", kind: "reading", paras: [
          `일간은 ${dm.label}입니다. ${dmi.name}은 ${dmi.image}에 비유됩니다. ${dmi.nature}`,
          `명식은 ${pillarsLine(chart)} — 천간에는 ` + stemSipsin.join(", ") + "가 놓여 있습니다. 지지는 " + zhiSipsin.join(", ") + "의 기운을 지고 있습니다.",
          `중심이 되는 달은 ${monthZhi}월이며, ${ryeongTxt}. ${rootTxt}. 오행 분포는 ${elementsText(chart)}이고, 일간의 기세는 ${strengthStr(chart)} — ${chart.strength.desc}`,
          `일주는 ${ilju.name}일주(${dayPl.ganzhi}) — ‘${ilju.epithet}’. ${ilju.desc}`,
        ], bullets: [`한 마디로: ${dmi.name} 일간의 ${dmi.strength}`, `의심할 여지 없는 강점: ${dmi.strength}`, `경계할 그늘: ${dmi.shadow}`] },
        { h: "2020년대 현대적 풀이 & 비유", kind: "modern", paras: [
          `연해자평의 뼈대를 2020년대의 언어로 옮기면 ‘타고난 기질의 기본 설정값’입니다. ${dmi.modern}`,
          `비유하자면 ${dm.label}은 기기 속에 들어 있는 운영체제(OS)와 같습니다. 세월이 지나고 환경이 바뀌어도 무의식의 기본 반응은 이 뼈대를 따라갑니다. 사주를 바꾸려 애쓰기보다 이 OS를 잘 안고 가는 것이 먼저입니다.`,
        ]},
      ] };

    const unseongList = presentP.map((pl) => `${pl.label} ${pl.zhi.ko}지 ${pl.unseong}(${pl.unseong_hanja})`);
    let sinsalTxt = chart.sinsal.map((s) => `${s.name}(${s.hanja}) ${s.where.join("·")} — ${s.desc}`);
    if (!sinsalTxt.length) sinsalTxt = ["원국에 뚜렷한 신살은 없습니다. 오히려 오행과 십신의 작용을 순수하게 보기 좋은 구조입니다."];
    const sammyeong = { key: "sammyeong", no: "②", name: "삼명통회", hanja: "三命通會", tag: "백과사전 · 십신과 신살, 12운성, 물상 비유",
      epigraph: "一柱之干支 乃一人之宅 — 한 기둥의 간지가 한 사람의 집이다",
      sections: [
        { h: "고전의 원래 관점", kind: "original", paras: [
          "《삼명통회(三命通會)》는 명나라 만육오(萬民英)가 편찬한 방대한 명리 백과사전입니다. 60갑자 일주 하나하나에 고유한 물상(物象)을 붙이고, 십신·12운성·신살·격국을 빠짐없이 정리해 두었습니다.",
          "이 책은 태어난 날의 간지(일주)를 '한 사람이 살아가는 집'으로 비유합니다. 일지에 앉은 12운성과 십신, 그리고 원국에 깃든 신살을 함께 읽어 그 사람의 그릇과 인생의 날씨를 그려 냅니다.",
        ]},
        { h: "이 사주에 비추어 본 백과사전 풀이", kind: "reading", paras: [
          `일주는 ${ilju.name}일주(${dayPl.ganzhi})입니다. 물상은 ‘${ilju.epithet}’ — ${ilju.desc}`,
          "12운성으로 보면 " + unseongList.join(", ") + ". 일지의 운성은 일생의 체질과 배우자·가정 자리의 온도를 말해 줍니다.",
          `십신 분포는 ${groupsText(chart)}. 가장 두터운 기운은 ${topG}(${T.SIPSIN_INFO[topG].hanja}) ${topP}%로, ${T.SIPSIN_INFO[topG].keyword}의 기운이 삶의 겉모습을 이끕니다.`,
        ], bullets: sinsalTxt },
        { h: "2020년대 현대적 풀이 & 물상 비유", kind: "modern", paras: [
          `삼명통회를 현대적으로 읽으면 ‘사람을 한 장의 캐릭터 시트로 정리해 놓은 책’입니다. 당신이라는 인물의 기본 외형은 ${dmi.image}이고, 여기에 ${ilju.epithet}의 장면이 더해집니다.`,
          `12운성은 인생이라는 계절표입니다. 원국에 ${dayPl.unseong}이 앉았다는 것은 인생의 어느 장면에서 어떤 리듬이 반복되는지 알려 주는 좌표입니다 — ${T.UNSEONG_MEANING[dayPl.unseong]}.`,
        ]},
      ] };

    const sortedEl = ELEMENTS.slice().sort((a, b) => pct[b] - pct[a]);
    const strongE = sortedEl[0], weakE = sortedEl[4];
    const ei = ELEMENTS.indexOf(strongE);
    const controlled = ELEMENTS[(ei + 2) % 5], tonggwan = ELEMENTS[(ei + 1) % 5];
    let flowTxt;
    if (pct[controlled] < pct[strongE] && pct[strongE] > 28 && pct[controlled] < 25) {
      flowTxt = `${strongE}(${ELEM_HANJA[strongE]}) ${pct[strongE]}%가 강해 ${controlled}(${ELEM_HANJA[controlled]}) ${pct[controlled]}%를 누르는 구도입니다. 이 둘 사이를 잇는 통관(通關) 오행은 ${tonggwan}(${ELEM_HANJA[tonggwan]}) — ${josa(tonggwan, "이", "가")} 제 역할을 하면 막힌 기세가 부드럽게 흐릅니다.`;
    } else {
      flowTxt = `가장 강한 기운은 ${strongE}(${ELEM_HANJA[strongE]}) ${pct[strongE]}%, 가장 약한 기운은 ${weakE}(${ELEM_HANJA[weakE]}) ${pct[weakE]}%입니다. 한쪽으로 심하게 치우치기보다는 비교적 고르게 흐르는 편이나, 부족한 ${weakE}(${ELEM_HANJA[weakE]})의 결은 의식적으로 채워 주면 좋습니다.`;
    }
    let climate, climateAdvice;
    if (season.season === "여름") { climate = `열(熱)이 많은 여름 기운 — 화(火) ${pct["화"]}%, 수(水) ${pct["수"]}%`; climateAdvice = "수(水)의 서늘함으로 식혀 조후를 맞추는 것이 먼저입니다."; }
    else if (season.season === "겨울") { climate = `한(寒)이 깊은 겨울 기운 — 수(水) ${pct["수"]}%, 화(火) ${pct["화"]}%`; climateAdvice = "화(火)의 온기로 얼어붙은 기운을 녹여 주어야 합니다."; }
    else if (season.season === "가을") { climate = `조(燥)한 가을 기운 — 금(金) ${pct["금"]}%, 수(水) ${pct["수"]}%`; climateAdvice = "수(水)로 윤기를 보태고 화(火)로 온기를 맞춰야 합니다."; }
    else { climate = `온화한 봄 기운 — 목(木) ${pct["목"]}%, 화(火) ${pct["화"]}%`; climateAdvice = "목(木)과 화(火)의 기운을 알맞게 써 주면 좋습니다."; }
    if (season.phase === "환절기(토월)") climate += " · 토월(환절기)의 습·조가 섞인 기운";
    const cheonganRel = chart.natal_interactions.filter((i) => i.where === "천간");
    const jijiRel = chart.natal_interactions.filter((i) => i.where === "지지");
    const jeokcheon = { key: "jeokcheon", no: "③", name: "적천수", hanja: "滴天髓", tag: "기세 · 한난조습과 오행 흐름의 균형",
      epigraph: "天道有寒暖 地道有燥濕 — 천도에는 한난이 있고 지도에는 조습이 있다",
      sections: [
        { h: "고전의 원래 관점", kind: "original", paras: [
          "《적천수(滴天髓)》는 전해지는 대로 명나라 유백온(劉伯溫)에게 붙여지는 책으로, 낱개의 글자보다 오행 전체가 흐르는 기세(氣勢)와 한난조습(寒暖燥濕)의 균형을 봅니다.",
          "\"천간은 능히 동(動)하고 지지는 능히 정(靜)하다\" — 겉으로 드러난 천간의 움직임과 속에 감춘 지지의 고요한 기세를 함께 읽으며, 치우친 곳을 통관(通關)으로 이어 주는 것을 귀히 여깁니다.",
        ]},
        { h: "이 사주에 비추어 본 기세", kind: "reading", paras: [
          `오행 분포는 ${elementsText(chart)}. ${flowTxt}`,
          `한난조습은 ${climate}. ${climateAdvice}`,
          "천간의 관계는 " + (cheonganRel.length ? cheonganRel.map((i) => `${i.positions[0]}↔${i.positions[1]} ${i.detail}`).join(" · ") : "두드러진 합·충이 없어 천간의 기세가 비교적 홀가분합니다") + ". 지지의 관계는 " + (jijiRel.length ? jijiRel.map((i) => i.detail).join(" · ") : "두드러진 합·충·형이 없어 지지의 기운이 온전하게 제 몫을 합니다") + ".",
        ]},
        { h: "2020년대 현대적 풀이 & 비유", kind: "modern", paras: [
          "적천수의 기세를 현대적으로 비유하면 ‘물길의 흐름’입니다. 상류에 물이 쏠리면 하류가 마르고, 돌 하나를 제자리에 놓아 줄 때(통관) 물길 전체가 살아납니다.",
          `당신의 사주에서 ${strongE}(${ELEM_HANJA[strongE]}) 기운은 상류의 물이고, ${weakE}(${ELEM_HANJA[weakE]}) 기운은 메마른 하류입니다. 인생의 결정을 내릴 때 ‘어느 쪽으로 기세가 쏠려 있는가’를 먼저 보면, 불필요한 소모를 크게 줄일 수 있습니다.`,
        ]},
      ] };

    const g = chart.gyeokguk, gt = T.GYEOKGUK_TEXT[g.sipsin];
    const gyPct = pct[yong.gyeok.elem];
    const gSrc = g.transparent ? `월지 지장간의 ${g.source_role} ${g.source_stem.ko}(${g.source_stem.han})가 ${g.transparent_at} 천간에 투출(透出)해` : `월지 지장간에 천간으로 드러난 기운이 없어 본기 ${g.source_stem.ko}(${g.source_stem.han})를 기준으로`;
    let seongFail = `이 사주는 ${strengthStr(chart)}이며 용신 ${yong.primary.label}의 기운이 원국에 ${pct[yong.primary.elem]}% 있습니다. `;
    seongFail += (pct[yong.primary.elem] >= 15 || ["중화", "중화신강", "중화신약"].includes(chart.strength.verdict)) ? "원국의 균형이 용신을 받쳐 주므로 격의 성(成)에 가까운 구조입니다." : "용신의 기운이 옅어 원국의 보완이 필요하며, 대운에서 용신이 들어올 때 격이 크게 살아납니다.";
    const japyeong = { key: "japyeong", no: "④", name: "자평진전", hanja: "子平眞詮", tag: "격국 · 사회적 그릇과 성패",
      epigraph: "月令爲格 — 달의 명령이 격국이 된다",
      sections: [
        { h: "고전의 원래 관점", kind: "original", paras: [
          "《자평진전(子平眞詮)》은 청나라 심효첨(沈孝瞻)의 저술로, ‘월령을 격국으로 삼는다(月令爲格)’는 한 문장에서 출발합니다. 태어난 달의 지장간 가운데 천간으로 드러난 기운이 그 사람의 사회적 격(格)이 됩니다.",
          "격이 서면 그 격을 살리는 상신(相神)과 용신(用神)을 찾아 성(成)과 패(敗)를 가립니다. 타고난 그릇이 사회에서 어떻게 쓰이는지를 묻는 관점입니다.",
        ]},
        { h: "이 사주에 비추어 본 격국", kind: "reading", paras: [
          `${gSrc} 격국이 섭니다 — 일간에게 ${g.sipsin}에 해당하는 ${gyeokStr(chart)}입니다.`,
          gt.essence + " " + gt.modern, seongFail,
        ], bullets: [`성(成)의 조건 — ${gt.success}`, `패(敗)의 조건 — ${gt.fail}`, `사회적 그릇 — ${gt.modern}`] },
        { h: "2020년대 현대적 풀이 & 비유", kind: "modern", paras: [
          "자평진전을 현대적으로 비유하면 ‘한 사람이 사회에서 맡는 역할의 그릇’입니다. 회사로 치면 직무기술서(JD), 학교로 치면 전공의 트랙과 같습니다.",
          `당신의 격은 ${gyeokStr(chart)}입니다. 같은 능력이라도 이 그릇에 담아 쓸 때 훨씬 적은 힘으로 큰 성과가 납니다. 반대로 이 그릇을 거스르는 자리에서는 유독 지치고 오해를 받기 쉽습니다.`,
        ]},
      ] };

    const johu = yong.johu, johuPct = pct[johu.elem];
    let johuPresence;
    if (johuPct >= 15) johuPresence = `원국에 ${johu.elem}(${johu.hanja}) 기운이 ${johuPct}% 있어 조후가 어느 정도 스스로 맞춰져 있습니다.`;
    else if (johuPct > 0) johuPresence = `원국에 ${johu.elem}(${johu.hanja}) 기운이 ${johuPct}%로 옅은 편이라, 대운과 일상에서 보태 주는 것이 중요합니다.`;
    else johuPresence = `원국에 ${johu.elem}(${johu.hanja}) 기운이 아예 없어, 조후를 맞추는 일이 평생의 숙제이자 큰 전환점이 됩니다.`;
    const gungtong = { key: "gungtong", no: "⑤", name: "궁통보감", hanja: "窮通寶鑑", tag: "계절 · 태어난 달의 온도와 조후 용신",
      epigraph: "春不容金 秋不容木 — 계절마다 필요한 기운이 다르다",
      sections: [
        { h: "고전의 원래 관점", kind: "original", paras: [
          "《궁통보감(窮通寶鑑)》은 계절의 한난조습을 먼저 보고, 그 계절에 태어난 일간이 무엇을 갈망하는지를 조후용신으로 삼는 책입니다. ‘봄의 갑목은 남은 추위를 녹일 병화(丙火)와 뿌리를 적실 계수(癸水)를 반긴다’는 식의 월별 처방이 그 특징입니다.",
          "사람을 계절의 식물에 빗대어, 같은 나무라도 겨울에 난 것과 여름에 난 것은 필요한 물과 햇빛이 다르다고 봅니다.",
        ]},
        { h: "이 사주에 비추어 본 계절과 온도", kind: "reading", paras: [
          `태어난 달은 ${monthZhi}월로 ${season.season}의 ${season.phase}입니다. ${dmi.name} 일간이 이 달에 태어나면 궁통보감은 조후용신으로 ${johu.list_text}을 제시하며, 제1순위는 ${johu.label}입니다.`,
          johuPresence, `조후의 온도는 ${climate}. ${climateAdvice}`,
        ]},
        { h: "2020년대 현대적 풀이 & 비유", kind: "modern", paras: [
          "궁통보감을 현대적으로 읽으면 ‘몸과 마음의 냉난방’입니다. 에어컨만 틀면 감기 걸리는 사람이 있듯, 기질만 보고 용신을 정하면 계절의 온도를 놓칩니다.",
          `당신에게 필요한 것은 ${johu.label}의 기운입니다. 일상의 색·방향·음식·습관을 조금씩 이 기운 쪽으로 옮겨 주는 것만으로도 사주의 체감 온도가 달라집니다.`,
        ]},
      ] };
    return [yeonhae, sammyeong, jeokcheon, japyeong, gungtong];
  }

  function worstYearsInDaeun(result, d) {
    const out = [];
    for (let y = d.start_year; y < d.start_year + 10; y++) out.push(CORE.makeSeun(y, result.chart, result.yong, d));
    out.sort((a, b) => a.score - b.score);
    return out;
  }

  function pickNewDaeun(result) {
    const luck = result.luck, ds = luck.daeun;
    const cur = ds.find((d) => d.is_current) || null;
    if (!cur) return [ds[0], "아직 대운이 시작되기 전이어서 첫 대운을 봅니다"];
    const elapsed = luck.age - (luck.start_years + 10 * cur.k);
    if (elapsed < 3.0) return [cur, "지금 막 시작한 새 대운"];
    if (cur.k + 1 < ds.length) return [ds[cur.k + 1], "지금 대운 다음에 맞이할 새 대운"];
    return [cur, "현재 대운"];
  }

  function yearReading(result, s) {
    const rel = relText(s.interactions);
    const parts = [];
    parts.push(`${s.year}년은 ${s.ganzhi_ko}(${s.ganzhi})의 해입니다. 천간 ${s.stem_elem}(${s.stem_sipsin}·${s.stem_group})이 ${s.fav_stem}으로, 지지 ${s.branch_elem}(${s.branch_sipsin}·${s.branch_group})이 ${s.fav_branch}으로 들어옵니다. 일간 기준 12운성은 ${s.unseong}입니다.`);
    if (rel) parts.push(`원국·대운과의 작용: ${rel}.`);
    if (s.tag === "능동") parts.push(`전체적으로 기운이 열리는 해입니다. ${T.GROUP_ACTIVE[s.branch_group]} 다만 합이 들어왔다고 무조건 좋은 것이 아니라, 조건을 문서로 남기고 분수 안에서 움직여야 결실이 오래갑니다.`);
    else if (s.tag === "방어") parts.push(`기운이 눌리는 해입니다. ${T.GROUP_DEFENSE[s.branch_group]} 되돌리기 어려운 결정은 다음 해로 넘기고, 몸과 생활의 기반을 다지는 데 쓰세요.`);
    else parts.push("크게 열리지도 닫히지도 않는 조율의 해입니다. 목표를 하나로 좁히고 루틴을 다지면 다음 해의 결실이 커집니다.");
    parts.push(`이 해 하나만 챙긴다면 — ${T.GROUP_KEY_ITEM[s.branch_group]}.`);
    return parts;
  }

  function buildQuestions(result) {
    const chart = result.chart, yong = result.yong, luck = result.luck, seun = result.seun, meta = result.meta;
    const dm = chart.day_master, dmi = T.DAY_MASTER[String(dm.gan)];
    const dayPl = chart.pillars[2], ilju = T.ILJU60[chart.ilju.idx];
    const pct = chart.elements, [topG, topP] = topGroup(chart);
    const weakEls = lowElements(chart, 2);
    const strongEls = ELEMENTS.slice().sort((a, b) => pct[b] - pct[a]);
    const yp = yong.primary, ypE = yp.elem, hui = yong.hui, gi = yong.gi, gu = yong.gu, han = yong.han, johu = yong.johu;
    const ss = chart.strength, gk = chart.gyeokguk, gt = T.GYEOKGUK_TEXT[gk.sipsin];
    const [bestD, worstD] = dakunBestWorst(luck);
    const curD = luck.daeun.find((d) => d.is_current) || null;
    const curText = curD ? `${curD.ganzhi_ko}(${curD.ganzhi}) 대운(${curD.start_age}~${curD.end_age}세, ${curD.fav_stem}·${curD.fav_branch})` : "대운 시작 전";
    const weakPresent = ELEMENTS.filter((e) => pct[e] === 0);
    const missingTxt = weakPresent.length ? ("원국에 " + weakPresent.join("·") + " 기운이 아예 없습니다") : `가장 옅은 기운은 ${weakEls[0]} ${pct[weakEls[0]]}%입니다`;
    const qs = [];
    const Q = T.QUESTION_TEXTS, QT = T.QUESTION_TITLES;

    // Q1
    const lens = [
      `연해자평의 눈 — ${dm.label} 일간, ${T.STRENGTH_TONE[ss.verdict]} 같은 기질. ${dmi.strength}가 빛나고 ${dmi.shadow}`,
      `삼명통회의 눈 — ${ilju.name}일주 ‘${ilju.epithet}’. 일지 ${dayPl.unseong}, ${topG} 기운 ${topP}%`,
      `적천수의 눈 — ${strongEls[0]} ${pct[strongEls[0]]}%로 기울고 ${weakEls[0]} ${pct[weakEls[0]]}%가 옅은 기세`,
      `자평진전의 눈 — 월지 ${BRANCH_KO[chart.month_branch]}월에서 선 ${gyeokStr(chart)}의 사회적 그릇`,
      `궁통보감의 눈 — ${yong.season.season}의 ${yong.season.phase}에 태어나 필요한 조후는 ${johu.label}`,
    ];
    qs.push({ n: 1, title: QT[0], text: Q[0], sections: [
      qsec("어떤 팔자인가", { paras: [
        `${dm.label} 일간이 ${BRANCH_KO[chart.month_branch]}월에 태어나 ${gyeokStr(chart)}을 이루고, ${strengthStr(chart)}한 사주입니다. 일주는 ${ilju.name}일주(${dayPl.ganzhi})로 ‘${ilju.epithet}’ — ${ilju.desc}`,
        `십신 분포는 ${groupsText(chart)}. ${topG}(${T.SIPSIN_INFO[topG].hanja}) 기운이 가장 두터워 '${T.SIPSIN_INFO[topG].keyword}'이 이 사람의 겉모습을 이끕니다. 용신은 ${yp.label}, 희신은 ${hui.label}입니다.`,
      ], bullets: lens }),
      qsec("다섯 고전에 통달한 도사가 보자마자 드는 생각과 감정", { paras: [
        `명식을 펼쳐 드는 순간 도사의 눈에 먼저 들어오는 것은 ‘${T.STRENGTH_TONE[ss.verdict]}’ 같은 일간의 빛과 ${gyeokStr(chart)}의 그릇입니다. ‘아, 이 사람은 ${gt.modern.split("에서")[0].split("처럼")[0]}의 자리에서 제 빛을 내겠구나’ 하는 기대가 먼저 듭니다.`,
        `이어서 마음이 한 번 놓이는 대목은 ${missingTxt}. ${josa(ypE, "이", "가")} 용신으로 세워져 있으니, 도사는 ‘${josa(ypE, "을", "를")} 곁에 두고 살게 해야겠다’고 마음먹습니다. 반대로 ${josa(gi.elem, "이", "가")} 기신으로 넘칠 때는 ${T.STRENGTH_WARN[ss.verdict]}`,
        `도사의 감정은 한마디로 ‘${dmi.image} 하나가 바람 앞에 서 있는 모습’을 지켜보는 마음입니다. 함부로 다루면 상처가 크고, 제대로 키우면 지치지 않는 나무가 되는 기질이라 애틋함과 경외가 함께 듭니다.`,
      ] }),
      qsec("손녀라면 해 주고 싶은 말", { paras: [
        `“너는 ${dmi.image} 같은 아이야. ${dmi.nature} 그게 네 가장 큰 복이란다.”`,
        `“평생 ${ypE}(${ELEM_HANJA[ypE]})의 기운을 가까이 두렴. ${T.ELEMENT_INFO[ypE].color} 색, ${T.ELEMENT_INFO[ypE].dir} 방향, ${T.ELEMENT_INFO[ypE].habit} 같은 것들이 네 ‘약’이야. 그리고 ${josa(gi.elem, "이", "가")} 기신이니 ${T.ELEMENT_INFO[gi.elem].keyword} 쪽으로 지나치게 기울지 말고.”`,
        `“${T.STRENGTH_WARN[ss.verdict]} 사람은 겉으로 다 보여 줄 필요 없어. ${gt.fail.split(".")[0]} … 이것만 기억해도 네 그릇이 훨씬 커진단다. 그리고 ${T.STRENGTH_GIFT[ss.verdict]} — 그건 누구도 못 뺏어 가는 네 진짜 무기야.”`,
      ] }),
    ] });

    // Q2
    const worstInter = relText(worstD.interactions);
    const sortedDs = luck.daeun.slice().sort((a, b) => a.score - b.score);
    const secondWorst = sortedDs[1];
    qs.push({ n: 2, title: QT[1], text: Q[1], sections: [
      qsec("90세까지의 대운 지도 위에서", { paras: [
        `대운은 ${luck.direction_text}으로 ${luck.daesu}세 무렵 시작해 10년마다 바뀝니다. 여기서 대운의 천간·지지가 용신·희신으로 작용하면 기운이 열리고, 기신·구신으로 들어오며 충·형이 겹치면 고단해집니다.`,
      ] }),
      qsec("가장 고단한 시절", { paras: [
        `90세까지 놓고 보면 가장 고단한 시기는 약 ${worstD.start_age}세~${worstD.end_age}세(${worstD.start_year}년~${worstD.end_year}년)의 ${worstD.ganzhi_ko}(${worstD.ganzhi}) 대운입니다. 천간은 ${worstD.stem_sipsin}(${worstD.stem_group})으로 ${worstD.fav_stem} 기운, 지지는 ${worstD.branch_sipsin}(${worstD.branch_group})으로 ${worstD.fav_branch} 기운입니다.`,
        `사주 관점의 이유는 세 가지입니다. 첫째, 용신 ${yp.label}과 희신 ${hui.label}을 거스르는 ${worstD.fav_stem}·${worstD.fav_branch} 기운이 10년간 들어옵니다. 둘째, ${worstD.branch_sipsin}의 기운이 원국과 ${worstInter || "특별한 합 없이 조용히 눌러"}의 작용을 하며 일의 흐름을 자주 끊습니다. 셋째, 대운의 십신이 ${worstD.stem_group}·${worstD.branch_group}이라 ${T.SIPSIN_INFO[worstD.branch_group].emotion}이 커지는 시기입니다.`,
        `다만 이 시기는 ‘나락’이 아니라 ‘체력과 생활 기반을 다시 세워야 하는 산책길’입니다. ${T.GROUP_DEFENSE[worstD.branch_group]}`,
      ], bullets: [
        `이 시기의 대척점: 대운 점수 ${worstD.score} (가장 낮음)`,
        `2순위 고단기: 약 ${secondWorst.start_age}세~${secondWorst.end_age}세(${secondWorst.start_year}~${secondWorst.end_year}년) ${secondWorst.ganzhi_ko} 대운 — ${secondWorst.fav_stem}·${secondWorst.fav_branch}`,
        `지금(${luck.age}세)은 ${curText}`,
      ] }),
    ] });

    // Q3
    const ti = T.SIPSIN_INFO[topG];
    const sortedGroups = Object.keys(chart.groups).sort((a, b) => chart.groups[b] - chart.groups[a]);
    const secondG = [sortedGroups[1], chart.groups[sortedGroups[1]]];
    const society = {
      비겁: "N잡·창업·자격증 경쟁이 일상이 된 사회에서 ‘남보다 앞서야 한다’는 압박을 크게 받습니다.",
      식상: "1인 미디어·콘텐츠의 시대라 재능을 드러내기 좋지만, 조회수와 반응의 비교 속에서 인정 욕구가 피로해지기 쉽습니다.",
      재성: "자산·투자 격차와 물가 상승의 시대라 ‘돈으로 안정을 증명해야 한다’는 부담이 큽니다.",
      관성: "고용 불안과 조직 개편이 잦은 시대에 ‘자리를 지켜야 한다’는 책임감이 어깨에 앉습니다.",
      인성: "정보 과잉과 자기계발 강박 속에서 ‘더 배워야 한다’는 조급함이 생깁니다.",
    };
    qs.push({ n: 3, title: QT[2], text: Q[2], sections: [
      qsec("가장 많이 느끼게 될 감정", { paras: [
        `가장 두터운 기운인 ${topG}(${ti.hanja}) ${topP}%의 정서가 일상의 바탕이 됩니다. ${ti.emotion}. 여기에 ${secondG[0]} 기운 ${secondG[1]}%가 겹쳐, ${secondG[0]}의 감정도 상황마다 고개를 듭니다.`,
        `${strengthStr(chart)}한 구조라 ‘내가 감당하기엔 기운이 부족한가?’ 하는 자문과 ‘그래도 내가 해내야 한다’는 책임감이 번갈아 올라옵니다. 2020년대 한국 사회의 빠른 속도와 끊임없는 비교는 이 감정에 불을 더 지핍니다.`,
      ] }),
      qsec("가장 많이 하는 행동과 습관", { paras: [
        ti.habit,
        `용신 ${yp.label}이 원국에 ${pct[ypE]}% 있으니, 마음이 지칠 때는 ${T.ELEMENT_INFO[ypE].habit} 쪽으로 자연스럽게 기웁니다. 다만 ${josa(gi.elem, "이", "가")} 기신이니 스트레스를 받을수록 ${T.ELEMENT_INFO[gi.elem].keyword} 쪽으로 과하게 몰입해 스스로를 소모하지 않도록 조심하세요.`,
      ] }),
      qsec("2020년대 한국 사회의 특수성을 끼얹으면", { paras: [society[topG]] }),
    ] });

    // Q4
    const scen = [];
    for (const d of luck.daeun) {
      if (d.start_age > 86) continue;
      const tone = d.score >= 2 ? "부드럽게 열리고" : (d.score >= -0.5 ? "무난하게 흐르고" : "거세게 흔들리고");
      scen.push(`약 ${d.start_age}세~${d.end_age}세(${d.start_year}~${d.end_year}년) ${d.ganzhi_ko} 대운 — 천간 ${d.stem_sipsin}·지지 ${d.branch_sipsin}의 기운이 ${tone}, ${d.fav_stem}·${d.fav_branch} 기운으로 ${d.score}점의 흐름.`);
    }
    qs.push({ n: 4, title: QT[3], text: Q[3], sections: [
      qsec("타고난 대로 순순히 살아간다면", { paras: [
        `${dm.label} 일간의 ${ilju.name}일주, ${gyeokStr(chart)}의 그릇은 어릴 때부터 ‘${ilju.epithet}’ 같은 인상을 주며 자랍니다. ${dmi.nature}`,
        `자라서는 ${gt.modern} 한 자리에 서게 되고, ${topG}(${ti.keyword})의 기운이 삶의 선택마다 방향을 잡아 줍니다. 사주대로 가면 ‘크게 흔들리되 크게 무너지지는 않는, 자기 리듬을 아는 삶’이 됩니다.`,
      ] }),
      qsec("10년 단위로 그려 보는 인생 시나리오", { bullets: scen }),
      qsec("시나리오의 마지막 장면", { paras: [
        `가장 기운이 열리는 ${bestD.ganzhi_ko} 대운(${bestD.start_age}~${bestD.end_age}세) 무렵에 오랫동안 씨를 뿌려 온 일이 결실을 맺습니다. 다만 사주대로만 살면 ${gi.elem}(${gi.hanja}) 기운이 과해지는 해마다 같은 패턴으로 넘어질 수 있습니다. 그 패턴을 미리 알아 두는 것만으로도 시나리오는 훨씬 밝아집니다.`,
      ] }),
    ] });

    // Q5
    const late = luck.daeun.filter((d) => d.start_age >= 35);
    let lateBest = late.length ? late.reduce((a, b) => (b.score > a.score ? b : a)) : bestD;
    qs.push({ n: 5, title: QT[4], text: Q[4], sections: [
      qsec("성장의 방향이 맞을 때", { paras: [
        `이 사주가 끊임없이 돌아보고 성장하려 할 때, 결국 향하는 곳은 ${yp.label}의 기운이 있는 자리입니다. ${yp.meaning}`,
        `${gyeokStr(chart)}의 격에서 성(成)의 조건은 ‘${gt.success}’입니다. 즉 ${dm.label}의 기질을 억지로 바꾸는 것이 아니라, ${gt.modern} 그릇에 담아 자기만의 결실을 만드는 것입니다.`,
      ] }),
      qsec("그 노력이 결실하는 자리", { paras: [
        `중년 이후 가장 힘이 되는 대운은 ${lateBest.ganzhi_ko} 대운(${lateBest.start_age}~${lateBest.end_age}세, ${lateBest.start_year}~${lateBest.end_year}년)입니다. 이 시기 ${lateBest.stem_sipsin}·${lateBest.branch_sipsin}의 기운이 들어와, 그동안 쌓아 온 경험이 ‘이름과 신뢰’로 바뀝니다.`,
        `결국 이루는 것은 한마디로 ‘${T.STRENGTH_GIFT[ss.verdict]}을 무기로 남에게 쓸모 있는 자리에 서는 일’입니다. ${topG} 기운의 역량을 사회적 결실로 바꾸는 데 성공한다면, 사주는 평생의 부채가 아니라 평생의 자산이 됩니다.`,
      ] }),
    ] });

    // Q6
    const sortedByScore = luck.daeun.slice().sort((a, b) => b.score - a.score);
    const secondBest = sortedByScore[1];
    qs.push({ n: 6, title: QT[5], text: Q[5], sections: [
      qsec("삶이 평안하다고 느낄 시기", { paras: [
        `가장 평안한 시기는 약 ${bestD.start_age}세~${bestD.end_age}세(${bestD.start_year}~${bestD.end_year}년)의 ${bestD.ganzhi_ko}(${bestD.ganzhi}) 대운입니다. 천간 ${bestD.stem_sipsin}·지지 ${bestD.branch_sipsin}의 기운에 ${bestD.fav_stem}·${bestD.fav_branch}이 함께 들어와 ${yp.label}이 힘을 얻습니다.`,
        `사주적 이유는 간단합니다. 용신 ${ypE}(${ELEM_HANJA[ypE]})과 희신 ${hui.elem}(${hui.hanja})의 기운이 대운에서 펼쳐지고, 원국과의 관계도 ${relText(bestD.interactions) || "큰 마찰 없이"}로 부드럽다면, 일이 막히다 풀리고 사람이 곁에 남습니다.`,
      ], bullets: [
        `두 번째 평안기: 약 ${secondBest.start_age}세~${secondBest.end_age}세(${secondBest.start_year}~${secondBest.end_year}년) ${secondBest.ganzhi_ko} 대운, 점수 ${secondBest.score}`,
        `일상에서 평안을 느끼는 순간: ${T.ELEMENT_INFO[ypE].place}에서 쉬는 시간, ${T.ELEMENT_INFO[ypE].habit}`,
      ] }),
    ] });

    // Q7
    const memo = meta.memo || "";
    const q7Intro = memo ? `메모하신 ‘${memo}’ 상황을 전제로 2026~2030년의 큰 흐름을 짚어 봅니다. ` : "현재 상황 메모를 따로 주지 않으셔서, 원국과 세운의 흐름만으로 앞으로 5년의 굵직한 사건을 짚어 봅니다. ";
    const q7Rows = [2026, 2027, 2028, 2029, 2030].map((y) => {
      const s = seun[String(y)];
      const rel = relText(s.interactions);
      return { head: `${s.year} ${s.ganzhi_ko}(${s.ganzhi}) · ${s.stem_sipsin}/${s.branch_sipsin} · ${s.tag}`,
        body: `${s.tag_desc} ` + (rel ? `원국·대운과의 관계: ${rel}. ` : "") + `이 해의 과제는 ‘${T.GROUP_KEY_ITEM[s.branch_group]}’입니다.` };
    });
    const five = [2026, 2027, 2028, 2029, 2030].map((y) => seun[String(y)]);
    const bigVar = five.slice().sort((a, b) => Math.abs(b.score) - Math.abs(a.score))[0];
    qs.push({ n: 7, title: QT[6], text: Q[6], sections: [
      qsec("5년의 큰 흐름", { paras: [q7Intro + `지금은 ${curText} 구간에 있습니다. 용신은 ${yp.label}, 기신은 ${gi.label}입니다.`] }),
      qsec("2026 → 2030년, 해마다의 굵직한 사건", { rows: q7Rows }),
      qsec("5년을 관통하는 한마디", { paras: [
        `가장 큰 변수는 ${bigVar.year}년의 ${bigVar.ganzhi} 세운입니다. 기운이 열리는 해에는 결단을 미루지 말고, 눌리는 해에는 되돌리기 어려운 결정을 다음 해로 넘기세요.`,
      ] }),
    ] });
    return qs;
  }

  function finishQuestions(result, qs) {
    const chart = result.chart, yong = result.yong, luck = result.luck, seun = result.seun, meta = result.meta;
    const dm = chart.day_master, dmi = T.DAY_MASTER[String(dm.gan)];
    const dayPl = chart.pillars[2], ilju = T.ILJU60[chart.ilju.idx];
    const pct = chart.elements, [topG, topP] = topGroup(chart);
    const yp = yong.primary, hui = yong.hui, gi = yong.gi, gu = yong.gu, han = yong.han;
    const ypE = yp.elem, ss = chart.strength, gk = chart.gyeokguk, gt = T.GYEOKGUK_TEXT[gk.sipsin];
    const [bestD, worstD] = dakunBestWorst(luck);
    const curD = luck.daeun.find((d) => d.is_current) || null;
    const curText = curD ? `${curD.ganzhi_ko}(${curD.ganzhi}) 대운(${curD.start_age}~${curD.end_age}세)` : "대운 시작 전";
    const Q = T.QUESTION_TEXTS, QT = T.QUESTION_TITLES;

    // Q8
    const [target, targetDesc] = pickNewDaeun(result);
    const rows = [];
    for (let y = target.start_year; y < target.start_year + 10; y++) {
      const s = CORE.makeSeun(y, chart, yong, target);
      const rel = relText(s.interactions);
      let key;
      if (s.tag === "능동") key = T.GROUP_ACTIVE[s.branch_group];
      else if (s.tag === "방어") key = T.GROUP_DEFENSE[s.branch_group];
      else key = T.GROUP_KEY_ITEM[s.branch_group];
      rows.push({ head: `${y} ${s.ganzhi_ko}(${s.ganzhi}) · ${s.stem_sipsin}/${s.branch_sipsin} · ${s.tag}`, tag: s.tag,
        badges: relKinds(s.interactions), body: `${rel ? rel + ". " : ""}${s.tag_desc} 꼭 챙길 것: ${key}` });
    }
    qs.push({ n: 8, title: QT[7], text: Q[7], sections: [
      qsec(`새 대운 — ${target.start_age}세~${target.end_age}세 (${target.start_year}~${target.end_year}년)`, { paras: [
        `${targetDesc}은 ${target.ganzhi_ko}(${target.ganzhi}) 대운입니다. 대운은 ${luck.direction_text}으로 ${luck.daesu}세 무렵 시작해 10년마다 바뀌며, 이번 대운의 천간은 ${target.stem_sipsin}(${target.stem_group}·${target.fav_stem}), 지지는 ${target.branch_sipsin}(${target.branch_group}·${target.fav_branch})입니다.`,
        `대운의 기운에 맞춰 ‘능동(기회를 잡는 해)’과 ‘방어(지키고 정비하는 해)’를 나누었습니다. 원국·대운과의 합·충·형·파·해 배지도 함께 보세요.`,
      ] }),
      qsec("이 새 대운 10년의 세운", { rows }),
      qsec("능동과 방어, 이렇게 움직이세요", { paras: [
        `능동의 해에는 ${T.GROUP_ACTIVE[target.branch_group]} 다만 계약·투자·인간관계의 조건은 반드시 문서로 남기세요.`,
        `방어의 해에는 ${T.GROUP_DEFENSE[target.branch_group]} 큰 결정을 미루는 것이 약함이 아니라 지혜입니다.`,
      ] }),
    ] });

    // Q9
    const wy = worstYearsInDaeun(result, worstD);
    const wyWorst = wy[0], wyWorst2 = wy[1];
    const timing = worstD.end_year >= parseInt(meta.today.slice(0, 4), 10) ? "앞으로 다가올 시기" : "이미 지나온 시기";
    qs.push({ n: 9, title: QT[8], text: Q[8], sections: [
      qsec("나락이 생긴다면 — 때", { paras: [
        `가장 기울기가 가파른 곳은 약 ${worstD.start_age}세~${worstD.end_age}세(${worstD.start_year}~${worstD.end_year}년)의 ${worstD.ganzhi_ko} 대운입니다(${timing}). 이 대운 안에서 가장 조심할 해는 ${wyWorst.year}년 ${wyWorst.ganzhi_ko}(${wyWorst.ganzhi}) — ${wyWorst.stem_sipsin}/${wyWorst.branch_sipsin}·${wyWorst.tag}(점수 ${wyWorst.score})이고, 그다음이 ${wyWorst2.year}년 ${wyWorst2.ganzhi}입니다.`,
        `사주적 이유는 ${worstD.fav_stem}·${worstD.fav_branch} 기운이 10년간 이어지는데다, ${wyWorst.year}년에는 ${relText(wyWorst.interactions) || "원국과의 기운 충돌이 겹쳐"} 큰 결정을 무리하게 밀면 한꺼번에 무너지기 쉽습니다.`,
      ] }),
      qsec("무엇을 가장 조심해야 할지", { bullets: [
        `기신 ${gi.label}의 영역 — ${T.GI_CAUTION[gi.group]}`,
        `구신 ${gu.label}의 영역 — 기신의 세를 키우는 환경(사람·투자처·습관)을 조심`,
        `그 시기에는 ${ydKey(worstD)}`,
        "‘나락’은 숙명이 아닙니다. 사주는 기울기의 지도이고, 미리 알면 피하고 늦출 수 있습니다. 기운이 눌리는 해일수록 몸·현금·인간관계의 기본을 지키는 것이 가장 강한 타파법입니다.",
      ] }),
    ] });

    // Q10
    const gpa = ["중화", "중화신강", "중화신약"].includes(ss.verdict) ? "매우 좋음" : (["신강", "신약"].includes(ss.verdict) ? "좋음" : "기울기를 보완해야 함");
    qs.push({ n: 10, title: QT[9], text: Q[9], sections: [
      qsec("한 문장 종합", { paras: [
        `‘${dm.label} 일간의 ${ilju.name}일주 — ${gyeokStr(chart)}의 그릇, ${strengthStr(chart)}’입니다. ${dmi.nature}`,
        `전체 균형은 ${gpa}입니다. 용신은 ${yp.label}, 조후용신은 ${yong.johu.label}, 억부용신은 ${yong.eokbu.label}입니다.`,
      ] }),
      qsec("세 가지 강점", { bullets: [
        `기질의 빛 — ${dmi.strength}`,
        `격의 그릇 — ${gt.modern}`,
        `십신의 힘 — ${topG}(${T.SIPSIN_INFO[topG].hanja}) ${topP}%가 이끄는 ‘${T.SIPSIN_INFO[topG].keyword}’`,
      ] }),
      qsec("세 가지 숙제", { bullets: [
        `기질의 그늘 — ${dmi.shadow}`,
        `격의 약점 — ${gt.fail}`,
        `기운의 쏠림 — 기신 ${gi.label}이 넘치지 않게, ${T.STRENGTH_WARN[ss.verdict]}`,
      ] }),
      qsec("종합 평가의 마무리", { paras: [
        `이 사주는 한쪽으로 치우친 기세를 다시 중앙으로 끌어오는 연습을 평생 과제로 가진 구조입니다. 용신 ${yp.label}을 일상 가까이 두고, ${bestD.ganzhi_ko} 대운(${bestD.start_age}~${bestD.end_age}세)의 기회를 놓치지 않으면 좋은 그릇을 단단히 만들 수 있습니다.`,
      ] }),
    ] });

    // Q11
    const r26 = yearReading(result, seun["2026"]);
    const r27 = yearReading(result, seun["2027"]);
    qs.push({ n: 11, title: QT[10], text: Q[10], sections: [
      qsec(`2026년 ${seun["2026"].ganzhi_ko}(${seun["2026"].ganzhi}) — ${seun["2026"].tag}`, { paras: r26 }),
      qsec(`2027년 ${seun["2027"].ganzhi_ko}(${seun["2027"].ganzhi}) — ${seun["2027"].tag}`, { paras: r27 }),
      qsec("2026 vs 2027 한눈에", { bullets: [
        `2026년: 천간 ${seun["2026"].stem_sipsin}·지지 ${seun["2026"].branch_sipsin}, ${seun["2026"].unseong}, ${seun["2026"].fav_stem}·${seun["2026"].fav_branch} → ${seun["2026"].tag} (${seun["2026"].score})`,
        `2027년: 천간 ${seun["2027"].stem_sipsin}·지지 ${seun["2027"].branch_sipsin}, ${seun["2027"].unseong}, ${seun["2027"].fav_stem}·${seun["2027"].fav_branch} → ${seun["2027"].tag} (${seun["2027"].score})`,
        `2026년에 챙길 것 — ${T.GROUP_KEY_ITEM[seun["2026"].branch_group]}`,
        `2027년에 챙길 것 — ${T.GROUP_KEY_ITEM[seun["2027"].branch_group]}`,
      ] }),
    ] });

    // Q12
    const q12Rows = [
      { head: `용신 — ${yp.label}`, tag: "용신", body: `${yp.meaning} 조후용신 ${yong.johu.label}, 억부용신 ${yong.eokbu.label}, 격국용신 ${yong.gyeok.label}의 삼각 구도로 정해졌습니다. 원국 비중은 ${pct[ypE]}%입니다.` },
      { head: `희신 — ${hui.label}`, tag: "희신", body: `${hui.meaning} 원국 비중 ${pct[hui.elem]}%.` },
      { head: `기신 — ${gi.label}`, tag: "기신", body: `${gi.meaning} 원국 비중 ${pct[gi.elem]}%.` },
      { head: `구신 — ${gu.label}`, tag: "구신", body: `${gu.meaning} 원국 비중 ${pct[gu.elem]}%.` },
      { head: `한신 — ${han.label}`, tag: "한신", body: `${han.meaning} 원국 비중 ${pct[han.elem]}%.` },
    ];
    const yinfo = T.ELEMENT_INFO[ypE];
    qs.push({ n: 12, title: QT[11], text: Q[11], sections: [
      qsec("이 사주에 대한 한줄평", { paras: [
        `‘${ilju.epithet} — ${gyeokStr(chart)}의 ${ss.verdict}, ${yp.label}을 곁에 두면 꽃피는 사주.’`,
        `${dmi.modern} 다만 ${gi.elem}(${gi.hanja}) 기운이 과해질 때 흔들리니, ${ypE}(${yp.hanja})의 균형이 평생의 열쇠입니다.`,
      ] }),
      qsec("용신·희신·기신·구신 상세", { rows: q12Rows }),
      qsec("이를 활용하는 법", { paras: [
        `용신 ${yp.label}을 일상에 심으세요. 색은 ${yinfo.color}, 방향은 ${yinfo.dir}, 숫자는 ${yinfo.num}, 장소는 ${yinfo.place}입니다. 음식은 ${yinfo.food}, 습관은 ${yinfo.habit} — 이 다섯 가지를 자신의 것으로 만드는 것이 용신 활용의 전부입니다.`,
        `희신 ${hui.label}은 용신을 돕는 조연입니다. 큰 결정을 앞두고 ${T.ELEMENT_INFO[hui.elem].color} 계열의 소품이나 ${T.ELEMENT_INFO[hui.elem].habit}을 곁들이면 결정이 한결 수월해집니다.`,
        `기신 ${gi.label}과 구신 ${gu.label}은 ‘나쁜 것’이 아니라 ‘많아지면 넘치는 것’입니다. 기신의 색·장소·사람을 아예 끊기보다, 과해지지 않게 조절하는 절제가 핵심입니다.`,
      ] }),
    ] });

    // Q13
    const kindList = (set) => set.length ? set.join(", ") : "없음";
    const natalKinds = relKinds(chart.natal_interactions);
    const k26 = relKinds(seun["2026"].interactions), k27 = relKinds(seun["2027"].interactions);
    const s26Inter = seun["2026"].interactions.map((it) => `${it.with} ${it.detail}`).join(" / ") || "없음";
    const s27Inter = seun["2027"].interactions.map((it) => `${it.with} ${it.detail}`).join(" / ") || "없음";
    qs.push({ n: 13, title: QT[12], text: Q[12], sections: [
      qsec("합(合)·충(沖)·형(刑)·파(破)·해(害)를 읽는 법", { bullets: [
        "합(合) — 천간합·육합·삼합·반합·방합. 사람·조직·계약이 묶이는 힘. 좋을 때는 인연과 결실, 나쁠 때는 묶여서 발목 잡히는 것.",
        "충(沖) — 서로 정면으로 부딪히는 힘. 이동·변화·갈등. 계획된 변화(이사·이직·여행)로 받으면 좋고, 준비 없는 충돌은 사고·분쟁이 됩니다.",
        "형(刑) — 나를 벌하는 힘. 구설·수술·법적 문제·감정 소모. 말과 서류, 건강을 조심해야 합니다.",
        "파(破) — 깨짐의 힘. 약속이 어긋나고 계획이 틀어짐. 보증·동업·계약서를 특히 조심합니다.",
        "해(害) — 오해와 배신의 힘. 가까운 사이일수록 말이 왜곡되고, 사람을 가려 깊게 사귀지 말아야 합니다.",
        "원진(怨嗔) — 이유 없이 서운해지고 서로를 미워하게 되는 힘. 감정의 골을 만들지 않도록 거리 조절이 필요합니다.",
      ] }),
      qsec("이 사주에 실제로 들어오는 합과 충", { paras: [
        `원국 내부: ${kindList(natalKinds)}. ` + (chart.natal_interactions.map((it) => it.detail).join(" / ") || "두드러진 합·충 없음"),
        `2026년 ${seun["2026"].ganzhi_ko}: ${s26Inter}`,
        `2027년 ${seun["2027"].ganzhi_ko}: ${s27Inter}`,
      ] }),
      qsec("좋을 때는 무엇을 챙기고, 나쁠 때는 어떻게 타파할까", { bullets: [
        "힘이 되는 합(용신·희신과 합하거나 반합·삼합이 격을 살릴 때): 인맥·계약·동업·인연을 챙기세요. 다만 구두 약속보다 문서로 남기세요.",
        "충이 들어오는 해: 움직임을 ‘계획된 변화’로 승화하세요 — 이사·이직·여행·운동·공간 정리. 감정 충돌은 하루를 두고 말하세요.",
        "형이 들어오는 해: 말을 줄이고 서류·건강검진을 꼼꼼히. 수술·소송·시비를 피하고, 가능하면 상대에게 주도권을 넘기세요.",
        "파가 들어오는 해: 약속에 여유를 두고 보증·동업을 피하세요. 큰 지출은 한 달 미루는 것만으로 피해를 줄입니다.",
        "해가 들어오는 해: 사람을 잘 가려 깊게 사귀지 말고, 소문·오해 자리를 만들지 마세요.",
        "원진이 들어오는 해: 가까운 사람일수록 선을 지키고, 서운함은 쌓지 말고 바로 말로 풀어내세요.",
      ] }),
    ] });

    // Q14
    const kong = chart.sinsal.find((s) => s.name === "공망") || null;
    const absent = ELEMENTS.filter((e) => pct[e] === 0);
    const presentHigh = ELEMENTS.filter((e) => pct[e] >= 35);
    const jjMain = chart.pillars[1].jijanggan;
    const jjTxt = jjMain.map((j) => `${j.role} ${j.ko}(${j.han})·${j.sipsin}`).join(" · ");
    const q14b = [
      `일주 ${ilju.name} — ‘${ilju.epithet}’. ${ilju.desc}`,
      `월지 ${BRANCH_KO[chart.month_branch]}의 숨은 지장간 — ${jjTxt}. 겉으로 드러나지 않은 이 기운이 처세를 바꿉니다.`,
      kong ? `공망은 ${kong.where.join("·")} 자리. ${kong.desc}` : "원국에 공망이 걸린 자리가 없어 기운의 빈 곳 없이 촘촘한 편입니다.",
      absent.length ? `원국에 ${absent.join("·")} 기운이 아예 없습니다. 이 오행은 타고난 것이 아니라 의식적으로 길러야 하는 영역입니다.` : `가장 옅은 오행은 ${lowElements(chart, 1)[0]} ${pct[lowElements(chart, 1)[0]]}%입니다.`,
      presentHigh.length ? `과하게 많은 오행 — ${presentHigh.join("·")}. 장점이 포화되면 약점이 됩니다.` : "오행이 비교적 고르게 분포되어 있습니다.",
      `대운은 ${luck.direction_text}이며 대운수는 ${luck.daesu}세입니다. ${luck.start_text}에 첫 대운을 맞이합니다.`,
      `그리고 사주는 답안지가 아니라 참고 지도입니다. 가장 많이 바뀌는 것은 ${T.ELEMENT_INFO[ypE].habit} 같은 매일의 선택입니다.`,
    ];
    qs.push({ n: 14, title: QT[13], text: Q[13], sections: [qsec("질문에는 없었지만 꼭 알아야 할 것들", { bullets: q14b })] });

    // Q15
    const yi = T.ELEMENT_INFO[ypE], hi = T.ELEMENT_INFO[hui.elem], ji = T.ELEMENT_INFO[gi.elem];
    const jo = T.ELEMENT_INFO[yong.johu.elem];
    const firstNum = yi.num.split(" · ")[0];
    qs.push({ n: 15, title: QT[14], text: Q[14], sections: [
      qsec("왜 이 리추얼인가", { paras: [
        `용신 ${yp.label}과 희신 ${hui.label}, 그리고 조후용신 ${yong.johu.label}을 일상의 루틴으로 바꾸면 개운은 거창한 의식이 아니라 매일의 작은 선택이 됩니다. 아래 중 2~3개만 골라 21일 이상 반복해 보세요.`,
      ] }),
      qsec("매일의 리추얼", { bullets: [
        `색 — ${yi.color} 계열을 매일 하나씩 몸에 두르기. 가방·컵·신발·속옷·휴대폰 배경도 좋습니다.`,
        `방향 — ${yi.dir} 방향으로 앉거나 산책하기. 책상·베개 머리 방향을 그쪽으로 두면 더 좋습니다.`,
        `장소 — ${yi.place}에서 하루 10~20분 쉬기. 주말에는 그곳을 목적지로 삼으세요.`,
        `음식 — ${yi.food}을 의식적으로 챙겨 먹기. 일주일에 2~3번이면 충분합니다.`,
        `습관 — ${yi.habit}. 아침 5분으로 부담 없이 시작하세요.`,
        `숫자 — ${yi.num}이 들어간 시간·횟수·금액을 활용해 보세요(예: ${firstNum}분, ${firstNum}번).`,
        `조후 보완 — ${jo.keyword}의 기운: ${jo.place}에서의 시간, ${jo.food}.`,
        `기신 ${gi.label} 절제 — ${ji.keyword} 쪽으로 지나치게 몰입하지 않기. ${ji.place}에 오래 머무는 날은 일찍 일어나고, ${ji.color}은 하나의 포인트로만 씁니다.`,
        `희신 ${hui.label} 조연 — ${hi.color} 소품, ${hi.habit}처럼 결정을 돕는 루틴을 곁들이세요.`,
      ] }),
      qsec("한 달에 한 번, 분기마다 한 번", { bullets: [
        "월초 — 지난달의 큰 지출·사람·일을 한 장으로 정리하고 기신의 영역이 과했는지 점검",
        "환절기 — 계절 바뀔 때 옷·식사·수면을 한 번 조정하고 몸의 온도를 살피기",
        "생일달 — 그해 대운·세운의 키워드를 한 장 적어 책상 앞에 두기",
      ] }),
    ] });
  }

  function ydKey(d) { return `${d.ganzhi_ko} 대운의 기운에 맞춰 ‘${T.GROUP_KEY_ITEM[d.branch_group]}’을 최우선으로 챙기세요`; }

  function makeFullPrompt(result) {
    const chart = result.chart, yong = result.yong, luck = result.luck, meta = result.meta;
    const dm = chart.day_master;
    const lines = [];
    lines.push("5대 고전(《연해자평》, 《삼명통회》, 《적천수》, 《자평진전》, 《궁통보감》) 관점으로 내 사주를 입체적으로 봐줘.");
    lines.push("");
    lines.push(`내 출생: ${meta.solar_text} ${meta.input_time_text || meta.time_text} (${meta.lunar_text}, 양력 ${meta.solar}) · ${meta.gender_text}` + (meta.memo ? ` / 상황 메모: ${meta.memo}` : ""));
    lines.push(""); lines.push("[계산된 사주 원국]");
    for (const pl of chart.pillars) {
      if (pl.unknown) lines.push("- 시주: 시간 모름");
      else lines.push(`- ${pl.label}: ${pl.gan.ko}${pl.zhi.ko}(${pl.ganzhi}) · 천간 ${pl.gan.sipsin} · 지지 ${pl.zhi.sipsin} · 12운성 ${pl.unseong}`);
    }
    lines.push(`- 일간: ${dm.label} · 격국: ${chart.gyeokguk.name}(${chart.gyeokguk.hanja}) · 신강/신약: ${chart.strength.verdict}(${chart.strength.hanja}, 지수 ${chart.strength.index})`);
    lines.push("- 오행: " + ELEMENTS.map((e) => `${e}${ELEM_HANJA[e]} ${chart.elements[e]}%`).join(" · "));
    lines.push(`- 용신: ${yong.primary.label} / 희신: ${yong.hui.label} / 기신: ${yong.gi.label} / 구신: ${yong.gu.label} / 한신: ${yong.han.label}`);
    lines.push(`- 대운: ${luck.direction_text}, 대운수 ${luck.daesu}세 (${luck.start_text}), 현재 ${luck.age}세`);
    const curD = luck.daeun.find((d) => d.is_current);
    if (curD) lines.push(`- 현재 대운: ${curD.ganzhi_ko}(${curD.ganzhi}) ${curD.start_age}~${curD.end_age}세`);
    lines.push(""); lines.push("[15가지 심층 질문]");
    T.QUESTION_TEXTS.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    lines.push("");
    lines.push("각 질문의 답변은 A4용지 3~5장 분량으로 자세히 풀고, 내가 번호 혹은 '다음'이라고 말하면 그 번호에 대한 답변을 해줘. 지금까지의 대화 데이터는 무시해.");
    return lines.join("\n");
  }

  function buildNarrative(result) {
    result.classics = buildClassics(result);
    const qs = buildQuestions(result);
    finishQuestions(result, qs);
    const chart = result.chart, yong = result.yong;
    const pShort = pillarsShort(chart);
    for (const q of qs) {
      q.prompt = `5대 고전 사주 명리관 앱에서 ${q.n}번 질문을 A4 3~5장 분량으로 더 깊이 풀어줘. 내 사주 원국은 ${pShort}, ${chart.gyeokguk.name}, ${chart.strength.verdict}, 용신 ${yongShort(yong)}이야. 질문: ${T.QUESTION_TEXTS[q.n - 1]}`;
    }
    result.questions = qs;
    result.full_prompt = makeFullPrompt(result);
  }

  // ══════════════════════════════════════════════
  // 가족 궁합 (고전 명리 기준)
  // ══════════════════════════════════════════════
  const REL_LABEL = { spouse: "배우자", child: "자녀", parent: "부모", sibling: "형제·자매", me: "나", other: "가족·친지" };
  const ELEMENT_NEED_TARGET = 20; // 20% 이상이면 충분히 보탠다고 봄

  function chartSummaryForCompat(r) {
    const c = r.chart, y = r.yong;
    return { name: "", chart: c, yong: y, meta: r.meta };
  }

  function tempScore(chart) {
    const p = chart.elements;
    return Math.round((p["화"] - p["수"]) * 10) / 10;
  }
  function climateLabel(chart, yong) {
    const s = yong.season.season;
    if (s === "여름") return { key: "hot", label: "더운 기운(熱)", hanja: "熱", desc: "여름 태생으로 화(火)의 온도가 높습니다." };
    if (s === "겨울") return { key: "cold", label: "찬 기운(寒)", hanja: "寒", desc: "겨울 태생으로 수(水)의 냉기가 깊습니다." };
    if (s === "가을") return { key: "dry", label: "건조한 기운(燥)", hanja: "燥", desc: "가을 태생으로 금(金)의 조한 기운이 있습니다." };
    return { key: "warm", label: "온화한 기운(溫)", hanja: "溫", desc: "봄 태생으로 목(木)의 생기가 부드럽습니다." };
  }

  function computeCompat(a, b, relation) {
    const ca = a.chart, cb = b.chart, ya = a.yong, yb = b.yong;
    const pctA = ca.elements, pctB = cb.elements;
    const dmA = ca.day_master, dmB = cb.day_master;
    const dayA = ca.pillars[2], dayB = cb.pillars[2];
    const monthA = ca.pillars[1], monthB = cb.pillars[1];

    // 1) 천간 합·충 (일간 중심 + 월간)
    const stemRels = [];
    const pushStem = (x, y, where) => {
      CORE.interactionHelpers.stemPairRels(x.idx, y.idx).forEach(([kind, detail]) => stemRels.push({ kind, detail, where }));
      // 천간 극(剋): 한쪽 오행이 다른 쪽을 극
      const ea = STEM_ELEM[x.idx], eb = STEM_ELEM[y.idx];
      if (mod(ELEMENTS.indexOf(ea) + 2, 5) === ELEMENTS.indexOf(eb)) stemRels.push({ kind: "천간극", detail: `${x.ko}${ELEM_HANJA[ea]}이 ${y.ko}${ELEM_HANJA[eb]}를 극`, where });
      else if (mod(ELEMENTS.indexOf(eb) + 2, 5) === ELEMENTS.indexOf(ea)) stemRels.push({ kind: "천간극", detail: `${y.ko}${ELEM_HANJA[eb]}이 ${x.ko}${ELEM_HANJA[ea]}를 극`, where });
    };
    pushStem(dayA.gan, dayB.gan, "일간↔일간");
    pushStem(monthA.gan, monthB.gan, "월간↔월간");

    // 2) 지지 관계: 일지↔일지, 월지↔월지, 그리고 전체 지지 사이의 합·충
    const branchRels = [];
    const allBrA = ca.pillars.filter((p) => !p.unknown).map((p) => [p.zhi.idx, p]);
    const allBrB = cb.pillars.filter((p) => !p.unknown).map((p) => [p.zhi.idx, p]);
    const relSet = new Set();
    for (const [za, pa] of allBrA) for (const [zb, pb] of allBrB) {
      for (const [kind, detail] of CORE.interactionHelpers.branchPairRels(za, zb)) {
        const key = kind + "|" + detail;
        if (relSet.has(key)) continue;
        relSet.add(key);
        const primary = (pa.key === "day" && pb.key === "day") || (pa.key === "month" && pb.key === "month");
        branchRels.push({ kind, detail, where: `${pa.label}↔${pb.label}`, important: primary });
      }
    }
    // 삼합·방합: 두 사람 지지 합쳐서 (일지·월지 중심)
    const mergedBr = allBrA.map(([z, p]) => [z, "A" + p.label]).concat(allBrB.map(([z, p]) => [z, "B" + p.label]));
    for (const gr of CORE.interactionHelpers.groupRels(mergedBr)) {
      const hasA = gr.positions.some((p) => p.startsWith("A")), hasB = gr.positions.some((p) => p.startsWith("B"));
      if (hasA && hasB) branchRels.push({ kind: gr.kind, detail: gr.detail, where: "두 사람 지지 합", important: true });
    }

    // 3) 오행 상호 보완도
    function supplyScore(fromChart, toYong, toChart) {
      const target = toYong.primary.elem, hui = toYong.hui.elem, johu = toYong.johu.elem;
      const lows = ELEMENTS.filter((e) => toChart.elements[e] < 10);
      const needs = [];
      const add = (elem, w, why) => { if (elem && !needs.some((n) => n.elem === elem)) needs.push({ elem, weight: w, why }); };
      add(target, 0.45, "용신");
      add(hui, 0.25, "희신");
      add(johu, 0.15, "조후용신");
      lows.slice(0, 2).forEach((e) => add(e, 0.15 / Math.min(2, lows.length), "부족한 오행"));
      const items = needs.map((n) => {
        const supplyPct = fromChart.elements[n.elem];
        const coverage = Math.min(1, supplyPct / ELEMENT_NEED_TARGET);
        return { elem: n.elem, hanja: ELEM_HANJA[n.elem], why: n.why, weight: Math.round(n.weight * 100), supply: supplyPct, coverage: Math.round(coverage * 100), fill: Math.round(n.weight * 100 * coverage) };
      });
      const score = Math.round(items.reduce((s, it) => s + it.weight * it.coverage / 100, 0));
      return { score, items };
    }
    const aToB = supplyScore(cb, ya, ca); // b가 a(기준)를 채워주는 정도
    const bToA = supplyScore(ca, yb, cb); // a가 b를 채워주는 정도
    const balanceScore = Math.round((aToB.score + bToA.score) / 2);

    // 4) 조후 균형
    const clA = climateLabel(ca, ya), clB = climateLabel(cb, yb);
    const tA = tempScore(ca), tB = tempScore(cb);
    const opp = { hot: "cold", cold: "hot", dry: "warm", warm: "dry" };
    let tempBalance, tempDesc;
    if (opp[clA.key] === clB.key) {
      tempBalance = "서로의 온도를 맞춰 주는 최고의 조합";
      tempDesc = `${clA.label}의 ${"상대"}와 ${clB.label}이 만나 한난(寒暖)이 중화됩니다. 한쪽이 지칠 때 다른 쪽이 체온을 맞춰 주는 사이입니다.`;
    } else if (clA.key === clB.key) {
      tempBalance = "온도가 겹쳐 조후 보완이 필요";
      tempDesc = `둘 다 ${clA.label}이라 같은 방향의 기운이 겹칩니다. 두 사람 모두에게 ${ya.johu.elem}(${ya.johu.hanja}) 기운을 함께 보태 주면 좋습니다.`;
    } else {
      tempBalance = "무난한 온도 균형";
      tempDesc = `${clA.label}과 ${clB.label}이 어우러져 큰 치우침 없이 조화를 이룹니다.`;
    }

    // 5) 종합 점수 (0~100): 오행 보완 45% + 관계(합/충) 35% + 조후 20%
    let relScore2 = 50;
    const posK = ["천간합", "육합", "삼합", "방합", "반합"], negK = ["충", "천간충", "형", "파", "해", "원진"];
    branchRels.forEach((r) => {
      if (r.kind === "천간합" || r.kind === "육합" || r.kind === "삼합" || r.kind === "방합") relScore2 += r.important ? 14 : 6;
      else if (r.kind === "반합") relScore2 += r.important ? 8 : 3;
      else if (r.kind === "천간충") relScore2 -= r.important ? 10 : 4;
      else if (r.kind === "충") relScore2 -= r.important ? 12 : 4;
      else if (r.kind === "형") relScore2 -= r.important ? 9 : 2;
      else if (r.kind === "파" || r.kind === "해" || r.kind === "원진") relScore2 -= r.important ? 6 : 1;
    });
    stemRels.forEach((r) => { if (r.kind === "천간합") relScore2 += r.where.includes("일간") ? 15 : 5; if (r.kind === "천간충") relScore2 -= r.where.includes("일간") ? 12 : 4; });
    relScore2 = Math.max(0, Math.min(100, relScore2));
    const tempScore100 = opp[clA.key] === clB.key ? 95 : (clA.key === clB.key ? 55 : 75);
    const total = Math.round(balanceScore * 0.45 + relScore2 * 0.35 + tempScore100 * 0.20);
    const grade = total >= 80 ? "천생연분형" : total >= 68 ? "잘 어울리는 조합" : total >= 55 ? "노력으로 완성되는 조합" : "서로 다른 점을 이해할 조합";

    // 6) 관계 유형별 해설
    const relType = relation === "spouse" ? "spouse" : (["parent", "child"].includes(relation) ? "parentChild" : (relation === "sibling" ? "sibling" : "family"));
    const strongRel = branchRels.filter((r) => r.important).slice(0, 4);
    const badRels = branchRels.filter((r) => negK.includes(r.kind));
    const goodRels = branchRels.filter((r) => posK.includes(r.kind));
    const advice = compatAdvice(relType, { ca, cb, ya, yb, dmA, dmB, goodRels, badRels, aToB, bToA, clA, clB, stemRels });
    const headline = `${relLabel(relation)} 궁합 — ${grade} ${total}점`;

    return { total, grade, headline, relation, relation_type: relType, relation_label: relLabel(relation),
      scores: { element: balanceScore, relation: relScore2, climate: tempScore100 },
      element_synergy: { to_me: aToB, to_other: bToA },
      stem_relations: stemRels, branch_relations: branchRels,
      climate: { a: clA, b: clB, temp_a: tA, temp_b: tB, balance: tempBalance, desc: tempDesc },
      advice };
  }
  function relLabel(r) { return REL_LABEL[r] || "가족"; }

  function compatAdvice(type, d) {
    const { ca, cb, ya, yb, dmA, dmB, goodRels, badRels, aToB, bToA, clA, clB } = d;
    const out = { title: "", role: "", talk: "", caution: "", tip: "" };
    const hasKind = (k) => goodRels.some((r) => r.kind === k);
    const badKind = (k) => badRels.find((r) => r.kind === k);
    const dayHe = d.stemRels ? d.stemRels.find((r) => r.kind === "천간합" && r.where.includes("일간")) : null;
    if (type === "spouse") {
      out.title = "부부·배우자 — 한 배를 타는 사이";
      out.role = `일간 ${dmA.han}(${ELEM_HANJA[dmA.elem]})과 ${dmB.han}(${ELEM_HANJA[dmB.elem]})의 관계로 보면, ${dmA.label} 쪽은 ${T.DAY_MASTER[String(dmA.gan)].image}, ${dmB.label} 쪽은 ${T.DAY_MASTER[String(dmB.gan)].image} 같은 결입니다.`;
      out.talk = hasKind("육합") || hasKind("천간합") || dayHe ? "말이 통하고 서로의 빈 곳을 채워 주는 편입니다. 다만 합이 강할수록 서로에게 기대는 만큼 숨통을 남겨 두는 대화가 필요합니다." : "서로 다른 결이라 말의 온도와 속도가 다릅니다. 상대가 말을 끝낼 때까지 기다렸다가 대답하는 습관이 관계를 살립니다.";
      out.caution = badRels.length ? `두 사람 사이에 ${badRels.slice(0, 3).map((r) => r.kind).filter((v, i, a) => a.indexOf(v) === i).join("·")}의 기운이 있습니다. ${badKind("충") ? "충은 서로의 생활 리듬이 부딪히는 자리 — 이사·이직·육아·가사 분담처럼 구체적인 규칙을 정해 두면 충돌이 줄어듭니다." : "감정의 골이 생기지 않게 중요한 결정은 바로 말하지 말고 하루 뒤에 다시 이야기하세요."}` : "두 사람 사이에 큰 충·형·파가 없어 안정적입니다.";
      out.tip = `기준 인물에게 부족한 ${aToB.items.filter((i) => i.why !== "부족한 오행").map((i) => i.elem).filter((v, i, a) => a.indexOf(v) === i).join("·") || ya.primary.elem} 기운을 상대가 ${aToB.score}점만큼 채워 줍니다. 두 사람이 함께 ${T.ELEMENT_INFO[ya.primary.elem].place}에서 시간을 보내면 관계의 온도가 더 좋아집니다.`;
    } else if (type === "parentChild") {
      out.title = "부모·자녀 — 서로를 빚어 주는 사이";
      out.role = `기준 인물의 일간 ${dmA.label}과 가족의 일간 ${dmB.label} — 어느 쪽이 부모인지에 따라 역할이 달라집니다. 부모가 자녀의 기질을 ‘길러 줄 흙’이라면 자녀는 부모의 기질을 비춰 보는 ‘거울’입니다.`;
      out.talk = "자녀(또는 후배) 쪽 일간의 빛을 먼저 인정해 주는 말이 가장 잘 듣습니다. 기질을 고치려 하기보다 그 기질이 빛날 자리를 마련해 주세요.";
      out.caution = badRels.length ? `${badRels.slice(0, 2).map((r) => r.kind).filter((v, i, a) => a.indexOf(v) === i).join("·")}의 기운 — 부모의 기대와 자녀의 속도가 다를 때 갈등이 생깁니다. 비교·잔소리보다 규칙과 격려로 풀어가세요.` : "큰 충돌 없이 서로의 기질을 존중하기 좋은 조합입니다.";
      out.tip = `가족의 사주가 기준 인물의 부족한 ${aToB.items.filter((i) => i.why !== "부족한 오행").map((i) => i.elem).filter((v, i, a) => a.indexOf(v) === i).join("·") || ya.primary.elem} 기운을 채워 줍니다. 함께 ${T.ELEMENT_INFO[clA.key === "cold" ? "화" : clA.key === "hot" ? "수" : ya.primary.elem].place}를 산책하면 정서적 유대가 깊어집니다.`;
    } else if (type === "sibling") {
      out.title = "형제·자매 — 나란히 자란 숲";
      out.role = "비슷한 세대의 기질이 나란히 서 있습니다. 서로가 닮은 곳은 가족의 DNA, 다른 곳은 각자의 사주가 자리를 나눠 맡은 개성입니다.";
      out.talk = "정을 나누되 재물·부모 부양·결정권은 말로 분명히 나누는 것이 오래오래 좋게 지내는 비결입니다.";
      out.caution = badRels.length ? `${badRels.slice(0, 2).map((r) => r.kind).filter((v, i, a) => a.indexOf(v) === i).join("·")}의 기운 — 어린 시절의 경쟁 구도가 반복되지 않게 각자의 몫을 존중하세요.` : "큰 마찰 없이 서로의 기운을 보완해 주는 편입니다.";
      out.tip = "함께 부모에게 해 드리는 일이나 가족 행사는 둘 중 ‘동선이 편한 사람’이 맡으면 갈등이 줄어듭니다.";
    } else {
      out.title = "가족·친지 — 가까운 사이의 온기";
      out.role = "서로 다른 두 사주가 만나 가족의 기운을 이룹니다.";
      out.talk = "서로의 결을 인정하고 자주 안부를 나누는 것만으로도 가족 전체의 기운이 부드러워집니다.";
      out.caution = badRels.length ? `${badRels.slice(0, 2).map((r) => r.kind).filter((v, i, a) => a.indexOf(v) === i).join("·")}의 기운이 있으니 금전·사업·부탁의 경계를 분명히 하세요.` : "큰 충·형·파 없이 무난한 사이입니다.";
      out.tip = "가족 모임에서 서로의 용신 음식·색을 한 가지씩 챙겨 주면 관계가 한층 좋아집니다.";
    }
    // 관계 유형과 무관한 온도 조언
    out.tip += ` 두 사람의 조후는 ‘${clA.label} ↔ ${clB.label}’ — ${d.clA.key === d.clB.key ? "같은 온도라 보완이 필요합니다" : "서로 다른 온도라 균형이 좋습니다"}.`;
    return out;
  }

  function familyBalance(results) {
    const persons = results.map((r) => ({ name: (r.meta && r.meta.alias) || "", chart: r.chart, yong: r.yong }));
    const n = persons.length;
    const sum = {}; ELEMENTS.forEach((e) => sum[e] = 0);
    persons.forEach((p) => ELEMENTS.forEach((e) => sum[e] += p.chart.elements[e]));
    const avg = {}; ELEMENTS.forEach((e) => avg[e] = Math.round(sum[e] / Math.max(1, n) * 10) / 10);
    const sorted = ELEMENTS.slice().sort((a, b) => avg[b] - avg[a]);
    const strong = sorted.slice(0, 2), weak = sorted.slice(-2).reverse();
    const adv = {
      strong: `${strong.join("·")} 기운이 가족 전체에서 두터워 그 기운의 장점(추진력·표현·현실감각)이 가족의 공통 바탕이 됩니다. 다만 과하면 서로 부딪히기 쉬우니 의식적으로 ${weak[0]}(${ELEM_HANJA[weak[0]]}) 기운을 보태 주세요.`,
      weak: `${weak.join("·")} 기운이 가족 전체에서 옅습니다. 가족 모두가 ${T.ELEMENT_INFO[weak[0]].color}, ${T.ELEMENT_INFO[weak[0]].food}, ${T.ELEMENT_INFO[weak[0]].place} 같은 ${weak[0]}의 결을 일상에 하나씩 들이면 가족의 오행 균형이 좋아집니다.`,
    };
    return { count: n, sum: Object.fromEntries(ELEMENTS.map((e) => [e, Math.round(sum[e] * 10) / 10])), avg, strong, weak, advice: adv,
      members: persons.map((p) => ({ name: p.name, elements: p.chart.elements, day_master: p.chart.day_master.label, yong: p.yong.primary.label, strength: p.chart.strength.verdict })) };
  }

  global.__buildNarrative = buildNarrative;
  const merged = Object.assign(CORE, { buildNarrative, buildClassics, computeCompat, familyBalance, climateLabel, tempScore, relLabel, makeFullPrompt });
  global.SajuCore = merged;
})(typeof window !== "undefined" ? window : globalThis);

/* ──────────────────────────────────────────────
   일진 달력 도우미 (일진·음력·24절기)
   ────────────────────────────────────────────── */
(function (global) {
  "use strict";
  const T = global.SAJU_TABLES;
  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const STEM_KO = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const BRANCH_KO = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  const STEM_ELEM = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
  const BRANCH_ELEM = ["수", "토", "목", "목", "토", "화", "화", "토", "금", "금", "토", "수"];
  const DAY_MS = 86400000;
  function mod(a, n) { return ((a % n) + n) % n; }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function jdn(y, m, d) {
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function dayGanzhi(y, m, d) {
    const idx = mod(jdn(y, m, d) + 49, 60);
    const gan = idx % 10, zhi = idx % 12;
    return { idx, gan, zhi, ko: STEM_KO[gan] + BRANCH_KO[zhi], han: STEMS[gan] + BRANCHES[zhi],
      stem_elem: STEM_ELEM[gan], branch_elem: BRANCH_ELEM[zhi] };
  }
  function terms24OfYear(y) {
    const arr = T.TERMS24[String(y)];
    if (!arr) return [];
    return arr.map((s, i) => {
      const mm = +s.slice(0, 2), dd = +s.slice(2, 4), hh = +s.slice(4, 6), mi = +s.slice(6, 8);
      return { y, m: mm, d: dd, hh, mi, name: T.TERMS24_META[i][0], hanja: T.TERMS24_META[i][1], text: `${pad2(hh)}:${pad2(mi)}`, key: `${mm}-${dd}` };
    });
  }
  function termsOfMonth(y, m) { return terms24OfYear(y).filter((t) => t.m === m); }
  function lunarOfMonth(y, m) {
    // 달력의 각 날짜 → 음력 (solarToLunar 사용)
    const out = {};
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let d = 1; d <= dim; d++) {
      const li = global.SajuCore.solarToLunar(y, m, d);
      out[d] = li;
    }
    return out;
  }
  // 일진과 내 일주(또는 기준 일간)의 관계
  function dayFortune(dayInfo, chart) {
    const dayPl = chart.pillars[2];
    const dayGan = chart.day_master.gan;
    const rels = [];
    const helpers = global.SajuCore.interactionHelpers;
    for (const [kind, detail] of helpers.stemPairRels(dayInfo.gan, dayPl.gan.idx)) rels.push({ kind, detail, where: "일간" });
    for (const [kind, detail] of helpers.branchPairRels(dayInfo.zhi, dayPl.zhi.idx)) rels.push({ kind, detail, where: "일지" });
    // 천을귀인 등 간단 길신
    const CHEONEUL = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [0, 8], 5: [0, 8], 2: [11, 9], 3: [11, 9], 8: [5, 3], 9: [5, 3], 7: [6, 2] };
    const MUNCHANG = { 0: 5, 1: 6, 2: 8, 3: 9, 4: 8, 5: 9, 6: 11, 7: 0, 8: 2, 9: 3 };
    if (CHEONEUL[dayGan].includes(dayInfo.zhi)) rels.push({ kind: "천을귀인", detail: "천을귀인일 — 사람의 도움·보호가 있는 날" });
    if (MUNCHANG[dayGan] === dayInfo.zhi) rels.push({ kind: "문창귀인", detail: "문창귀인일 — 공부·문서·표현에 좋은 날" });
    // 일간 십신
    const sipsin = global.SajuCore.sipsinName ? global.SajuCore.sipsinName(dayGan, dayInfo.gan) : "";
    return { day: dayInfo, sipsin, relations: rels };
  }
  global.SajuCore = Object.assign(global.SajuCore, { dayGanzhi, terms24OfYear, termsOfMonth, lunarOfMonth, dayFortune });
  // core 내부 sipsinName 노출 (없으면 계산)
  if (!global.SajuCore.sipsinName) {
    global.SajuCore.sipsinName = function (dayStem, otherStem) {
      const ELEMENTS = ["목", "화", "토", "금", "수"];
      const de = STEM_ELEM[dayStem], oe = STEM_ELEM[otherStem];
      const sameYY = (dayStem % 2) === (otherStem % 2);
      const diff = mod(ELEMENTS.indexOf(oe) - ELEMENTS.indexOf(de), 5);
      if (diff === 0) return sameYY ? "비견" : "겁재";
      if (diff === 1) return sameYY ? "식신" : "상관";
      if (diff === 2) return sameYY ? "편재" : "정재";
      if (diff === 3) return sameYY ? "편관" : "정관";
      return sameYY ? "편인" : "정인";
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
