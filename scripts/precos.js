// Atualiza precos.json com: ovo (CEASA Minas, Grande BH) e milho/soja (Agrolink, Patos de Minas).
// Roda sozinho no GitHub (Actions). Se um site falhar ou o dado parecer errado, mantém o preço anterior.
const fs = require('fs');
const cheerio = require('cheerio');

const ARQ = 'precos.json';
const URL_CEASA = 'https://minas1.ceasa.mg.gov.br/ceasainternet/cst_precosmaiscomumMG/cst_precosmaiscomumMG.php';
const URL_AGRO = 'https://www.agrolink.com.br/regional/mg/patos-de-minas/cotacoes';

let atual = {};
try { atual = JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch (e) {}
const log = [];
const limpa = s => String(s || '').replace(/\s+/g, ' ').trim();
const semAcento = s => limpa(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const numero = s => { let t = String(s).replace(/[^\d,.]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); const n = parseFloat(t); return isFinite(n) ? n : NaN; };
const dataISO = s => { const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (!m) return null; const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
const PRECO = /^\d{1,4}(\.\d{3})*,\d{2}$|^\d{1,4}\.\d{2}$/;

async function baixa(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GranjaTuiuiu/1.0; atualizacao diaria de precos)', 'Accept-Language': 'pt-BR' } });
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  let html = buf.toString('utf8');
  if (html.includes('�')) html = buf.toString('latin1');
  return html;
}
const linhas = $ => $('tr').toArray().map(tr => $(tr).children('td,th').toArray().map(td => limpa($(td).text())));

// ---------- OVO: CEASA Minas, coluna Grande BH ----------
async function ovo() {
  const $ = cheerio.load(await baixa(URL_CEASA));
  const L = linhas($);
  fs.mkdirSync('debug', { recursive: true });
  fs.writeFileSync('debug/ceasa.txt', L.filter(c => /BH|OVO|UNIDADE|PRODUTO|DATA|\d{2}\/\d{2}\/\d{4}/i.test(c.join(' '))).slice(0, 60).map(c => c.join(' | ')).join('\n'));
  // cabeçalho: linha que menciona "Grande BH" (ou "BH")
  let col = -1, cab = null;
  for (const c of L) { const i = c.findIndex(x => /GRANDE\s*B\.?\s*H|^BH$|BELO HORIZONTE/.test(semAcento(x))); if (i >= 0) { col = i; cab = c; break; } }
  const linha = L.find(c => /^OVOS?\b/.test(semAcento(c[0] || '')) && /30\s*DZ/.test(semAcento(c.join(' ')))) || L.find(c => /OVO/.test(semAcento(c.join(' '))) && /30\s*DZ/.test(semAcento(c.join(' '))));
  if (!linha) throw new Error('linha de OVOS 30 DZ não encontrada');
  let v = NaN;
  if (col >= 0 && cab) { const desloc = cab.length - linha.length; const x = linha[col - desloc]; if (x && PRECO.test(x)) v = numero(x); }
  if (!isFinite(v)) { const precos = linha.filter(x => PRECO.test(x)); if (precos.length) v = numero(precos[0]); } // Grande BH costuma ser a 1ª unidade
  let d = null;
  for (const c of [cab || [], ...L]) { for (const x of c) { if (/GRANDE\s*B\.?\s*H/.test(semAcento(x)) && dataISO(x)) { d = dataISO(x); break; } } if (d) break; }
  if (!d) { const m = $('body').text().match(/\d{2}\/\d{2}\/\d{4}/); d = m ? dataISO(m[0]) : null; }
  return { v, d, fonte: 'CEASA Minas - Grande BH - OVOS 30 DZ', faixa: [20, 2000] };
}

// ---------- MILHO e SOJA: Agrolink, Patos de Minas ----------
async function agrolink() {
  const $ = cheerio.load(await baixa(URL_AGRO));
  const L = linhas($);
  fs.mkdirSync('debug', { recursive: true });
  fs.writeFileSync('debug/agrolink.txt', L.filter(c => /MILHO|SOJA/i.test(c.join(' '))).slice(0, 40).map(c => c.join(' | ')).join('\n'));
  const pega = (nome, fonte, faixa) => {
    const c = L.find(r => semAcento(r.join(' ')).includes(semAcento(nome)) && /PATOS DE MINAS/.test(semAcento(r.join(' '))));
    if (!c) return { erro: `${nome} não encontrado` };
    const p = c.find(x => PRECO.test(x)); const d = c.map(dataISO).find(Boolean);
    return { v: p ? numero(p) : NaN, d, fonte, faixa };
  };
  return { milho: pega('Milho Seco Sc 60Kg', 'Agrolink - Patos de Minas (MG) - Milho Seco Sc 60Kg', [20, 300]),
           soja: pega('Soja em Grão Sc 60Kg', 'Agrolink - Patos de Minas (MG) - Soja em Grão Sc 60Kg', [50, 500]) };
}

function aplica(nome, r) {
  if (!r || r.erro) { log.push(`${nome}: não atualizado (${r ? r.erro : 'sem dado'})`); return; }
  const ant = atual[nome] || {};
  const [mn, mx] = r.faixa;
  if (!(r.v >= mn && r.v <= mx) || !r.d) { log.push(`${nome}: dado estranho (${r.v}, ${r.d}) — mantido ${ant.v}`); return; }
  if (ant.d && r.d < ant.d) { log.push(`${nome}: cotação do site (${r.d}) mais antiga que a gravada (${ant.d}) — mantido`); return; }
  if (ant.v === r.v && ant.d === r.d) { log.push(`${nome}: sem mudança (${r.v}, ${r.d})`); return; }
  atual[nome] = { v: r.v, d: r.d, fonte: r.fonte };
  log.push(`${nome}: ${ant.v ?? '-'} → ${r.v} (cotação ${r.d})`);
}

(async () => {
  try { aplica('ovo', await ovo()); } catch (e) { log.push('ovo: erro ' + e.message); }
  try { const a = await agrolink(); aplica('milho', a.milho); aplica('soja', a.soja); } catch (e) { log.push('milho/soja: erro ' + e.message); }
  atual.atualizado = new Date().toISOString();
  fs.writeFileSync(ARQ, JSON.stringify(atual, null, 2) + '\n');
  console.log(log.join('\n'));
})();
