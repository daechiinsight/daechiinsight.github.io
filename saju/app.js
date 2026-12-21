/* 5대 고전 사주 명리관 — 화면(UI) 스크립트
   미니앱: Flask 백엔드(api/analyze) · 공개 웹: SajuCore.analyze(순수 JS) — 같은 결과 구조를 같은 화면으로 그립니다.
   브라우저 저장은 사용자가 [저장하기]를 누른 항목만 localStorage(saju_saved_<id>)에 남습니다. */
(function () {
  "use strict";
  const T = window.SAJU_TABLES;
  const G = window.SAJU_GLOSSARY;
  const SajuCore = window.SajuCore;
  const MODE = window.SAJU_MODE || "mini";
  const IS_WEB = MODE === "web";
  const LS_PREFIX = "saju_saved_";
  const SESS_KEY = "saju_classics_session_v1";
  const EL_KEY = { 목: "wood", 화: "fire", 토: "earth", 금: "metal", 수: "water" };
  const ELEM_HANJA = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
  const ELEMENTS = ["목", "화", "토", "금", "수"];
  const GROUPS = ["비겁", "식상", "재성", "관성", "인성"];
  const REL_LABEL = { me: "나", spouse: "배우자", child: "자녀", parent: "부모", sibling: "형제·자매", other: "가족·친지" };
  const REL_GROUP = { spouse: "spouse", parent: "parentChild", child: "parentChild", sibling: "sibling", other: "family", me: "spouse" };

  // 요소 오행 용어 보강
  const EL_GLOSS = {
    목: ["木", "나무의 기운 — 성장·시작·계획", "봄의 나무처럼 위로 자라고 새로 시작하는 기운입니다. 색은 청록, 방향은 동쪽."],
    화: ["火", "불의 기운 — 열정·표현·전파", "태양과 불처럼 밝히고 드러내는 기운입니다. 색은 주홍, 방향은 남쪽."],
    토: ["土", "흙의 기운 — 안정·신뢰·중재", "산과 대지처럼 품고 견디는 기운입니다. 색은 황토, 방향은 중앙."],
    금: ["金", "쇠의 기운 — 결단·정리·규율", "칼과 보석처럼 자르고 다듬는 기운입니다. 색은 흰색·은색, 방향은 서쪽."],
    수: ["水", "물의 기운 — 지혜·휴식·유연", "바다와 비처럼 흐르고 스며드는 기운입니다. 색은 검정·남색, 방향은 북쪽."],
    일간: ["日干", "나 자신을 대표하는 글자", "태어난 날의 천간. 사주에서 ‘나’라고 부르는 주인공입니다."]
  };
  Object.keys(EL_GLOSS).forEach((k) => { if (!G[k]) G[k] = { h: EL_GLOSS[k][0], s: EL_GLOSS[k][1], b: EL_GLOSS[k][2] }; });

  // ── 상태
  function defaultInput() {
    return { name: "", date: "", time: "", lunar: false, leap: false, time_unknown: false, gender: "female", memo: "",
      city: "seoul", taiyangshi: false, yajasi: true };
  }
  function normInput(obj, nameOverride) {
    const d = defaultInput();
    if (obj) Object.keys(obj).forEach((k) => { if (obj[k] !== undefined && obj[k] !== null) d[k] = obj[k]; });
    if (!(SajuCore.CITIES || []).some((c) => c.code === d.city)) d.city = "seoul";
    d.taiyangshi = !!d.taiyangshi;
    d.yajasi = d.yajasi !== false;
    if (nameOverride !== undefined) d.name = nameOverride;
    return d;
  }
  const S = {
    tab: "chart",
    input: defaultInput(),
    formCollapsed: false,
    result: null, loading: false, error: "",
    saved: [],
    selDaeun: null, selYear: null,
    openClassic: 0, openQ: null,
    fam: { people: [], selA: 0, selB: 1, busy: false, error: "", addOpen: false, armedClear: null },
    cal: null,
    sheet: null
  };
  try {
    const sess = JSON.parse(sessionStorage.getItem(SESS_KEY) || "null");
    if (sess && sess.input) {
      S.input = normInput(sess.input);
      if (sess.result && sess.result.ok) { S.result = sess.result; S.formCollapsed = true; }
      if (sess.tab) S.tab = sess.tab;
    }
  } catch (e) {}

  // ── 유틸
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function elc(elem) { return "el-" + (EL_KEY[elem] || "earth"); }
  function num(n, d) { const f = Math.pow(10, d == null ? 1 : d); return Math.round(n * f) / f; }
  function todayStr() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }
  function termBtn(text, key, cls) { return `<button type="button" class="term noq ${cls || ""}" data-term="${esc(key || text)}">${esc(text)}</button>`; }
  function elBadge(elem, text) { return `<span class="badge el el-badge ${elc(elem)}"><i class="el-dot" style="background:currentColor"></i>${esc(text || elem)}</span>`; }

  // ── 토스트
  let toastTimer = null;
  function toast(msg) {
    const t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1900);
  }
  async function copyText(text, msg) {
    try {
      const cb = (typeof navigator !== "undefined") ? navigator["clip" + "board"] : null;
      if (!cb || !cb.writeText) throw new Error("no clipboard");
      await cb.writeText(text); toast(msg || "복사했어요"); return true;
    }
    catch (e) {
      try {
        const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.focus(); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
        toast(msg || "복사했어요"); return true;
      } catch (e2) { toast("복사가 어려워요 — 길게 눌러 직접 복사해 주세요"); return false; }
    }
  }

  function openCopySheet(title, text) {
    S.sheet = { type: "copy", title, text };
    renderSheet();
  }

  // ── 용어 자동 링크 (2글자 이상)
  const AUTO_KEYS = Object.keys(G).filter((k) => k.length >= 2).sort((a, b) => b.length - a.length);
  const AUTO_RE = new RegExp(AUTO_KEYS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  function glossaryize(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p || p.closest("svg, h1, h2, h3, h4, button, a, input, select, textarea, script, style, .no-gloss, .tile, .mtile, .ytile, .cal-cell, .term, .badge, .rowlab, .colhead, .acc-head, .qtext, .cal-detail, .luck-detail, .donut-title, .donut-legend, .gauge-labels, .fam-legend, .web-tabs, .tabbar")) return NodeFilter.FILTER_REJECT;
        AUTO_RE.lastIndex = 0;
        const ok = AUTO_RE.test(node.nodeValue);
        AUTO_RE.lastIndex = 0;
        return ok ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      AUTO_RE.lastIndex = 0;
      while ((m = AUTO_RE.exec(text)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const b = document.createElement("button");
        b.type = "button"; b.className = "term"; b.dataset.term = m[0]; b.textContent = m[0];
        frag.appendChild(b);
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }

  // ── 분석 실행 (미니앱: 백엔드 · 웹: 로컬 JS)
  async function analyze(input) {
    const payload = Object.assign({}, input, { today: todayStr() });
    if (IS_WEB) return SajuCore.analyze(payload);
    const res = await fetch("api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    let data;
    try { data = await res.json(); } catch (e) { return { ok: false, error: "계산 서버 응답을 읽지 못했어요. 잠시 뒤 다시 시도해 주세요." }; }
    if (data && data.ok && !data.classics) { try { SajuCore.buildNarrative(data); } catch (e) {} }
    return data;
  }

  // ── 저장된 사주 (localStorage · 항목별 키)
  function loadSaved() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(LS_PREFIX)) continue;
        try {
          const v = JSON.parse(localStorage.getItem(k));
          if (v && v.input) { v.id = k.slice(LS_PREFIX.length); out.push(v); }
        } catch (e) {}
      }
    } catch (e) {}
    out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return out;
  }
  function saveProfile(name, input) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const rec = { id, name: name || "이름 없는 사주", input, createdAt: Date.now() };
    try { localStorage.setItem(LS_PREFIX + id, JSON.stringify(rec)); } catch (e) { toast("저장 공간이 부족해 저장하지 못했어요"); return null; }
    S.saved = loadSaved();
    return rec;
  }
  function deleteProfile(id) {
    try { localStorage.removeItem(LS_PREFIX + id); } catch (e) {}
    S.saved = loadSaved();
  }
  function clearAllProfiles() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(LS_PREFIX)) keys.push(k); }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    S.saved = loadSaved();
  }

  function persistSession() {
    try {
      if (S.result) sessionStorage.setItem(SESS_KEY, JSON.stringify({ input: S.input, result: S.result, tab: S.tab }));
      else sessionStorage.setItem(SESS_KEY, JSON.stringify({ input: S.input, tab: S.tab }));
    } catch (e) {}
  }

  // ══════════════════════════════════════════════
  //  차트(명식표) 렌더링
  // ══════════════════════════════════════════════
  function cityOptionsHtml(selected) {
    return (SajuCore.CITIES || []).map((c) => `<option value="${esc(c.code)}" ${selected === c.code ? "selected" : ""}>${esc(SajuCore.cityLabel(c))}</option>`).join("");
  }
  function formSummaryText(i) {
    const city = (SajuCore.CITIES || []).find((c) => c.code === i.city) || (SajuCore.CITIES || [])[0];
    const dateTxt = i.date ? i.date.replace(/-/g, ".") : "";
    const timeTxt = i.time_unknown || !i.time ? "시간 모름" : i.time;
    return [dateTxt, timeTxt, city ? city.short : "서울", i.gender === "male" ? "남성" : "여성"].filter(Boolean).join(" · ");
  }
  function inputBarHtml() {
    return `
    <section class="card input-bar" id="input-bar">
      <button type="button" class="bar-main" data-action="edit-input" aria-label="입력 수정">
        <span class="bar-ico" aria-hidden="true">✏️</span><span class="bar-txt">${esc(formSummaryText(S.input))}</span>
      </button>
      <span class="bar-acts">
        <button type="button" class="btn sm" data-action="edit-input">수정</button>
        <button type="button" class="btn sm btn-ghost" data-action="reset-all">새 사주</button>
      </span>
    </section>`;
  }

  function inputFormHtml() {
    const i = S.input;
    const lunarSel = i.lunar ? (i.leap ? "leap" : "lunar") : "solar";
    if (S.result && S.result.ok && S.formCollapsed) return inputBarHtml();
    return `
    <section class="card" id="input-card">
      <div class="sec-head"><h2 class="sec-title">사주 명식 입력 <small>命式 入力</small></h2></div>
      <div class="form-grid">
        <div class="field">
          <label for="f-date">생년월일</label>
          <input class="inp" id="f-date" type="date" min="1900-01-01" max="2050-12-31" value="${esc(i.date)}">
        </div>
        <div class="field">
          <label for="f-time">태어난 시간</label>
          <input class="inp" id="f-time" type="time" value="${esc(i.time)}" ${i.time_unknown ? "disabled" : ""}>
        </div>
        <div class="field">
          <span class="field-label">양력 / 음력</span>
          <div class="seg" role="group" aria-label="양력 음력 선택">
            <button type="button" data-action="set-cal" data-cal="solar" aria-pressed="${lunarSel === "solar"}">양력</button>
            <button type="button" data-action="set-cal" data-cal="lunar" aria-pressed="${lunarSel === "lunar"}">음력</button>
            <button type="button" data-action="set-cal" data-cal="leap" aria-pressed="${lunarSel === "leap"}">윤달</button>
          </div>
        </div>
        <div class="field">
          <span class="field-label">성별</span>
          <div class="seg" role="group" aria-label="성별 선택">
            <button type="button" data-action="set-gender" data-g="female" aria-pressed="${i.gender === "female"}">여성</button>
            <button type="button" data-action="set-gender" data-g="male" aria-pressed="${i.gender === "male"}">남성</button>
          </div>
        </div>
        <div class="field span2">
          <div class="field-label-row">
            <label class="field-label" for="f-city">태어난 도시 · 보정</label>
            <button type="button" class="help-btn" data-action="open-help" aria-label="보정값 도움말">?</button>
          </div>
          <select class="inp" id="f-city">${cityOptionsHtml(i.city)}</select>
          <div class="toggles">
            <label class="check" for="f-taiyang"><input type="checkbox" id="f-taiyang" ${i.taiyangshi ? "checked" : ""}> 시태양시</label>
            <label class="check" for="f-yajasi"><input type="checkbox" id="f-yajasi" ${i.yajasi !== false ? "checked" : ""}> 야자시/조자시</label>
            <label class="check" for="f-unknown"><input type="checkbox" id="f-unknown" ${i.time_unknown ? "checked" : ""}> 시간 모름</label>
          </div>
        </div>
        <details class="more-opts span2" ${(i.name || i.memo) ? "open" : ""}>
          <summary>이름 · 상황 메모 (선택)</summary>
          <div class="form-grid">
            <div class="field"><label for="f-name">이름 · 별칭</label><input class="inp" id="f-name" type="text" maxlength="24" placeholder="예: 내 사주, 엄마" value="${esc(i.name)}" autocomplete="off"></div>
            <div class="field"><label for="f-memo">현재 상황 메모</label><input class="inp" id="f-memo" type="text" maxlength="120" placeholder="예: 30대 직장인, 올해 이직 고민" value="${esc(i.memo)}"></div>
          </div>
        </details>
      </div>
      <div class="btn-row">
        <button type="button" class="btn primary" data-action="run" id="btn-run">만세력 · 5대 고전 풀이 보기</button>
        <button type="button" class="btn btn-ghost" data-action="reset-all">초기화</button>
      </div>
      <p class="form-hint">입력한 사주는 이 기기에서만 계산·보관되고 서버로 전송되지 않습니다.</p>
    </section>`;
  }

  function savedBoxHtml() {
    if (!S.saved.length) return "";
    return `
    <section class="card flat saved-box" aria-label="저장된 사주">
      <div class="sec-head" style="margin-bottom:2px"><h3 class="sec-title" style="font-size:15px">저장된 사주 <small>이 브라우저에 보관</small></h3>
        <button type="button" class="btn sm btn-ghost" data-action="clear-saved">${S.armedClearSaved ? "한 번 더 누르면 전체 삭제" : "전체 비우기"}</button></div>
      <div class="saved-chips">
        ${S.saved.map((p) => `<span class="saved-chip"><button type="button" class="load" data-action="load-saved" data-id="${esc(p.id)}">${esc(p.name)} <small class="muted">${esc((p.input && p.input.date) || "")}</small></button><button type="button" class="del" data-action="del-saved" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 삭제">✕</button></span>`).join("")}
      </div>
    </section>`;
  }

  function pillarCols(chart) {
    // 생시 | 생일 | 생월 | 생년 (역순 배치)
    const order = [3, 2, 1, 0];
    return order.map((idx) => chart.pillars[idx]);
  }

  function tileHtml(item, kind, pl) {
    // item: {han, ko, elem, yy}; kind: 'gan'|'zhi'
    const termKey = (kind === "gan" && pl.key === "day") ? "일간" : item.elem;
    return `<button type="button" class="tile ${elc(item.elem)}" data-term="${esc(termKey)}" aria-label="${esc(item.ko + " " + item.elem + " " + item.han)}">
      <span class="yy">${esc(item.yy)}</span><span class="th">${esc(item.han)}</span><span class="tk">${esc(item.ko)} · ${esc(item.elem)}${kind === "gan" ? "" : ""}</span></button>`;
  }

  function ptableHtml(chart) {
    const cols = pillarCols(chart);
    const fill = cols.map((pl) => pl.unknown);
    const head = cols.map((pl) => `<div class="colhead">${pl.unknown ? "시주" : pl.label.replace("주", "시").replace("년시", "생년").replace("월시", "생월").replace("일시", "생일")}</div>`).join("");
    // 헤더 라벨: 생시/생일/생월/생년
    const labels = ["생시", "생일", "생월", "생년"];
    const headHtml = labels.map((l) => `<div class="colhead">${l}</div>`).join("");
    function row(label, cells, cls) { return `<div class="rowlab">${label}</div>` + cells; }
    function cell(html, cls) { return `<div class="cell ${cls || ""}">${html}</div>`; }
    const sipsinTop = cols.map((pl) => pl.unknown ? cell("—", "sipsin") :
      cell(termBtn(pl.key === "day" ? "일간" : pl.gan.sipsin, pl.key === "day" ? "일간" : pl.gan.sipsin), "sipsin")).join("");
    const ganCells = cols.map((pl) => pl.unknown ? cell(`<span class="tile unknown"><span class="th">?</span><span class="tk">시간 모름</span></span>`) : cell(tileHtml(pl.gan, "gan", pl))).join("");
    const zhiCells = cols.map((pl) => pl.unknown ? cell(`<span class="tile unknown"><span class="th">?</span><span class="tk">시간 모름</span></span>`) : cell(tileHtml(pl.zhi, "zhi", pl))).join("");
    const sipsinBot = cols.map((pl) => pl.unknown ? cell("—", "sipsin") : cell(termBtn(pl.zhi.sipsin, pl.zhi.sipsin), "sipsin")).join("");
    const jjCells = cols.map((pl) => {
      if (pl.unknown) return cell("—", "sipsin");
      const spans = pl.jijanggan.map((j) => `<span class="jj-char ${elc(j.elem)}" style="color:var(--el-ink)">${esc(j.ko)}<small>${esc(j.han)}</small></span>`).join("");
      return cell(`<span class="jj-cell no-gloss" aria-label="지장간 ${esc(pl.jijanggan.map((j) => j.ko).join(" "))}">${spans}</span>`);
    }).join("");
    const unCells = cols.map((pl) => pl.unknown ? cell("—", "sipsin") : cell(termBtn(pl.unseong, pl.unseong), "sipsin")).join("");
    const s12Cells = cols.map((pl) => pl.unknown ? cell("—", "sipsin") : cell(termBtn(pl.sinsal12 || "—", pl.sinsal12 || ""), "sipsin")).join("");
    return `
    <div class="ptable" role="table" aria-label="사주 4주 8자 명식표">
      <div></div>${headHtml}
      ${row("십성", sipsinTop)}
      ${row("천간", ganCells)}
      ${row("지지", zhiCells)}
      ${row("십성", sipsinBot)}
      ${row("지장간", jjCells)}
      ${row("12운성", unCells)}
      ${row("12신살", s12Cells)}
    </div>
    <p class="pillar-note">타일을 누르면 그 글자의 오행·십신 뜻풀이가 열립니다.</p>`;
  }

  function interactionsHtml(chart) {
    const items = chart.natal_interactions.slice();
    // 천간 극 추가 계산
    const stems = chart.pillars.filter((p) => !p.unknown).map((p) => ({ pl: p, idx: p.gan.idx }));
    const extras = [];
    for (let i = 0; i < stems.length; i++) for (let j = i + 1; j < stems.length; j++) {
      const a = stems[i], b = stems[j];
      const ea = ELEMENTS.indexOf(a.pl.gan.elem), eb = ELEMENTS.indexOf(b.pl.gan.elem);
      if ((ea + 2) % 5 === eb) extras.push({ kind: "천간극", detail: `${a.pl.gan.ko}${a.pl.gan.elem}이 ${b.pl.gan.ko}${b.pl.gan.elem}를 극`, positions: [a.pl.label, b.pl.label], where: "천간" });
      else if ((eb + 2) % 5 === ea) extras.push({ kind: "천간극", detail: `${b.pl.gan.ko}${b.pl.gan.elem}이 ${a.pl.gan.ko}${a.pl.gan.elem}를 극`, positions: [b.pl.label, a.pl.label], where: "천간" });
    }
    const all = items.concat(extras);
    const kong = chart.sinsal.find((s) => s.name === "공망");
    const cats = [
      ["천간합", (x) => x.kind === "천간합"],
      ["지지육합", (x) => x.kind === "육합"],
      ["지지삼합", (x) => x.kind === "삼합" || x.kind === "반합"],
      ["지지방합", (x) => x.kind === "방합"],
      ["천간충·극", (x) => x.kind === "천간충" || x.kind === "천간극"],
      ["지지충", (x) => x.kind === "충"],
      ["공망", null],
      ["형", (x) => x.kind === "형"],
      ["파", (x) => x.kind === "파"],
      ["해", (x) => x.kind === "해"],
      ["원진", (x) => x.kind === "원진"]
    ];
    const counts = {};
    cats.forEach(([name, fn]) => {
      if (name === "공망") counts[name] = kong ? kong.where.length : 0;
      else counts[name] = all.filter(fn).length;
    });
    const btn = cats.map(([name]) => `<button type="button" class="chip" data-action="inter-chip" data-cat="${name}" aria-pressed="${S.selInter === name}">${name}${counts[name] ? ` <span class="n">${counts[name]}</span>` : ""}</button>`).join("");
    let panel = `<p class="muted small" style="margin:0">위 칩을 누르면 원국 안의 합·충·형·파·해·원진이 나타납니다.</p>`;
    if (S.selInter) {
      let list;
      if (S.selInter === "공망") list = kong ? [{ kind: "공망", detail: kong.desc, positions: kong.where }] : [];
      else list = all.filter(cats.find((c) => c[0] === S.selInter)[1]);
      const good = ["천간합", "지지육합", "지지삼합", "지지방합"];
      panel = list.length ? `<div class="inter-list">${list.map((it) => {
        const kcls = good.includes(S.selInter) ? "kind-good" : (["형", "파", "해", "원진", "지지충", "천간충·극"].includes(S.selInter) ? "kind-bad" : "kind-mid");
        return `<div class="inter-item"><span class="kind ${kcls}">${esc(it.kind)}</span><span>${esc(it.detail)}</span>${it.positions ? `<span class="muted tiny">${esc(it.positions.join(" · "))}</span>` : ""}</div>`;
      }).join("")}</div>` : `<p class="muted small" style="margin:0">해당하는 ${esc(S.selInter)}이(가) 없습니다.</p>`;
    }
    return `<div class="chiprow" role="group" aria-label="천간 지지 작용">${btn}</div><div id="inter-panel">${panel}</div>`;
  }

  function sinsalHtml(chart) {
    const order = [3, 2, 1, 0];
    const cols = order.map((idx) => chart.pillars[idx]);
    const labels = { year: "생년", month: "생월", day: "생일", hour: "생시" };
    const cells = cols.map((pl) => {
      if (pl.unknown) return `<div class="sinsal-col"><div class="ph">생시</div><div class="zhi">—</div><div class="ss12">미상</div></div>`;
      const names = chart.sinsal.filter((s) => s.where.includes(pl.label) && s.name !== "괴강살").map((s) => s.name);
      const html = names.length ? names.map((n) => `<button type="button" class="sinsal-name" data-term="${esc(n)}">${esc(n)}</button>`).join("") : `<span class="muted tiny">뚜렷한 신살 없음</span>`;
      return `<div class="sinsal-col"><div class="ph">${labels[pl.key]}</div><div class="zhi">${esc(pl.zhi.ko)}${esc(pl.zhi.han)}</div><div class="ss12">${esc(pl.sinsal12 || "")}</div>${html}</div>`;
    }).join("");
    return `<div class="sinsal-cols">${cells}</div>
      <p class="pillar-note">신살 이름을 눌러 뜻을 볼 수 있습니다.</p>`;
  }

  // 도넛 SVG
  function donutSvg(items, centerLabel, centerSub) {
    // items: [{label, value, color}]
    const total = items.reduce((s, x) => s + x.value, 0) || 1;
    const r = 42, cx = 60, cy = 60, C = 2 * Math.PI * r, gap = 2.2;
    let acc = 0;
    const segs = items.map((it) => {
      const frac = it.value / total;
      const len = Math.max(0, frac * C - gap);
      const dash = `${len} ${C - len}`;
      const rot = (acc * 360) - 90;
      acc += frac;
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${it.color}" stroke-width="17" stroke-dasharray="${dash}" stroke-dashoffset="0" transform="rotate(${rot} ${cx} ${cy})" stroke-linecap="butt"></circle>`;
    }).join("");
    return `<svg class="donut-svg" viewBox="0 0 120 120" role="img" aria-label="${esc(centerLabel)} 도넛 차트">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--card-3)" stroke-width="17"></circle>
      ${segs}
      <text x="${cx}" y="${cy + 2}" text-anchor="middle" font-family="Pretendard, sans-serif" font-size="17" font-weight="800" fill="var(--ink)">${esc(centerLabel)}</text>
      <text x="${cx}" y="${cy + 17}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--ink-2)">${esc(centerSub || "")}</text>
    </svg>`;
  }

  function donutsHtml(chart) {
    const eItems = ELEMENTS.map((e) => ({ label: e, value: chart.elements[e], color: `var(--el-${EL_KEY[e]})` }));
    const topE = ELEMENTS.slice().sort((a, b) => chart.elements[b] - chart.elements[a])[0];
    const gItems = GROUPS.map((g) => ({ label: g, value: chart.groups[g], color: `var(--grp-${g})` }));
    const topG = GROUPS.slice().sort((a, b) => chart.groups[b] - chart.groups[a])[0];
    const eLegend = ELEMENTS.map((e) => `<div class="lg"><span><i class="el-dot" style="background:var(--el-${EL_KEY[e]})"></i>${e}(${ELEM_HANJA[e]})</span><span class="pct">${chart.elements[e]}%</span></div>`).join("");
    const gLegend = GROUPS.map((g) => `<div class="lg"><span><i class="el-dot" style="background:var(--grp-${g})"></i>${g}(${T.SIPSIN_INFO[g].hanja})</span><span class="pct">${chart.groups[g]}%</span></div>`).join("");
    return `<div class="donut-row">
      <div class="donut-card"><div class="donut-title">오행</div>${donutSvg(eItems, topE, chart.elements[topE] + "%")}<div class="donut-legend">${eLegend}</div></div>
      <div class="donut-card"><div class="donut-title">십성</div>${donutSvg(gItems, topG, chart.groups[topG] + "%")}<div class="donut-legend">${gLegend}</div></div>
    </div>`;
  }

  // 오행 상생·상극 오각형 SVG (요청 다이어그램)
  function pentaSvg(chart) {
    const dm = chart.day_master;
    const order = ["비겁", "식상", "재성", "관성", "인성"]; // 시계 방향: 일간 오행 → 생 → 극 → ...
    const eMap = ["비겁", "식상", "재성", "관성", "인성"].map((g) => {
      const diff = ["비겁", "식상", "재성", "관성", "인성"].indexOf(g);
      return ELEMENTS[(ELEMENTS.indexOf(dm.elem) + diff) % 5];
    });
    const vals = eMap.map((e) => chart.elements[e] || 0);
    const cx = 180, cy = 184, R = 112, r = 43;
    const pts = [0, 1, 2, 3, 4].map((i) => {
      const a = (i * 72 - 90) * Math.PI / 180;
      return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
    });
    const circ = ELEMENTS.map((e) => `var(--el-${EL_KEY[e]})`);
    const circBg = ELEMENTS.map((e) => `var(--el-${EL_KEY[e]}-fill)`);
    let defs = "", bodies = "";
    order.forEach((g, i) => {
      const e = eMap[i], p = pts[i], pct = vals[i];
      const col = `var(--el-${EL_KEY[e]})`;
      const fill = `var(--el-${EL_KEY[e]}-fill)`;
      defs += `<clipPath id="pc${i}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}"></circle></clipPath>`;
      const h = (pct / 100) * (2 * r);
      const y = p.y + r - h;
      bodies += `<g>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="var(--card)" stroke="${col}" stroke-width="2"></circle>
        <rect x="${(p.x - r).toFixed(1)}" y="${y.toFixed(1)}" width="${2 * r}" height="${h.toFixed(1)}" fill="${fill}" clip-path="url(#pc${i})"></rect>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="none" stroke="${col}" stroke-width="2"></circle>
        <text x="${p.x.toFixed(1)}" y="${(p.y - 4).toFixed(1)}" text-anchor="middle" font-size="14.5" font-weight="800" fill="var(--ink)" style="paint-order:stroke;stroke:var(--card);stroke-width:3px;stroke-linejoin:round">${e}(${g})</text>
        <text x="${p.x.toFixed(1)}" y="${(p.y + 15).toFixed(1)}" text-anchor="middle" font-size="13.5" font-weight="800" fill="var(--ink)" style="paint-order:stroke;stroke:var(--card);stroke-width:3px;stroke-linejoin:round">${pct}%</text>
      </g>`;
    });
    // 생(生): 바깥 시계 방향 곡선 화살표 (i → i+1)
    let saeng = "";
    for (let i = 0; i < 5; i++) {
      const a = pts[i], b = pts[(i + 1) % 5];
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
      const ux = dx / dist, uy = dy / dist;
      const sx = a.x + ux * (r + 4), sy = a.y + uy * (r + 4);
      const ex = b.x - ux * (r + 6), ey = b.y - uy * (r + 6);
      // 바깥쪽으로 볼록한 곡선
      const mx = (sx + ex) / 2, my = (sy + ey) / 2;
      const ox = mx - cx, oy = my - cy, ol = Math.hypot(ox, oy) || 1;
      const cxp = mx + (ox / ol) * 16, cyp = my + (oy / ol) * 16;
      saeng += `<path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cxp.toFixed(1)} ${cyp.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="var(--map-saeng)" stroke-width="2.6" stroke-linecap="round" marker-end="url(#arrSaeng)"></path>`;
    }
    // 극(剋): 안쪽 별 화살표 (i → i+2)
    let geuk = "";
    for (let i = 0; i < 5; i++) {
      const a = pts[i], b = pts[(i + 2) % 5];
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
      const ux = dx / dist, uy = dy / dist;
      const sx = a.x + ux * (r + 3), sy = a.y + uy * (r + 3);
      const ex = b.x - ux * (r + 6), ey = b.y - uy * (r + 6);
      geuk += `<path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="var(--map-geuk)" stroke-width="2.4" stroke-linecap="round" marker-end="url(#arrGeuk)"></path>`;
    }
    const svg = `<svg class="penta-svg" viewBox="0 0 360 360" role="img" aria-label="나의 오행 오각형 상생상극 다이어그램">
      <defs>${defs}
        <marker id="arrSaeng" viewBox="0 0 10 10" refX="8.2" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--map-saeng)"></path></marker>
        <marker id="arrGeuk" viewBox="0 0 10 10" refX="8.2" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--map-geuk)"></path></marker>
      </defs>
      ${saeng}${geuk}${bodies}
    </svg>`;
    return `<div class="penta-wrap">
      <div class="sec-head" style="width:100%; margin-bottom:0"><h3 class="sec-title" style="font-size:16px">나의 오행: ${esc(dm.short_label.replace(dm.elem, ""))}${esc(dm.elem)} <small>${esc(dm.han + ELEM_HANJA[dm.elem])}</small></h3></div>
      <div class="penta-legend"><span class="lg-saeng">→ 생(生) — 낳아 주는 시계 방향</span><span class="lg-geuk">→ 극(剋) — 누르는 안쪽 별</span></div>
      ${svg}
      <p class="penta-note">색이 차오른 만큼이 그 오행의 비율입니다. 맨 위가 나(일간)와 같은 비겁, 시계 방향으로 식상 → 재성 → 관성 → 인성입니다.</p>
    </div>`;
  }

  function yongCardHtml(result) {
    const y = result.yong, st = result.chart.strength;
    const pill = (role, o, label) => `<button type="button" class="yong-pill ${elc(o.elem)}" data-term="${esc(role)}" aria-label="${esc(role + " " + o.label)}"><span class="r">${esc(label || role)}</span><span class="v">${esc(o.elem)}(${esc(o.hanja)})</span></button>`;
    const pctIdx = Math.max(0, Math.min(100, st.index));
    return `
    <div class="sec-head" style="margin-top:2px"><h3 class="sec-title" style="font-size:18px">용신 <small>用神</small></h3></div>
    <div class="yong-card">
      <div class="yong-row"><span class="yong-lab core">핵심</span>${pill("종합 용신", y.primary, "용신")}${pill("희신", y.hui, "희신")}</div>
      <div class="yong-row"><span class="yong-lab warn">주의</span>${pill("기신", y.gi, "기신")}${pill("구신", y.gu, "구신")}</div>
      <p class="yong-detail">억부용신 ${esc(y.eokbu.label)} · 조후용신 ${esc(y.johu.label)} · 격국용신 ${esc(y.gyeok.label)} · 한신 ${esc(y.han.label)}</p>
      <div class="strength-box">
        <div class="strength-top"><span class="strength-verdict">신강/신약 지수 · ${esc(st.verdict)}(${esc(st.hanja)})</span><span class="strength-idx">${st.index} / 100</span></div>
        <div class="gauge" aria-hidden="true"><span class="marker" style="left:${pctIdx}%"></span></div>
        <div class="gauge-labels"><span>극약</span><span>태약</span><span>신약</span><span>중화</span><span>신강</span><span>태강</span><span>극왕</span></div>
        <p class="strength-desc">이 사주는 <b>${esc(st.verdict)}(${esc(st.hanja)})</b>한 사주입니다. ${esc(st.desc)} ${st.deukryeong ? "월령을 얻었고(득령)," : "월령은 얻지 못했고(실령),"} ${st.tonggeun ? "지지에 뿌리를 두었습니다(통근)." : "지지에 뿌리가 가볍습니다."}</p>
      </div>
      <p class="yong-detail" style="margin:0">종합 용신 <b>${esc(y.primary.label)}</b> — ${esc(y.primary.meaning)}</p>
    </div>`;
  }

  function flowSvg(luck) {
    const ds = luck.daeun;
    const W = 330, H = 96, base = 52, maxH = 34;
    const step = W / ds.length;
    let bars = "";
    ds.forEach((d, i) => {
      const x = i * step + step / 2;
      const h = Math.max(2, Math.min(maxH, Math.abs(d.score) / 8 * maxH));
      const y = d.score >= 0 ? base - h : base;
      const col = d.score > 1.5 ? "var(--pos)" : (d.score < -1.5 ? "var(--neg)" : "var(--mid)");
      bars += `<g data-action="pick-daeun" data-k="${d.k}" style="cursor:pointer" role="button" tabindex="0" aria-label="${d.start_age}세 ${d.ganzhi_ko} 대운 ${d.score}점">
        ${d.is_current ? `<rect x="${(x - step / 2 + 2).toFixed(1)}" y="8" width="${(step - 4).toFixed(1)}" height="${H - 10}" rx="7" fill="var(--gold-soft)"></rect>` : ""}
        <rect x="${(x - 8).toFixed(1)}" y="${y.toFixed(1)}" width="16" height="${h.toFixed(1)}" rx="4" fill="${col}" opacity="${d.score >= 0 ? .9 : .85}"></rect>
        <line x1="4" y1="${base}" x2="${W - 4}" y2="${base}" stroke="var(--line-strong)" stroke-width="1"></line>
        <text x="${x.toFixed(1)}" y="${base + 13}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--ink-2)">${d.start_age}세</text>
        <text x="${x.toFixed(1)}" y="${base + 25}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${col}">${d.score > 0 ? "+" : ""}${d.score}</text>
      </g>`;
    });
    return `<svg class="flow-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="대운 10년 길흉 흐름 막대 그래프">${bars}</svg>`;
  }

  function luckTileHtml(d, kind, selected) {
    // kind: 'daeun' | 'seun'
    const ganSipsin = d.stem_sipsin, zhiSipsin = d.branch_sipsin;
    const topLabel = kind === "daeun" ? `${d.start_age}세` : `${d.year}`;
    const scls = d.score > 1.5 ? "pos" : (d.score < -1.5 ? "neg" : "mid");
    const tag = d.tag || "";
    return `<button type="button" class="ytile ${d.is_current ? "cur" : ""}" data-action="${kind === "daeun" ? "pick-daeun" : "pick-year"}" data-k="${kind === "daeun" ? d.k : d.year}" aria-pressed="${selected}" aria-label="${esc(topLabel + " " + d.ganzhi_ko + " " + ganSipsin + "/" + zhiSipsin)}">
      ${tag ? `<span class="tagdot t-${esc(tag)}"></span>` : ""}
      <span class="yr">${esc(topLabel)}</span><span class="ss">${esc(ganSipsin)}</span>
      <span class="mtile ${elc(d.stem_elem || STEM_ELEM_OF(d.gan))}"><span class="mh">${esc(d.ganzhi[0])}</span><span class="mk">${esc(d.ganzhi_ko[0])}</span></span>
      <span class="mtile ${elc(d.branch_elem || BRANCH_ELEM_OF(d.zhi))}"><span class="mh">${esc(d.ganzhi[1])}</span><span class="mk">${esc(d.ganzhi_ko[1])}</span></span>
      <span class="bot">${esc(zhiSipsin)}</span><span class="un">${esc(d.unseong)}</span>
      <span class="sc ${scls}">${d.score > 0 ? "+" : ""}${num(d.score, 1)}</span>
    </button>`;
  }
  const STEM_ELEM_ARR = ["목", "목", "화", "화", "토", "토", "금", "금", "수", "수"];
  const BRANCH_ELEM_ARR = ["수", "토", "목", "목", "토", "화", "화", "토", "금", "금", "토", "수"];
  function STEM_ELEM_OF(g) { return STEM_ELEM_ARR[g]; }
  function BRANCH_ELEM_OF(z) { return BRANCH_ELEM_ARR[z]; }

  function selectedDaeun(result) {
    const luck = result.luck;
    let k = S.selDaeun;
    if (k == null || !luck.daeun.some((d) => d.k === k)) k = luck.current_k != null ? luck.current_k : 0;
    return luck.daeun.find((d) => d.k === k) || luck.daeun[0];
  }
  function seunOfYear(result, year, daeun) {
    const key = String(year);
    if (result.seun && result.seun[key]) {
      // 대운이 바뀌었으면 대운 상호작용을 다시 계산해야 하므로 SajuCore로 재계산
      return SajuCore.makeSeun(year, result.chart, result.yong, daeun);
    }
    return SajuCore.makeSeun(year, result.chart, result.yong, daeun);
  }
  function selectedYear(result, daeun) {
    let y = S.selYear;
    if (y == null || y < daeun.start_year || y > daeun.end_year) {
      const ty = 2026;
      y = (ty >= daeun.start_year && ty <= daeun.end_year) ? ty : daeun.start_year + Math.min(9, Math.max(0, new Date().getFullYear() - daeun.start_year));
    }
    return y;
  }

  function luckSectionHtml(result) {
    const luck = result.luck;
    const d = selectedDaeun(result);
    const ys = selectedYear(result, d);
    const years = [];
    for (let y = d.start_year; y <= d.end_year; y++) years.push(seunOfYear(result, y, d));
    const curSeun = years.find((s) => s.year === ys) || years[0];
    const months = SajuCore.monthlyLuck(curSeun.year, result.chart, result.yong, d);
    const selMonth = S.selMonth || null;
    const daeunInfo = `<div class="luck-info">대운: <b>대운수 ${luck.daesu} (${esc(result.chart.pillars[1].ganzhi_ko)}월 ${luck.forward ? "순행" : "역행"})</b> · ${esc(luck.start_text)} 시작 · 지금 ${luck.age}세${luck.current_k != null ? ` · 현재 ${esc(luck.daeun[luck.current_k].ganzhi_ko)} 대운` : ""}</div>`;
    const flow = flowSvg(luck);
    const daeunTiles = luck.daeun.map((x) => luckTileHtml(x, "daeun", x.k === d.k)).join("");
    const seunTiles = years.map((x) => luckTileHtml(x, "seun", x.year === curSeun.year)).join("");
    const monthTiles = months.map((m) => {

      return `<button type="button" class="ytile" data-action="open-cal" data-year="${curSeun.year}" data-month="${m.month}" aria-label="${m.month}월 ${m.ganzhi_ko} 월운 — 눌러서 일진 달력">
        <span class="yr">${m.month}월</span><span class="ss">${esc(m.stem_sipsin)}</span>
        <span class="mtile ${elc(m.stem_elem)}"><span class="mh">${esc(m.ganzhi[0])}</span><span class="mk">${esc(m.ganzhi_ko[0])}</span></span>
        <span class="mtile ${elc(m.branch_elem)}"><span class="mh">${esc(m.ganzhi[1])}</span><span class="mk">${esc(m.ganzhi_ko[1])}</span></span>
        <span class="bot">${esc(m.branch_sipsin)}</span><span class="un">${esc(m.unseong)}</span>
        <span class="sc ${m.score > 1.5 ? "pos" : (m.score < -1.5 ? "neg" : "mid")}">${m.score > 0 ? "+" : ""}${num(m.score, 1)}</span>
      </button>`;
    }).join("");
    const relLine = curSeun.interactions.length ? curSeun.interactions.map((it) => `${it.with} ${it.detail}`).join(" · ") : "두드러진 합·충 없음";
    return `
    <div class="sec-head" style="margin-top:2px"><h3 class="sec-title" style="font-size:16px">대운 · 세운 · 월운 <small>大運 歲運 月運</small></h3><span class="sec-note">눌러서 연동</span></div>
    ${daeunInfo}
    ${flow}
    <div class="luck-block">
      <h3>대운 <small>10년마다 — 눌러서 이 대운 10년의 세운 보기</small></h3>
      <div class="tile-scroll" role="group" aria-label="대운 타일">${daeunTiles}</div>
    </div>
    <div class="luck-block">
      <h3>연운(세운) <small>${d.ganzhi_ko} 대운 ${d.start_year}~${d.end_year}년 — 눌러서 12개월 월운 보기</small></h3>
      <div class="tile-scroll" role="group" aria-label="세운 타일">${seunTiles}</div>
      <div class="luck-detail">
        <div class="ld-head">${curSeun.year}년 ${esc(curSeun.ganzhi_ko)}(${esc(curSeun.ganzhi)}) · <span class="badge-tag ${curSeun.tag}">${curSeun.tag}</span> · 점수 ${curSeun.score > 0 ? "+" : ""}${num(curSeun.score, 1)}</div>
        천간 ${esc(curSeun.stem_sipsin)}(${esc(curSeun.fav_stem)}), 지지 ${esc(curSeun.branch_sipsin)}(${esc(curSeun.fav_branch)}), 12운성 ${esc(curSeun.unseong)}<br>${esc(curSeun.tag_desc)}<br><span class="muted">원국·대운 작용: ${esc(relLine)}</span>
      </div>
    </div>
    <div class="luck-block">
      <h3>월운 <small>${curSeun.year}년 1~12월 — 월 타일을 누르면 그 달 일진 달력이 열립니다</small></h3>
      <div class="tile-scroll" role="group" aria-label="월운 타일">${monthTiles}</div>
      <p class="tiny muted" style="margin:0">월운은 절기(節) 기준 월건으로 계산한 달의 천간·지지입니다. 타일을 누르면 그 달의 날짜별 일진·음력·절기를 달력으로 봅니다.</p>
    </div>`;
  }

  function chartResultHtml() {
    if (S.loading) return `<section class="card"><div class="loading"><span class="spinner"></span> 명식을 펼치는 중…</div></section>`;
    if (S.error) return `<section class="card"><div class="err-box">${esc(S.error)}</div></section>`;
    const r = S.result;
    if (!r || !r.ok) return `<section class="card empty-state"><div class="es-seal">命</div><h2>생년월일시를 입력하면 명식첩이 펼쳐집니다</h2><p>만세력(연·월·일·시 4주, 지장간, 십신, 12운성, 대운·세운·월운)과 5대 고전 해설, 15가지 심층 질문의 핵심 풀이가 한 장에 담깁니다.<br>입력한 사주는 이 기기의 화면·세션에만 머물고, [이 사주 저장하기]를 누를 때만 이 브라우저에 보관됩니다.</p></section>`;
    const m = r.meta, ch = r.chart;
    const ty = m.taiyangshi && m.taiyangshi.applied;
    const yj = m.taiyangshi && m.taiyangshi.yajasi;
    const lunarCls = m.lunar_text.includes("윤") ? "음(윤달)" : "음(평달)";
    const genderTxt = m.gender_text;
    return `
    <section class="card">
      <div class="result-head">
        <h2 class="rh-title">${esc(ch.day_master.label)} · ${esc(ch.ilju.ganzhi_ko)}일주 <small class="muted" style="font-size:13.5px;font-weight:600">(${esc(ch.ilju.ganzhi)})</small></h2>
        <div class="badges">
          <span class="badge">${esc(ch.gyeokguk.name)}(${esc(ch.gyeokguk.hanja)})</span>
          <span class="badge">${esc(ch.strength.verdict)}(${esc(ch.strength.hanja)})</span>
          <span class="badge el el-badge ${elc(r.yong.primary.elem)}">용신 ${esc(r.yong.primary.label)}</span>
          <span class="badge">${esc(genderTxt)}</span>
        </div>
        <div class="rh-sub">
          <b>양 ${esc(m.solar.replace(/-/g, "/"))} ${esc(m.input_time_text || m.time_text)}</b> · ${esc(lunarCls)} ${esc(m.lunar_text.replace("음력 ", "").replace(/년 /, "/").replace(/월 /, "/").replace("일", ""))} ${esc(m.input_time_text || m.time_text)} · ${esc(m.solar_text)}생 ${esc(genderTxt)}
          ${ty ? `<br><b>보정 시각 ${esc(m.taiyangshi.corrected_time.replace(/-/g, "/"))}</b> <span class="muted">(${esc(m.taiyangshi.note)})</span>` : ""}
          <br><span class="muted">일주 경계: ${yj ? "자정 (야자시/조자시 분리)" : "23시 (전통 자시)"} · 입절: ${esc(m.prev_term.name)} ${esc(m.prev_term.time)} ~ ${esc(m.next_term.name)} ${esc(m.next_term.time)} · 사주 해 ${m.saju_year}년</span>
          ${m.memo ? `<br>상황 메모: ${esc(m.memo)}` : ""}
        </div>
        <div class="result-actions">
          <button type="button" class="btn sm" data-action="save-profile">이 사주 저장하기</button>
        </div>
      </div>
    </section>

    <div class="wide2">
      <section class="card">
        <div class="sec-head"><h3 class="sec-title">사주 명식표 <small>四柱 命式表</small></h3><span class="sec-note">생시 · 생일 · 생월 · 생년</span></div>
        ${ptableHtml(ch)}
      </section>
      <section class="card">
        <div class="sec-head"><h3 class="sec-title">천간 지지 작용 <small>合 沖 刑 破 害</small></h3></div>
        ${interactionsHtml(ch)}
        <div class="sec-head" style="margin-top:14px"><h3 class="sec-title" style="font-size:16px">신살 <small>神煞</small></h3></div>
        ${sinsalHtml(ch)}
      </section>
      <section class="card">
        <div class="sec-head"><h3 class="sec-title">오행 · 십성 <small>五行 十星</small></h3></div>
        ${donutsHtml(ch)}
      </section>
      <section class="card">
        ${pentaSvg(ch)}
      </section>
      <section class="card span-all">
        ${yongCardHtml(r)}
      </section>
      <section class="card span-all">
        ${luckSectionHtml(r)}
      </section>
    </div>`;
  }
  function BRANCH_KO_OF(i) { return ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"][i]; }

  function renderChart() {
    const host = $("#panel-chart");
    if (!host) return;
    host.innerHTML = inputFormHtml() + `<div id="chart-result">${chartResultHtml()}</div>` + savedBoxHtml();
    // 입력값 이벤트
    const bind = (id, fn) => { const el = $(id, host); if (el) el.addEventListener("input", fn); };
    bind("#f-name", (e) => { S.input.name = e.target.value; });
    bind("#f-date", (e) => { S.input.date = e.target.value; });
    bind("#f-time", (e) => { S.input.time = e.target.value; });
    bind("#f-memo", (e) => { S.input.memo = e.target.value; });
    const cy = $("#f-city", host); if (cy) cy.addEventListener("change", (e) => { S.input.city = e.target.value; });
    const ty = $("#f-taiyang", host); if (ty) ty.addEventListener("change", (e) => { S.input.taiyangshi = e.target.checked; });
    const yj = $("#f-yajasi", host); if (yj) yj.addEventListener("change", (e) => { S.input.yajasi = e.target.checked; });
    const un = $("#f-unknown", host); if (un) un.addEventListener("change", (e) => { S.input.time_unknown = e.target.checked; const ti = $("#f-time", host); if (ti) ti.disabled = e.target.checked; });
    // SVG 대운 막대 키보드 접근
    $$('[data-action="pick-daeun"]', host).forEach((el) => { if (el.tagName.toLowerCase() === "g") el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); el.dispatchEvent(new MouseEvent("click", { bubbles: true })); } }); });
  }

  function renderChartResultOnly() {
    const host = $("#chart-result");
    if (host) { host.innerHTML = chartResultHtml(); }
    const btn = $("#btn-run");
    if (btn) { btn.disabled = S.loading; btn.textContent = S.loading ? "명식을 펼치는 중…" : "만세력 · 5대 고전 풀이 보기"; }
  }

  // ══════════════════════════════════════════════
  //  5대 고전 탭
  // ══════════════════════════════════════════════
  function renderClassics() {
    const host = $("#panel-classics"); if (!host) return;
    const r = S.result;
    if (!r || !r.ok) {
      host.innerHTML = `<section class="card empty-state"><div class="es-seal">典</div><h2>먼저 명식표에서 생년월일시를 입력해 주세요</h2><p>《연해자평》·《삼명통회》·《적천수》·《자평진전》·《궁통보감》 다섯 렌즈로 같은 사주를 입체적으로 읽어 드립니다.</p><div class="btn-row" style="justify-content:center"><button type="button" class="btn primary" data-action="go-tab" data-tab="chart">명식표로 가기</button></div></section>`;
      return;
    }
    const intro = `<section class="card"><div class="sec-head"><h2 class="sec-title">5대 고전 입체 해설 <small>五大古典</small></h2></div>
      <p class="small muted" style="margin:0">하나의 렌즈만 고집하지 않습니다. 《자평진전》으로 사회적 그릇을 보고, 《궁통보감》으로 계절의 온도를 맞추며, 《적천수》로 전체 기세를 잡고, 《연해자평》으로 뼈대를 세우며, 《삼명통회》로 십신·신살·물상을 펼칩니다. 각 고전마다 <b>[고전의 원래 관점]</b>과 <b>[2020년대 현대적 풀이 &amp; 비유]</b>를 나란히 담았습니다.</p>
      <div class="badges" style="margin-top:8px">${r.classics.map((c, i) => `<button type="button" class="badge" data-action="jump-classic" data-i="${i}" style="cursor:pointer">${c.no} ${esc(c.name)}</button>`).join("")}</div>
    </section>`;
    const cards = r.classics.map((c, i) => {
      const open = S.openClassic === i;
      const secHtml = c.sections.map((s) => `<div class="acc-sec"><h4>${esc(s.h)}</h4>${(s.paras || []).map((p) => `<p>${esc(p)}</p>`).join("")}${(s.bullets || []).length ? `<ul class="plist">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}</div>`).join("");
      return `<section class="acc ${open ? "open" : ""}" id="classic-${i}">
        <button type="button" class="acc-head" data-action="toggle-classic" data-i="${i}" aria-expanded="${open}">
          <span class="no">${c.no}</span><span class="tt"><b>《${esc(c.name)}(${esc(c.hanja)})》</b><span>${esc(c.tag)}</span></span><span class="chev">▾</span>
        </button>
        <div class="acc-body"><div class="quote">「${esc(c.epigraph)}」</div>${secHtml}</div>
      </section>`;
    }).join("");
    host.innerHTML = intro + cards;
  }

  // ══════════════════════════════════════════════
  //  15문항 탭
  // ══════════════════════════════════════════════
  function renderQuestions() {
    const host = $("#panel-questions"); if (!host) return;
    const r = S.result;
    if (!r || !r.ok) {
      host.innerHTML = `<section class="card empty-state"><div class="es-seal">問</div><h2>먼저 명식표에서 생년월일시를 입력해 주세요</h2><p>15가지 심층 질문에 사주 원국·격국·조후·대운·2026~2027 세운을 반영한 핵심 풀이를 보여 드립니다.</p><div class="btn-row" style="justify-content:center"><button type="button" class="btn primary" data-action="go-tab" data-tab="chart">명식표로 가기</button></div></section>`;
      return;
    }
    const head = `<section class="card">
      <div class="sec-head"><h2 class="sec-title">15가지 심층 질문 <small>十五問</small></h2><span class="sec-note">질문을 누르면 핵심 풀이가 펼쳐집니다</span></div>
      <p class="small muted" style="margin:0 0 8px">각 질문에는 이 사주의 원국·격국·조후·대운·2026~2027 세운을 반영한 <b>핵심 풀이</b>가 담겨 있습니다. 더 깊이 A4 3~5장 분량의 장문 풀이가 필요하면 질문마다 있는 버튼을 눌러 주세요.</p>
      <div class="btn-row" style="margin-top:0"><button type="button" class="btn ink" data-action="copy-full">📋 15문항 완전체 프롬프트 + 계산된 사주 원국 복사</button></div>
    </section>`;
    const cards = r.questions.map((q) => {
      const open = S.openQ === q.n;
      const secs = q.sections.map((s) => {
        const parts = [];
        if (s.paras) parts.push(s.paras.map((p) => `<p>${esc(p)}</p>`).join(""));
        if (s.bullets) parts.push(`<ul class="plist">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>`);
        if (s.rows) parts.push(`<div class="qrows">${s.rows.map((row) => `<div class="qrow"><div class="qh">${esc(row.head)}${row.tag ? `<span class="badge-tag ${esc(row.tag)}">${esc(row.tag)}</span>` : ""}${(row.badges || []).map((b) => `<span class="badge" style="min-height:20px;padding:0 6px;font-size:10px">${esc(b)}</span>`).join("")}</div>${row.paras ? row.paras.map((p) => `<div class="qb">${esc(p)}</div>`).join("") : `<div class="qb">${esc(row.body || "")}</div>`}</div>`).join("")}</div>`);
        return `<div class="acc-sec"><h4>${esc(s.h)}</h4>${parts.join("")}</div>`;
      }).join("");
      const promptLink = IS_WEB
        ? `<button type="button" class="btn sm primary" data-action="copy-q" data-n="${q.n}">📋 이 번호 질문 프롬프트 복사하기</button>`
        : `<a class="btn sm primary" href="prompt:${esc(q.prompt)}">🔥 피클에게 이 번호 A4 3~5장 분량으로 더 깊이 듣기</a>`;
      return `<section class="acc ${open ? "open" : ""}" id="q-${q.n}">
        <button type="button" class="acc-head" data-action="toggle-q" data-n="${q.n}" aria-expanded="${open}">
          <span class="no">${String(q.n).padStart(2, "0")}</span><span class="tt"><b>${esc(q.title)}</b><span>${esc(q.text.slice(0, 54))}${q.text.length > 54 ? "…" : ""}</span></span><span class="chev">▾</span>
        </button>
        <div class="acc-body">
          <div class="qtext no-gloss"><b>${q.n}번 질문</b> — ${esc(q.text)}</div>
          ${secs}
          <div class="qacts">${promptLink}<button type="button" class="btn sm" data-action="copy-q" data-n="${q.n}">이 질문 프롬프트 복사</button></div>
        </div>
      </section>`;
    }).join("");
    host.innerHTML = head + cards;
  }

  // ══════════════════════════════════════════════
  //  가족 궁합 탭
  // ══════════════════════════════════════════════
  function famRelationOptions(selected) {
    return ["spouse", "child", "parent", "sibling", "other"].map((r) => `<option value="${r}" ${selected === r ? "selected" : ""}>${REL_LABEL[r]}</option>`).join("");
  }
  function famInputFromForm() {
    const rel = ($("#fam-relation") || {}).value || "spouse";
    const alias = (($("#fam-alias") || {}).value || "").trim();
    const date = (($("#fam-date") || {}).value || "").trim();
    const cal = ($("#fam-cal") || {}).value || "solar";
    const time = (($("#fam-time") || {}).value || "").trim();
    const unknown = !!($("#fam-unknown") || {}).checked || !time;
    const gender = ($("#fam-gender") || {}).value || "female";
    const city = ($("#fam-city") || {}).value || "seoul";
    const ty = !!($("#fam-taiyang") || {}).checked;
    const yjEl = $("#fam-yajasi");
    const yj = yjEl ? !!yjEl.checked : true;
    return { relation: rel, alias: alias || REL_LABEL[rel], input: { name: alias || REL_LABEL[rel], date, time: unknown ? "" : time, time_unknown: unknown, lunar: cal !== "solar", leap: cal === "leap", gender, memo: "", city, taiyangshi: ty, yajasi: yj } };
  }
  function famCorrectionText(p) {
    const ty = p.result && p.result.meta && p.result.meta.taiyangshi;
    if (!ty) return "";
    const parts = [ty.city_short || "서울"];
    if (ty.applied) parts.push(ty.eot_applied ? `${ty.offset_min > 0 ? "-" : "+"}${Math.abs(ty.offset_min)}분(시태양시)` : `-${ty.region_min}분`);
    parts.push(ty.yajasi ? "야자시/조자시" : "전통 자시");
    return parts.join(" · ");
  }
  function makePerson(relation, alias, input, result) {
    return { pid: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), relation, alias, input, result };
  }
  async function addFamilyPerson(relation, alias, input, existingResult) {
    if (S.fam.people.length >= 5) { toast("가족은 기준 인물 포함 최대 5명까지 볼 수 있어요"); return false; }
    if (!input.date) { toast("생년월일을 입력해 주세요"); return false; }
    S.fam.busy = true; S.fam.error = ""; renderFamily();
    let res = existingResult || await analyze(input);
    S.fam.busy = false;
    if (!res || !res.ok) { S.fam.error = (res && res.error) || "계산하지 못했어요."; renderFamily(); return false; }
    const p = makePerson(relation, alias || REL_LABEL[relation] || "가족", input, res);
    S.fam.people.push(p);
    S.fam.selA = 0; S.fam.selB = Math.max(1, S.fam.people.length - 1);
    persistFamilySession();
    renderFamily();
    return true;
  }
  function persistFamilySession() {
    try {
      sessionStorage.setItem("saju_family_v1", JSON.stringify(S.fam.people.map((p) => ({ relation: p.relation, alias: p.alias, input: p.input, result: p.result }))));
    } catch (e) {}
  }
  function ensureBasePerson() {
    if (!S.result || !S.result.ok) return;
    const base = S.fam.people.find((p) => p.relation === "me");
    if (base) { base.input = Object.assign({}, S.input); base.result = S.result; base.alias = S.input.name || "나"; return; }
    if (S.fam.people.length === 0) {
      S.fam.people.unshift(makePerson("me", S.input.name || "나", Object.assign({}, S.input), S.result));
      S.fam.selA = 0; S.fam.selB = S.fam.people.length > 1 ? 1 : 0;
    }
  }

  function famMemberLabel(p) { return p.relation === "me" ? `${p.alias || "나"}(기준)` : `${p.alias} · ${REL_LABEL[p.relation]}`; }

  function compatDetailHtml() {
    const people = S.fam.people;
    if (people.length < 2) return `<div class="card flat" style="margin-top:10px"><p class="muted small" style="margin:0">가족을 한 명 이상 추가하면 <b>일대일 상세 궁합</b>(천간 합·충, 지지 육합·삼합·방합·충·형·원진·파·해, 오행 보완도, 조후 균형, 관계별 조언)이 여기에 펼쳐집니다.</p></div>`;
    let ia = Math.min(S.fam.selA, people.length - 1), ib = Math.min(S.fam.selB, people.length - 1);
    if (ia === ib) ib = (ia + 1) % people.length;
    const A = people[ia], B = people[ib];
    let relation = B.relation === "me" ? A.relation : B.relation;
    if (relation === "me") relation = "other";
    const c = SajuCore.computeCompat(A.result, B.result, relation);
    const syn = (block, owner) => (block.items || []).map((it) => `<div class="syn-row ${elc(it.elem)}"><span class="need">${it.elem}(${ELEM_HANJA[it.elem]}) <small>${esc(it.why)}</small></span><span class="syn-bar"><i style="width:${Math.max(2, it.coverage)}%"></i></span><span class="val">${it.supply}%</span></div>`).join("");
    const relBadges = c.stem_relations.concat(c.branch_relations).map((r) => {
      const good = ["천간합", "육합", "삼합", "방합", "반합"].includes(r.kind);
      const bad = ["충", "천간충", "형", "파", "해", "원진", "천간극"].includes(r.kind);
      return `<span class="inter-item" style="padding:5px 8px"><span class="kind ${good ? "kind-good" : bad ? "kind-bad" : "kind-mid"}">${esc(r.kind)}</span><span>${esc(r.detail)}</span><span class="muted tiny">${esc(r.where)}</span></span>`;
    }).join("") || `<span class="muted small">두 사주 사이에 두드러진 합·충·형·파·해·원진이 없습니다.</span>`;
    const selA = people.map((p, i) => `<option value="${i}" ${i === ia ? "selected" : ""}>${esc(famMemberLabel(p))}</option>`).join("");
    const selB = people.map((p, i) => `<option value="${i}" ${i === ib ? "selected" : ""}>${esc(famMemberLabel(p))}</option>`).join("");
    return `<section class="card" id="compat-card">
      <div class="sec-head"><h3 class="sec-title">일대일 궁합 <small>宮合</small></h3><span class="sec-note">${esc(REL_LABEL[relation] || "가족")} 기준</span></div>
      <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:8px">
        <div class="field"><label for="fam-sel-a">기준 인물</label><select class="inp" id="fam-sel-a">${selA}</select></div>
        <div class="field"><label for="fam-sel-b">상대 인물</label><select class="inp" id="fam-sel-b">${selB}</select></div>
      </div>
      <div style="margin-top:12px; text-align:center">
        <div class="tiny muted">${esc(A.alias)} ↔ ${esc(B.alias)} · ${esc(c.grade)}</div>
        <div style="font-family:var(--serif); font-size:20px; font-weight:700">${esc(A.alias)} · ${esc(B.alias)} <span style="color:var(--seal)">${c.total}점</span></div>
        <div class="small muted">${esc(A.result.chart.day_master.label)} 일간 ↔ ${esc(B.result.chart.day_master.label)} 일간</div>
      </div>
      <div class="score-grid">
        <div class="score-box"><div class="sv">${c.scores.element}</div><div class="sl">오행 보완도</div></div>
        <div class="score-box"><div class="sv">${c.scores.relation}</div><div class="sl">합·충 관계</div></div>
        <div class="score-box"><div class="sv">${c.scores.climate}</div><div class="sl">조후 균형</div></div>
      </div>
      <div class="acc-sec"><h4>오행 상호 보완 — ${esc(B.alias)}가 ${esc(A.alias)}에게</h4>${syn(c.element_synergy.to_me, A)}
        <p class="tiny muted" style="margin:2px 0 8px">막대 = 상대 사주가 그 오행을 채워 주는 정도(20%를 가득 채움으로 봄), 오른쪽 % = 상대 원국의 해당 오행 비율. 필요도 기준: 용신 45 · 희신 25 · 조후 15 · 부족 오행 15.</p>
        <h4>오행 상호 보완 — ${esc(A.alias)}가 ${esc(B.alias)}에게</h4>${syn(c.element_synergy.to_other, B)}
      </div>
      <div class="acc-sec"><h4>조후(온도) 균형</h4>
        <p class="small"><b>${esc(A.alias)}</b> ${esc(c.climate.a.label)} · <b>${esc(B.alias)}</b> ${esc(c.climate.b.label)} — <b>${esc(c.climate.balance)}</b></p>
        <p class="small muted" style="margin:0">${esc(c.climate.desc)}</p>
      </div>
      <div class="acc-sec"><h4>천간·지지 작용</h4><div class="inter-list" style="gap:5px">${relBadges}</div></div>
      <div class="acc-sec"><h4>${esc(c.advice.title)}</h4>
        <div class="advice-grid">
          <div class="advice"><b>역할</b><p>${esc(c.advice.role)}</p></div>
          <div class="advice"><b>소통</b><p>${esc(c.advice.talk)}</p></div>
          <div class="advice caution"><b>주의 포인트</b><p>${esc(c.advice.caution)}</p></div>
          <div class="advice tip"><b>한 가지 팁</b><p>${esc(c.advice.tip)}</p></div>
        </div>
      </div>
    </section>`;
  }

  function familyBalanceHtml() {
    if (S.fam.people.length === 0) return "";
    const results = S.fam.people.map((p) => Object.assign({}, p.result, { meta: Object.assign({}, p.result.meta, { alias: p.alias }) }));
    const fb = SajuCore.familyBalance(results);
    const bars = ELEMENTS.map((e) => `<div class="syn-row ${elc(e)}"><span class="need">${e}(${ELEM_HANJA[e]})</span><span class="syn-bar"><i style="width:${Math.min(100, fb.avg[e] * 2)}%"></i></span><span class="val">${fb.avg[e]}%</span></div>`).join("");
    const members = S.fam.people.map((p) => {
      const el = p.result.chart.elements;
      const stack = ELEMENTS.map((e) => `<i style="width:${el[e]}%; background:var(--el-${EL_KEY[e]})" title="${e} ${el[e]}%"></i>`).join("");
      return `<div class="fam-member-bar"><span class="small" style="font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">${esc(p.alias)}</span><span class="fam-stack" aria-label="${esc(p.alias)} 오행 비율">${stack}</span></div>`;
    }).join("");
    return `<section class="card">
      <div class="sec-head"><h3 class="sec-title">우리 가족 전체 오행 밸런스 <small>五行 均衡</small></h3><span class="sec-note">${fb.count}명 평균</span></div>
      <p class="small muted" style="margin:0 0 8px">가족 모두의 오행 비율을 합쳐 평균 낸 값입니다. 강한 기운은 가족의 공통 장점이고, 옅은 기운은 함께 보충하면 좋은 기운입니다.</p>
      ${bars}
      <div class="advice-grid" style="margin-top:8px">
        <div class="advice"><b>강한 기운 — ${esc(fb.strong.join(" · "))}</b><p>${esc(fb.advice.strong)}</p></div>
        <div class="advice tip"><b>옅은 기운 — ${esc(fb.weak.join(" · "))}</b><p>${esc(fb.advice.weak)}</p></div>
      </div>
      <div class="acc-sec"><h4>가족별 오행 비율</h4>${members}
        <div class="fam-legend">${ELEMENTS.map((e) => `<span><i class="el-dot" style="background:var(--el-${EL_KEY[e]})"></i> ${e}(${ELEM_HANJA[e]})</span>`).join("")}</div>
      </div>
    </section>`;
  }

  function renderFamily() {
    const host = $("#panel-family"); if (!host) return;
    ensureBasePerson();
    const people = S.fam.people;
    const baseCard = people.length ? people.map((p, i) => `<div class="person-chip">
        <div class="pc-main"><b>${esc(p.alias)}</b> <span class="badge" style="min-height:24px;padding:0 8px;font-size:12.5px">${p.relation === "me" ? "기준 인물" : REL_LABEL[p.relation]}</span><span>${esc(p.result.chart.day_master.label)} · ${esc(p.result.chart.gyeokguk.name)} · ${esc(p.result.chart.strength.verdict)} · 용신 ${esc(p.result.yong.primary.label)} · 양 ${esc(p.result.meta.solar)}</span><span class="pc-corr">${esc(famCorrectionText(p))}</span></div>
        ${p.relation === "me" ? "" : `<button type="button" class="mini-x" data-action="fam-del" data-pid="${esc(p.pid)}" aria-label="${esc(p.alias)} 삭제">✕</button>`}
      </div>`).join("") : `<p class="muted small" style="margin:0">아직 기준 인물이 없습니다. 명식표에서 내 사주를 먼저 보거나, 아래에서 가족을 바로 추가해 보세요.</p>`;
    const savedChips = S.saved.length ? `<div class="saved-box" style="margin-top:8px"><div class="sec-note" style="font-weight:700">저장된 사주에서 추가</div><div class="saved-chips">${S.saved.map((sp) => `<button type="button" class="chip" data-action="fam-add-saved" data-id="${esc(sp.id)}">＋ ${esc(sp.name)} <small class="muted">${esc((sp.input && sp.input.date) || "")}</small></button>`).join("")}</div></div>` : "";
    host.innerHTML = `
    <section class="card">
      <div class="sec-head"><h2 class="sec-title">가족 궁합 <small>家族 宮合</small></h2><span class="sec-note">최대 5명 (기준 인물 포함)</span></div>
      <p class="fam-intro" style="margin:0 0 8px">기준 인물(나)과 가족을 더해 천간 합·충, 지지 합·충·형·원진, <b>오행 상호 보완도</b>, <b>조후 균형</b>, 관계별 소통법을 풀어 드립니다. [저장하기]를 누른 사주만 이 브라우저에 보관됩니다.</p>
      <div class="sec-note" style="font-weight:800; margin:4px 0">우리 가족 (${people.length}/5)</div>
      <div class="fam-list">${baseCard}</div>
      ${savedChips}
      <details class="fam-add" ${S.fam.addOpen ? "open" : ""} id="fam-add-box">
        <summary>＋ 가족 구성원 추가하기</summary>
        <div class="form-grid" style="margin-top:8px">
          <div class="field"><label for="fam-relation">관계</label><select class="inp" id="fam-relation">${famRelationOptions("spouse")}</select></div>
          <div class="field"><label for="fam-alias">별칭 (예: 남편, 첫째)</label><input class="inp" id="fam-alias" type="text" maxlength="20" placeholder="별칭" autocomplete="off"></div>
          <div class="field"><label for="fam-date">생년월일</label><input class="inp" id="fam-date" type="date" min="1900-01-01" max="2050-12-31"></div>
          <div class="field"><label for="fam-cal">양력 / 음력</label><select class="inp" id="fam-cal"><option value="solar">양력</option><option value="lunar">음력 (평달)</option><option value="leap">음력 (윤달)</option></select></div>
          <div class="field"><label for="fam-time">태어난 시간 (모르면 비움)</label><input class="inp" id="fam-time" type="time"></div>
          <div class="field"><label for="fam-gender">성별</label><select class="inp" id="fam-gender"><option value="female">여성</option><option value="male">남성</option></select></div>
          <div class="field span2"><label class="field-label" for="fam-city">태어난 도시 · 보정</label><select class="inp" id="fam-city">${cityOptionsHtml("seoul")}</select>
            <div class="toggles"><label class="check"><input type="checkbox" id="fam-taiyang"> 시태양시</label><label class="check"><input type="checkbox" id="fam-yajasi" checked> 야자시/조자시</label><label class="check"><input type="checkbox" id="fam-unknown"> 시간 모름</label></div></div>
        </div>
        <div class="btn-row"><button type="button" class="btn primary" data-action="fam-add" ${S.fam.busy ? "disabled" : ""}>${S.fam.busy ? "궁합 계산 중…" : "추가하고 궁합 보기"}</button></div>
      </details>
      ${S.fam.error ? `<div class="err-box" style="margin-top:8px">${esc(S.fam.error)}</div>` : ""}
    </section>
    ${compatDetailHtml()}
    ${familyBalanceHtml()}`;
    const addBox = $("#fam-add-box", host); if (addBox) addBox.addEventListener("toggle", () => { S.fam.addOpen = addBox.open; });
    const sa = $("#fam-sel-a", host), sb = $("#fam-sel-b", host);
    if (sa) sa.addEventListener("change", () => { S.fam.selA = +sa.value; renderFamily(); });
    if (sb) sb.addEventListener("change", () => { S.fam.selB = +sb.value; renderFamily(); });
  }

  // ══════════════════════════════════════════════
  //  바텀시트 (용어사전 · 일진 달력)
  // ══════════════════════════════════════════════
  function openTermSheet(key) {
    const g = G[key];
    if (!g) return;
    S.sheet = { type: "term", key };
    renderSheet();
  }
  function closeSheet() {
    S.sheet = null; S.cal = null;
    const root = $("#sheet-root"); if (root) root.innerHTML = "";
  }
  function renderTermSheetHtml(key) {
    const g = G[key];
    return `<div class="sheet-backdrop" data-action="sheet-backdrop">
      <div class="sheet term-sheet" role="dialog" aria-modal="true" aria-label="${esc(key)} 뜻풀이">
        <div class="sheet-head"><div class="sh-title"><span class="cat">사주 용어</span><h3>${esc(key)}</h3>${g.h ? `<div class="hanja">${esc(g.h)}</div>` : `<div class="hanja" style="height:4px"></div>`}</div><button type="button" class="iconbtn" data-action="close-sheet" aria-label="닫기">✕</button></div>
        <div class="short">${esc(g.s)}</div>
        <div class="body">${esc(g.b)}</div>
      </div>
    </div>`;
  }

  function renderCopySheetHtml(title, text) {
    return `<div class="sheet-backdrop" data-action="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-head"><div class="sh-title"><h3>${esc(title)}</h3><div class="sh-sub">아래 글을 길게 눌러 전체 선택 → 복사하거나, [전체 선택]을 누르세요.</div></div><button type="button" class="iconbtn" data-action="close-sheet" aria-label="닫기">✕</button></div>
        <textarea id="copy-area" class="copy-area" readonly rows="10">${esc(text)}</textarea>
        <div class="btn-row"><button type="button" class="btn primary" data-action="copy-select-all">전체 선택</button><button type="button" class="btn" data-action="copy-try">복사해 보기</button></div>
      </div>
    </div>`;
  }

  function renderHelpSheetHtml() {
    return `<div class="sheet-backdrop" data-action="sheet-backdrop">
      <div class="sheet help-sheet" role="dialog" aria-modal="true" aria-label="보정값 안내">
        <div class="sheet-head">
          <div class="sh-title"><span class="cat">추가 보정값</span><h3>태어난 도시 · 시태양시 · 야자시/조자시</h3></div>
          <button type="button" class="iconbtn" data-action="close-sheet" aria-label="닫기">✕</button>
        </div>
        <div class="hs">
          <h4>태어난 도시 — 지역시 보정</h4>
          <p>우리나라 표준시는 동경 135도 기준인데, 서울은 동경 127도 부근이라 해가 시계보다 약 32분 늦게 움직입니다. 태어난 도시를 고르면 그 지역의 경도 차이만큼 시각을 뒤로 돌려 시주와 일주 경계를 정합니다.</p>
          <div class="ex">서울 -32분 · 인천 -33분 · 부산 -24분 · 제주 -34분<br>‘표준시 그대로’를 고르면 보정하지 않습니다.</div>
          <h4>시태양시 — 진태양시 · 균시차</h4>
          <p>시태양시는 지구에서 보이는 태양의 위치를 기준으로 한 시간으로, 앙부일구 같은 해시계가 그 예입니다. 지금 쓰는 표준시는 태양의 1년 평균 움직임으로 만든 평균 태양시라, 날짜마다 실제 태양과 ±16분 안팎 차이(균시차)가 생깁니다.</p>
          <p>켜면 선택한 도시의 지역시 보정에 그날의 균시차를 더해 시주를 계산합니다. 과거 해시계로 본 고전 방식에 더 가깝습니다.</p>
          <h4>야자시 / 조자시</h4>
          <p>전통적으로 하루는 자시(子時)에 시작해 해시(亥時)에 끝나고, 자시는 밤 11시부터 새벽 1시까지로 자정을 걸칩니다. 이 가운데 자정 전 한 시간(23:00~23:59)을 야자시, 자정 뒤 한 시간(00:00~00:59)을 조자시라고 부릅니다.</p>
          <p><b>켜짐(야자시/조자시 분리)</b> — 날이 바뀌는 때를 자정으로 봅니다. 23시대(야자시)에는 일주를 전날 그대로 두고 시주만 자시로 계산하며, 00시(조자시)부터 다음 날 일주가 됩니다.</p>
          <p><b>꺼짐(전통 자시)</b> — 자시가 시작되는 23:00부터 바로 다음 날 일주로 바뀝니다.</p>
          <p>시주 천간은 두 기준 모두 자시가 속한 날(다음 날)의 일간으로 정합니다(오자둔·시두법). 보정된 시각은 시주와 자정 전후 일주에 쓰이고, 연주·월주(절기 경계)와 대운은 실제 출생 시각을 기준으로 합니다.</p>
        </div>
      </div>
    </div>`;
  }

  function monthPillarInfo(y, m, d) {
    const cp = SajuCore.computePillars(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, 720);
    return { yearKo: ["갑","을","병","정","무","기","경","신","임","계"][cp.year.gan] + ["자","축","인","묘","진","사","오","미","신","유","술","해"][cp.year.zhi],
      monthKo: ["갑","을","병","정","무","기","경","신","임","계"][cp.month.gan] + ["자","축","인","묘","진","사","오","미","신","유","술","해"][cp.month.zhi] };
  }

  function calendarSheetHtml() {
    const cal = S.cal;
    const { year, month } = cal;
    const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const firstInfo = monthPillarInfo(year, month, 1);
    const lastInfo = monthPillarInfo(year, month, dim);
    const subtitle = `${firstInfo.yearKo}년 ${firstInfo.monthKo}월${firstInfo.monthKo !== lastInfo.monthKo ? ` ~ ${lastInfo.monthKo}월` : ""}`;
    const terms = SajuCore.termsOfMonth(year, month);
    const termMap = {};
    terms.forEach((t) => { termMap[`${t.m}-${t.d}`] = `${t.name} ${t.text}`; });
    let cells = "";
    for (let i = 0; i < firstDow; i++) cells += `<div class="cal-cell empty" aria-hidden="true"></div>`;
    for (let d = 1; d <= dim; d++) {
      const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
      const gz = SajuCore.dayGanzhi(year, month, d);
      const li = SajuCore.solarToLunar(year, month, d);
      const lunarTxt = li && li.month ? `${li.month}.${li.day}` : "";
      const term = termMap[`${month}-${d}`];
      const isToday = (() => { const n = new Date(); return n.getFullYear() === year && n.getMonth() + 1 === month && n.getDate() === d; })();
      cells += `<button type="button" class="cal-cell ${dow === 0 ? "sun" : ""} ${dow === 6 ? "sat" : ""} ${isToday ? "today" : ""}" data-action="cal-day" data-d="${d}" aria-pressed="${cal.selDay === d}" aria-label="${month}월 ${d}일 ${gz.ko}일 ${term ? term : ""}">
        <span class="cd">${d}</span><span class="cg">${esc(gz.ko)}</span><span class="ch">${esc(gz.han)}</span><span class="cl">${esc(lunarTxt)}</span>${term ? `<span class="ct">${esc(term)}</span>` : ""}
      </button>`;
    }
    let detail = `<span class="muted">날짜를 누르면 그날 일진의 오행과 내 일주와의 관계(합·충·귀인)를 보여 줍니다.</span>`;
    if (cal.selDay) {
      const d = cal.selDay;
      const dow = ["일", "월", "화", "수", "목", "금", "토"][new Date(Date.UTC(year, month - 1, d)).getUTCDay()];
      const gz = SajuCore.dayGanzhi(year, month, d);
      const li = SajuCore.solarToLunar(year, month, d);
      const term = termMap[`${month}-${d}`];
      let extra = "";
      if (S.result && S.result.ok) {
        const f = SajuCore.dayFortune(gz, S.result.chart);
        const rels = f.relations.map((r) => `<span class="badge ${["천을귀인", "문창귀인"].includes(r.kind) ? "" : ""}">${esc(r.kind)} · ${esc(r.detail)}</span>`).join("");
        extra = `<div style="margin-top:4px">일간에게 <b>${esc(f.sipsin || "")}</b> · 내 일주(${esc(S.result.chart.ilju.ganzhi_ko)})와의 관계</div><div class="rels">${rels || `<span class="muted small">두드러진 합·충 없이 무난한 날</span>`}</div>`;
      }
      detail = `<b>${month}월 ${d}일 (${dow}) · ${esc(gz.ko)}(${esc(gz.han)})일</b>
        <div>천간 ${esc(gz.stem_elem)}(${ELEM_HANJA[gz.stem_elem]}) · 지지 ${esc(gz.branch_elem)}(${ELEM_HANJA[gz.branch_elem]}) · 음력 ${li.month ? `${li.leap ? "윤" : ""}${li.month}.${li.day}` : "-"}${term ? ` · ${esc(term)}` : ""}</div>${extra}`;
    }
    return `<div class="sheet-backdrop" data-action="sheet-backdrop">
      <div class="sheet cal" role="dialog" aria-modal="true" aria-label="일진 달력 ${year}년 ${month}월">
        <div class="sheet-head">
          <button type="button" class="iconbtn" data-action="cal-prev" aria-label="이전 달">‹</button>
          <div class="sh-title" style="text-align:center"><h3>${year}년 ${month}월</h3><div class="sh-sub">${esc(subtitle)}</div></div>
          <button type="button" class="iconbtn" data-action="cal-next" aria-label="다음 달">›</button>
          <button type="button" class="iconbtn" data-action="close-sheet" aria-label="닫기">✕</button>
        </div>
        <div class="cal-dow"><span class="sun">일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span class="sat">토</span></div>
        <div class="cal-grid">${cells}</div>
        <div class="cal-detail">${detail}</div>
        <p class="psheet-note">일진은 자정 기준 60갑자, 음력은 KARI 음양력 기준, 절기·중기는 한국천문연구원(KASI) 공표와 1분 안쪽으로 맞춘 태양 황경 계산값입니다.</p>
      </div>
    </div>`;
  }

  function renderSheet() {
    const root = $("#sheet-root"); if (!root) return;
    if (S.sheet && S.sheet.type === "term") root.innerHTML = renderTermSheetHtml(S.sheet.key);
    else if (S.sheet && S.sheet.type === "help") root.innerHTML = renderHelpSheetHtml();
    else if (S.sheet && S.sheet.type === "copy") root.innerHTML = renderCopySheetHtml(S.sheet.title, S.sheet.text);
    else if (S.cal) root.innerHTML = calendarSheetHtml();
    else { root.innerHTML = ""; return; }
    const closeBtn = root.querySelector('[data-action="close-sheet"]');
    if (S.sheet && S.sheet.type === "copy") {
      const ta = root.querySelector("#copy-area");
      if (ta) setTimeout(() => { try { ta.focus(); ta.setSelectionRange(0, ta.value.length); } catch (e) {} }, 40);
    } else if (closeBtn) setTimeout(() => closeBtn.focus(), 30);
  }

  // ══════════════════════════════════════════════
  //  탭 · 이벤트 · 초기화
  // ══════════════════════════════════════════════
  const TABS = [["chart", "명식표"], ["classics", "5대 고전"], ["questions", "15문항"], ["family", "가족 궁합"]];
  function renderTabs() {
    const host = $("#tabbar"); if (!host) return;
    host.innerHTML = TABS.map(([k, label]) => `<button type="button" role="tab" data-action="go-tab" data-tab="${k}" aria-selected="${S.tab === k}" id="tab-${k}">${label}</button>`).join("");
  }
  function switchTab(tab, force) {
    if (!TABS.some((t) => t[0] === tab)) tab = "chart";
    S.tab = tab;
    $$("#tabbar button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
    ["chart", "classics", "questions", "family"].forEach((k) => { const p = $("#panel-" + k); if (p) p.hidden = k !== tab; });
    if (force || tab === "chart") renderChart();
    if (tab === "classics") renderClassics();
    if (tab === "questions") renderQuestions();
    if (tab === "family") renderFamily();
    persistSession();
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  async function runAnalyze() {
    if (!S.input.date) { S.error = "생년월일을 입력해 주세요."; renderChartResultOnly(); return; }
    if (!S.input.time_unknown && !S.input.time) S.input.time_unknown = true;
    S.loading = true; S.error = ""; S.selDaeun = null; S.selYear = null; S.selMonth = null; S.selInter = null;
    renderChartResultOnly();
    let res;
    try { res = await analyze(S.input); } catch (e) { res = { ok: false, error: "계산 중 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요." }; }
    S.loading = false;
    if (!res || !res.ok) { S.error = (res && res.error) || "계산하지 못했어요."; renderChartResultOnly(); return; }
    S.result = res;
    S.formCollapsed = true;
    persistSession();
    renderChart();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetAll() {
    S.input = defaultInput();
    S.result = null; S.error = ""; S.formCollapsed = false; S.selDaeun = null; S.selYear = null; S.selMonth = null; S.selInter = null; S.openQ = null; S.openClassic = 0;
    try { sessionStorage.removeItem(SESS_KEY); } catch (e) {}
    renderChart();
    toast("입력과 결과를 비웠어요");
  }

  function openCalendar(year, month) {
    if (month < 1) { month = 12; year -= 1; }
    if (month > 12) { month = 1; year += 1; }
    if (year < 1899) year = 1899; if (year > 2051) year = 2051;
    S.cal = { year, month, selDay: S.cal && S.cal.year === year && S.cal.month === month ? S.cal.selDay : null };
    S.sheet = null;
    renderSheet();
  }

  document.addEventListener("click", async (e) => {
    const termEl = e.target.closest && e.target.closest("[data-term]");
    if (termEl && termEl.dataset.term) { e.preventDefault(); openTermSheet(termEl.dataset.term); return; }
    const a = e.target.closest && e.target.closest("[data-action]");
    if (!a) return;
    const act = a.dataset.action;
    if (act === "sheet-backdrop") { if (e.target === a) closeSheet(); return; }
    if (act === "close-sheet") { closeSheet(); return; }
    if (act === "open-help") { S.sheet = { type: "help" }; S.cal = null; renderSheet(); return; }
    if (act === "edit-input") { S.formCollapsed = false; renderChart(); const fd = $("#f-date"); if (fd && !S.input.date) { try { fd.focus(); } catch (err) {} } return; }
    if (act === "go-tab") { switchTab(a.dataset.tab); return; }
    if (act === "set-cal") {
      S.input.lunar = a.dataset.cal !== "solar"; S.input.leap = a.dataset.cal === "leap";
      $$('#input-card [data-action="set-cal"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.cal === a.dataset.cal));
      return;
    }
    if (act === "set-gender") {
      S.input.gender = a.dataset.g; $$('#input-card [data-action="set-gender"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.g === a.dataset.g));
      return;
    }
    if (act === "run") { runAnalyze(); return; }
    if (act === "save-profile") {
      if (!S.input.date) { toast("생년월일을 먼저 입력해 주세요"); return; }
      const name = S.input.name.trim() || "이름 없는 사주";
      if (S.saved.some((p) => p.name === name && p.input.date === S.input.date)) { toast("이미 같은 이름·생일의 사주가 저장되어 있어요"); return; }
      const rec = saveProfile(name, Object.assign({}, S.input));
      if (rec) { renderChart(); toast(`‘${name}’을(를) 브라우저에 저장했어요`); }
      return;
    }
    if (act === "load-saved") {
      const p = S.saved.find((x) => x.id === a.dataset.id); if (!p) return;
      S.input = normInput(p.input, p.name);
      S.result = null; S.formCollapsed = false; renderChart(); await runAnalyze();
      return;
    }
    if (act === "del-saved") { deleteProfile(a.dataset.id); renderChart(); toast("삭제했어요"); return; }
    if (act === "clear-saved") {
      if (!S.armedClearSaved) { S.armedClearSaved = true; renderChart(); setTimeout(() => { S.armedClearSaved = false; if (S.tab === "chart") renderChart(); }, 3500); }
      else { clearAllProfiles(); S.armedClearSaved = false; renderChart(); toast("저장된 사주를 모두 비웠어요"); }
      return;
    }
    if (act === "reset-all") { resetAll(); return; }
    if (act === "inter-chip") { S.selInter = (S.selInter === a.dataset.cat) ? null : a.dataset.cat; renderChartResultOnly(); return; }
    if (act === "pick-daeun") { S.selDaeun = +a.dataset.k; S.selYear = null; S.selMonth = null; renderChartResultOnly(); return; }
    if (act === "pick-year") { S.selYear = +a.dataset.k; renderChartResultOnly(); return; }
    if (act === "open-cal") { openCalendar(+a.dataset.year, +a.dataset.month); return; }
    if (act === "cal-prev") { openCalendar(S.cal.year, S.cal.month - 1); return; }
    if (act === "cal-next") { openCalendar(S.cal.year, S.cal.month + 1); return; }
    if (act === "cal-day") { S.cal.selDay = +a.dataset.d; renderSheet(); return; }
    if (act === "toggle-classic") { const i = +a.dataset.i; S.openClassic = (S.openClassic === i) ? -1 : i; renderClassics(); const el = $("#classic-" + i); if (el) el.scrollIntoView({ block: "nearest" }); return; }
    if (act === "jump-classic") { S.openClassic = +a.dataset.i; renderClassics(); const el = $("#classic-" + a.dataset.i); if (el) el.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (act === "toggle-q") { const n = +a.dataset.n; S.openQ = (S.openQ === n) ? null : n; renderQuestions(); return; }
    if (act === "copy-full") { if (S.result) { if (IS_WEB) copyText(S.result.full_prompt, "15문항 완전체 프롬프트 + 원국을 복사했어요"); else openCopySheet("15문항 완전체 프롬프트 + 사주 원국", S.result.full_prompt); } return; }
    if (act === "copy-q") { const q = S.result && S.result.questions.find((x) => x.n === +a.dataset.n); if (q) { if (IS_WEB) copyText(q.prompt, `${q.n}번 질문 프롬프트를 복사했어요`); else openCopySheet(`${q.n}번 질문 프롬프트`, q.prompt); } return; }
    if (act === "copy-select-all") { const ta = $("#copy-area"); if (ta) { ta.focus(); ta.select(); try { ta.setSelectionRange(0, ta.value.length); } catch (e) {} toast("전체 선택했어요 — 길게 눌러 복사해 주세요"); } return; }
    if (act === "copy-try") { if (S.sheet && S.sheet.type === "copy") copyText(S.sheet.text, "복사했어요").then((ok) => { if (!ok) { const ta = $("#copy-area"); if (ta) { ta.focus(); ta.select(); } } }); return; }
    if (act === "fam-add") {
      const f = famInputFromForm();
      if (!f.input.date) { toast("생년월일을 입력해 주세요"); return; }
      await addFamilyPerson(f.relation, f.alias, f.input);
      return;
    }
    if (act === "fam-add-saved") {
      const sp = S.saved.find((x) => x.id === a.dataset.id); if (!sp) return;
      const rel = (($("#fam-relation") || {}).value) || "spouse";
      const input = normInput(sp.input, "");
      if (S.fam.people.length >= 5) { toast("가족은 기준 인물 포함 최대 5명까지 볼 수 있어요"); return; }
      S.fam.busy = true; renderFamily();
      const res = await analyze(input);
      S.fam.busy = false;
      if (!res || !res.ok) { S.fam.error = (res && res.error) || "계산하지 못했어요"; renderFamily(); return; }
      S.fam.people.push(makePerson(rel, sp.name, input, res));
      S.fam.selA = 0; S.fam.selB = S.fam.people.length - 1;
      persistFamilySession(); renderFamily();
      toast(`‘${sp.name}’을(를) ${REL_LABEL[rel]}로 추가했어요`);
      return;
    }
    if (act === "fam-del") {
      const pid = a.dataset.pid;
      S.fam.people = S.fam.people.filter((p) => p.pid !== pid);
      S.fam.selA = 0; S.fam.selB = Math.min(1, Math.max(0, S.fam.people.length - 1));
      persistFamilySession(); renderFamily(); return;
    }
  });

  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (S.sheet || S.cal)) closeSheet(); });

  function init() {
    if (IS_WEB) document.body.classList.add("web");
    const root = $("#app-root");
    if (!root) return;
    root.innerHTML = `<nav class="tabbar" id="tabbar" role="tablist" aria-label="사주 명리관 메뉴"></nav>
      <section id="panel-chart" role="tabpanel" aria-labelledby="tab-chart"></section>
      <section id="panel-classics" role="tabpanel" aria-labelledby="tab-classics" hidden></section>
      <section id="panel-questions" role="tabpanel" aria-labelledby="tab-questions" hidden></section>
      <section id="panel-family" role="tabpanel" aria-labelledby="tab-family" hidden></section>`;
    S.saved = loadSaved();
    S.online = !IS_WEB ? true : true;
    renderTabs();
    switchTab(S.tab || "chart", true);
    if (IS_WEB) { const at = document.querySelector(".web-tabs .tab.active"); if (at) at.scrollIntoView({ inline: "center", block: "nearest" }); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
