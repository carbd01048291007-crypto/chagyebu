/* 처음 쓰는 기사님용 따라하기 안내 — 손가락이 가리키는 곳을 누르며 배운다.
   연습하는 동안의 기록은 저장하지 않고, 끝나면 원래 기록으로 되돌린다. */
const Tutorial = (() => {
  const css = document.createElement('style');
  css.textContent = `
#tut{position:fixed;inset:0;z-index:50;touch-action:none;overscroll-behavior:contain}
#tut .hole{position:absolute;border-radius:18px;box-shadow:0 0 0 4px #ffd60a,0 0 0 9999px rgba(10,16,32,.74);pointer-events:none}
#tut .hole.tap{animation:tutRing 1.1s ease-in-out infinite}
#tut .hand{position:absolute;font-size:52px;line-height:1;pointer-events:none;filter:drop-shadow(0 2px 4px rgba(0,0,0,.5))}
#tut .hand.up{animation:tutUp .8s ease-in-out infinite alternate}#tut .hand.down{animation:tutDn .8s ease-in-out infinite alternate}
#tut .say{position:absolute;left:14px;right:14px;max-width:480px;margin:0 auto;background:#fff;color:var(--ink);border-radius:16px;padding:16px;box-shadow:0 6px 24px rgba(0,0,0,.35)}
#tut .say h4{margin:0 0 6px;font-size:19px}#tut .say p{margin:0;font-size:16px;line-height:1.5;word-break:keep-all}
#tut .say .act{color:var(--blue);font-weight:800;margin-top:8px}
#tut .ft{display:flex;align-items:center;justify-content:space-between;margin-top:12px;gap:8px}
#tut .ft span{font-size:13px;color:var(--sub)}
#tut .ft button{border:0;border-radius:10px;min-height:44px;padding:0 16px;font-size:16px;font-weight:700}
#tut .skip{background:none;color:var(--sub);padding:0 8px!important}#tut .next{background:var(--blue);color:#fff}
@keyframes tutUp{from{transform:translateY(0)}to{transform:translateY(12px)}}@keyframes tutDn{from{transform:translateY(0)}to{transform:translateY(-12px)}}
@keyframes tutRing{50%{box-shadow:0 0 0 8px #ffd60a,0 0 0 9999px rgba(10,16,32,.74)}}
@media (prefers-reduced-motion:reduce){#tut *{animation:none!important}}`;
  document.head.appendChild(css);

  const closeSheets = () => $$('.sheet').forEach(s => s.classList.remove('show'));
  const demoTrip = () => {
    const app = DB.settings.apps.some(a => a.name === '로지') ? '로지' : DB.settings.apps[0].name;
    openTrip(null, { _ocr: true, kind: '탁송', app, fare: 80000, fee: 16000, from: '안성시 일죽면', to: '평택시 이화로', memo: '연습용' });
    const b = $('#ocrBox'); b.classList.remove('hide'); b.innerHTML = `✅ 캡처에서 <b>80,000원</b> · ${app}을(를) 읽었어요. <b>(연습 화면)</b>`;
  };
  // at: 가리킬 곳, tap: 눌러야 넘어감, go: 누른 뒤 할 일, pre: 보여 주기 전 준비
  // when: 이 조건일 때만 보여 줌, leave: 누르면 안내를 끝내고 실제로 하는 일
  const ALL = [
    { h: '👋 처음 오셨어요?', p: '손가락이 가리키는 곳을 따라 누르면, <b>1분</b>이면 다 배워요.<br>연습이라서 실제 기록에는 저장되지 않아요.', next: '시작하기' },
    { at: '#fabCap', tap: 1, pre: () => { closeSheets(); showTab('home'); setMode('day'); }, h: '① 콜카드 캡처', p: '콜이 끝나면 <b>콜카드 화면을 캡처</b>하고 이 버튼을 눌러요. 갤러리에서 캡처를 고르면 글자를 읽어 줘요.', a: '여기를 눌러 보세요', go: demoTrip },
    { at: '#tFare', pre: () => { if (!$('#tripSheet').classList.contains('show')) demoTrip(); }, h: '② 금액이 자동으로 들어와요', p: '운행료, 수수료, 출발지, 도착지를 읽어서 채워요. <b>맞는지 한 번 보고</b>, 틀리면 눌러서 고치면 돼요.' },
    { at: '#tMove', h: '③ 교통비', p: '버스·지하철·택시비를 넣어요. 탁송은 아래 <b>도로비</b> 칸에 고속도로 통행료도 넣어요. 없으면 비워 두세요.' },
    { at: '#tSave', tap: 1, h: '④ 저장', p: '다 맞으면 저장해요.', a: '저장을 눌러 보세요', go: () => { DB.trips.push({ id: 'tut', kind: '탁송', app: T.app, fare: 80000, fee: 16000, move: 0, moveType: '대중교통', t: ymd(cur) + 'T12:00', from: '안성시 일죽면', to: '평택시 이화로', memo: '연습용', order: '' }); closeSheets(); render(); } },
    { at: '.hero', pre: () => { closeSheets(); showTab('home'); setMode('day'); }, h: '⑤ 내 손에 남는 돈', p: '운행료에서 수수료와 경비를 뺀 <b>진짜 순수익</b>과 수익률이 바로 나와요.' },
    { at: '#kindTbl', h: '대리와 탁송을 따로 봐요', p: '오늘 대리운전과 탁송을 <b>각각 몇 콜</b> 했고 <b>얼마씩</b> 벌었는지 나와요. 월별, 연도별로도 볼 수 있어요.' },
    { at: '#fabTrip', h: '캡처가 없을 때는', p: '<b>+ 운행</b>을 눌러서 금액을 직접 넣어도 돼요.' },
    { at: '#fabExp', tap: 1, h: '⑥ 경비 넣기', p: '식비, 주유, 도로비처럼 쓴 돈은 여기에 넣어요.', a: '여기를 눌러 보세요', go: () => openExp() },
    { at: '#eCats', pre: () => { if (!$('#expSheet').classList.contains('show')) openExp(); }, h: '항목을 고르고 금액을 넣어요', p: '항목을 고르고, 금액을 넣고, 맨 아래 <b>저장</b>을 누르면 끝이에요.' },
    { at: '#modeSeg [data-m="month"]', tap: 1, pre: () => { closeSheets(); showTab('home'); setMode('day'); }, h: '⑦ 한 달 정산', p: '하루, 월별, 연도별로 바꿔서 볼 수 있어요.', a: '월별을 눌러 보세요', go: () => setMode('month') },
    { at: '#aiBar', pre: () => { closeSheets(); showTab('home'); setMode('day'); }, h: '지난 콜 찾기', p: '전에 했던 콜을 찾을 때 눌러요. <b>청주에서 인천</b>처럼 적거나, <b>마이크</b>를 누르고 말하면 그 콜을 찾아 줘요.' },
    { at: 'nav [data-t="ana"]', tap: 1, h: '⑧ 내 분석', p: '기록이 쌓이면 나한테 <b>많이 남는 시간, 요일, 동네</b>를 알려 줘요.', a: '여기를 눌러 보세요', go: () => showTab('ana') },
    { at: 'nav [data-t="calc"]', tap: 1, h: '⑨ 요금 계산기', p: '콜을 잡기 전에 <b>얼마가 남는지</b> 계산해 볼 수 있어요.', a: '여기를 눌러 보세요', go: () => showTab('calc') },
    { at: '#cFrom', pre: () => showTab('calc'), h: '출발지와 도착지를 넣어요', p: '거리를 찾아서 보통 요금을 알려 줘요. 통행료와 돌아오는 교통비를 넣으면 <b>내 손에 남는 돈</b>이 나와요.' },
    { at: 'nav [data-t="set"]', tap: 1, h: '⑩ 설정', p: '처음에 <b>한 번만</b> 맞춰 두면 돼요.', a: '설정을 눌러 보세요', go: () => showTab('set') },
    { at: '#setFixed', pre: () => showTab('set'), h: '보험료와 프로그램비', p: '매달 나가는 돈을 <b>내 금액으로</b> 넣어 주세요. 날마다 나눠서 자동으로 빠져요.' },
    { at: '#bakBtn', pre: () => showTab('set'), h: '⑪ 백업', p: '기록은 이 폰 안에만 있어요. 일주일에 한 번 알려 드리면 <b>백업 파일</b>을 저장해 두세요.' },
    { at: '#installBtn', tap: 1, when: () => !isApp && (isIOS || isAnd || !!deferred), pre: () => { closeSheets(); showTab('home'); setMode('day'); showInst(true); },
      h: '⑫ 바탕화면에 바로가기 설치하기', p: '휴대폰 바탕화면에 <b>차계부 그림</b>을 만들어 두는 거예요. 다음부터는 그 그림만 누르면 바로 열려요.<br>' + (isIOS ? '아이폰은 버튼을 누르면 설치 순서를 알려 줘요.' : notChrome ? '누르면 크롬이 열려요. 거기서 <b>설치하기</b>를 한 번 더 누르세요.' : '누른 뒤 <b>[설치]</b>를 한 번 더 누르면 끝이에요.'),
      a: '설치하기를 눌러 보세요', next: '나중에', leave: () => { showTab('home'); showInst(true); scrollTo(0, 0); $('#installBtn').click(); } },
    { pre: () => { showTab('home'); setMode('day'); }, h: '🎉 다 배우셨어요!', p: '이제 콜카드를 캡처해서 첫 기록을 남겨 보세요.<br>다시 보고 싶으면 맨 위 <b>사용법</b>을 누르세요.', next: '차계부 쓰기', end: 1 }
  ];

  let STEPS = ALL, el = null, i = 0, backup = null, locked = false;
  function start() {
    if (el) return;
    STEPS = ALL.filter(s => !s.when || s.when());
    backup = { db: JSON.stringify(DB), tab: $('nav button.on').dataset.t };
    window.TUT_ON = true; capQueue = []; cur = workToday();
    el = document.createElement('div'); el.id = 'tut'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '사용법 안내');
    document.body.appendChild(el); document.body.style.overflow = 'hidden';
    el.onclick = e => {
      if (locked) return;
      if (e.target.closest('.skip')) return stop();
      const s = STEPS[i];
      if (e.target.closest('.next')) return advance();
      if (s.tap && s.at) { const r = $(s.at).getBoundingClientRect(), m = 10; if (e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) { if (s.leave) { stop(); s.leave(); } else advance(); } }
    };
    show(0);
  }
  function advance() { const s = STEPS[i]; if (s.end) return stop(); if (s.go) s.go(); show(i + 1); }
  function show(n) {
    i = n; const s = STEPS[i]; if (s.pre) s.pre();
    const t = s.at && $(s.at);
    if (t) t.scrollIntoView({ block: 'center', behavior: 'instant' });
    locked = true; setTimeout(() => { locked = false; }, 250); // 두 번 눌러 건너뛰는 것 막기
    el.innerHTML = `<div class="hole${s.tap ? ' tap' : ''}"></div><div class="hand"></div><div class="say" aria-live="polite"><h4>${s.h}</h4><p>${s.p}</p>${s.a ? `<p class="act">👉 ${s.a}</p>` : ''}
      <div class="ft">${s.end ? '<span></span>' : '<button class="skip">그만 보기</button>'}<span>${i + 1} / ${STEPS.length}</span><button class="next">${s.next || '다음'}</button></div></div>`;
    requestAnimationFrame(() => {
      place(); if (!el || !t) return;
      // 작은 폰: 설명이 누를 곳을 가리면 누를 곳을 위로 올림
      const h = el.querySelector('.hole').getBoundingClientRect(), b = el.querySelector('.say').getBoundingClientRect();
      if (b.top < h.bottom && b.bottom > h.top) { scrollBy({ top: t.getBoundingClientRect().top - 76, behavior: 'instant' }); place(); }
    });
  }
  function place() {
    if (!el) return;
    const s = STEPS[i], hole = el.querySelector('.hole'), hand = el.querySelector('.hand'), say = el.querySelector('.say'), H = innerHeight, sh = say.offsetHeight;
    const t = s.at && $(s.at);
    if (!t) { hole.style.cssText = 'left:50%;top:50%;width:0;height:0;border-radius:0;box-shadow:0 0 0 9999px rgba(10,16,32,.74)'; hand.style.display = 'none'; say.style.top = Math.max(12, (H - sh) / 2) + 'px'; return; }
    const r = t.getBoundingClientRect(), p = 5, top = Math.max(4, r.top - p), bot = Math.min(H - 4, r.bottom + p);
    hole.style.cssText = `left:${Math.max(4, r.left - p)}px;top:${top}px;width:${Math.min(innerWidth - 8, r.width + p * 2)}px;height:${bot - top}px`;
    const below = H - bot > top, hx = Math.min(innerWidth - 60, Math.max(8, r.left + r.width / 2 - 26)); // 빈자리가 넓은 쪽에 설명
    hand.textContent = below ? '👆' : '👇'; hand.className = 'hand ' + (below ? 'up' : 'down');
    hand.style.left = hx + 'px'; hand.style.top = (below ? bot + 6 : top - 60) + 'px';
    say.style.top = Math.min(H - sh - 8, Math.max(8, below ? bot + 76 : top - 76 - sh)) + 'px';
  }
  function stop() {
    const tab = backup.tab; DB = JSON.parse(backup.db); DB.settings.tutDone = true; window.TUT_ON = false; save();
    el.remove(); el = null; document.body.style.overflow = '';
    if (sessionStorage.getItem('noInst') === '1') showInst(false);
    closeSheets(); $('#ocrBox').classList.add('hide'); cur = workToday(); showTab(tab); setMode('day');
  }
  addEventListener('resize', () => el && place());
  return { start, get on() { return !!el; } };
})();
$('#tutBtn').onclick = () => Tutorial.start();
$('#tutBtn2').onclick = () => Tutorial.start();
// 처음 실행하면 사용법부터 보여 줌 (설치는 안내 마지막 단계에 있음).
// 단, 카톡 등에서 [설치하기]를 눌러 크롬으로 넘어온 경우(install=1)는 설치가 먼저, 설치 칸을 닫으면 사용법
if (!DB.settings.tutDone && !SHARED_OPEN) {
  const go = ms => setTimeout(() => { if (!DB.settings.tutDone && !$('.sheet.show')) Tutorial.start(); }, ms);
  if (!isApp && location.search.includes('install=1')) $('#installX').addEventListener('click', () => go(200));
  else go(300);
}
