// 오피넷 지역별 평균 기름값을 받아 oil_prices.json 으로 만든다. 인증키는 깃허브 비밀 값(OPINET_KEY)에만 있다.
import fs from 'fs';
const KEY = process.env.OPINET_KEY, OUT = process.argv[2], BASE = process.env.OPINET_BASE || 'https://www.opinet.co.kr/api/';
const NAME = { B027: '휘발유', B034: '고급휘발유', D047: '경유', K015: 'LPG' };
const stop = m => { console.error(m); process.exit(1); }; // 주소에 키가 들어 있어서 오류에 주소를 찍지 않는다
if (!KEY) stop('OPINET_KEY 가 없어요');
async function get(api, q = '') {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`${BASE}${api}.do?out=json&certkey=${encodeURIComponent(KEY)}${q}`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('응답 ' + r.status);
      const l = (await r.json())?.RESULT?.OIL; if (!Array.isArray(l) || !l.length) throw new Error('빈 결과'); return l;
    } catch (e) { if (i >= 2) stop(`${api} 실패: ${e.name === 'Error' ? e.message : e.name}`); await new Promise(r => setTimeout(r, 3000)); }
  }
}
const add = (o, x) => { const n = NAME[x.PRODCD], p = Math.round(+x.PRICE); if (n && p > 300 && p < 5000) o[n] = p; return o; };
const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), out = { d, src: '한국석유공사 오피넷', all: {}, sido: {} }, code = {};
for (const x of await get('avgAllPrice')) add(out.all, x);
for (const x of await get('avgSidoPrice')) if (x.SIDOCD !== '00' && x.SIDONM !== '전국') { code[x.SIDONM] = x.SIDOCD; add((out.sido[x.SIDONM] ||= { avg: {}, sg: {} }).avg, x); }
for (const [nm, cd] of Object.entries(code)) for (const x of await get('avgSigunPrice', '&sido=' + cd)) {
  const g = x.SIGUNNM.startsWith(nm + ' ') ? x.SIGUNNM.slice(nm.length + 1) : x.SIGUNNM; add(out.sido[nm].sg[g] ||= {}, x);
}
if (Object.keys(out.sido).length < 15 || !out.all.휘발유 || !out.all.경유) stop('받은 값이 모자라서 저장하지 않아요');
fs.writeFileSync(OUT, JSON.stringify(out)); console.log(`${d} 시·도 ${Object.keys(out.sido).length}곳, 시·군·구 ${Object.values(out.sido).reduce((n, s) => n + Object.keys(s.sg).length, 0)}곳`);
