/* Avos · Painel da Diretoria
   Os dados ficam criptografados (AES-256-GCM) em dados/dados.enc.js.
   A chave é derivada de usuário + senha (PBKDF2-SHA256); sem a senha correta nada é exibido. */
(function () {
  'use strict';

  /* ===================== CRIPTOGRAFIA / LOGIN ===================== */
  const enc = new TextEncoder();
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const P = window.AVOS_PAYLOAD;
  const SKEY = 'avos_painel_k';

  async function deriveKey(user, pass) {
    const base = await crypto.subtle.importKey('raw', enc.encode(user.trim().toLowerCase() + ':' + pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(P.salt), iterations: P.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
  }
  async function decrypt(key) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(P.iv) }, key, b64(P.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  function ssGet() { try { return sessionStorage.getItem(SKEY); } catch (e) { return null; } }
  function ssSet(v) { try { v ? sessionStorage.setItem(SKEY, v) : sessionStorage.removeItem(SKEY); } catch (e) {} }

  const $ = s => document.querySelector(s);
  $('#loginForm').addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = $('#loginBtn'), msg = $('#loginMsg');
    msg.textContent = ''; btn.disabled = true; btn.textContent = 'Verificando…';
    try {
      const key = await deriveKey($('#user').value, $('#pass').value);
      const D = await decrypt(key);
      ssSet(toB64(await crypto.subtle.exportKey('raw', key)));
      start(D);
    } catch (e) {
      msg.textContent = (window.crypto && crypto.subtle) ? 'Usuário ou senha inválidos.' : 'Navegador sem suporte a criptografia. Abra pelo link https.';
    } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
  });
  $('#logout').addEventListener('click', () => { ssSet(null); location.reload(); });

  (async function auto() {
    const k = ssGet(); if (!k) return;
    try {
      const key = await crypto.subtle.importKey('raw', b64(k), 'AES-GCM', false, ['decrypt']);
      start(await decrypt(key));
    } catch (e) { ssSet(null); }
  })();

  /* ===================== FORMATAÇÃO ===================== */
  const nf = (d) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const N0 = nf(0), N1 = nf(1), N2 = nf(2);
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function money(v, short) {
    if (v == null || isNaN(v)) return '–';
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e9) return s + 'R$ ' + N2.format(a / 1e9) + ' bi';
    if (a >= 1e6) return s + 'R$ ' + N1.format(a / 1e6) + ' mi';
    if (a >= 1e3) return s + 'R$ ' + N0.format(a / 1e3) + (short ? ' mil' : ' mil');
    return s + 'R$ ' + N0.format(a);
  }
  const full = v => (v < 0 ? '−' : '') + 'R$ ' + N0.format(Math.abs(v));
  const mil = v => { if (v == null || isNaN(v)) return '–'; const r = Math.round(v / 1000); return r === 0 ? '<span class="dim">–</span>' : (r < 0 ? '<span class="neg">(' + N0.format(-r) + ')</span>' : N0.format(r)); };
  const pct = (v, d = 1) => (v == null || isNaN(v)) ? 'n.a.' : nf(d).format(Math.abs(v * 100) < 0.5 * Math.pow(10, -d) ? 0 : v * 100) + '%';
  const int = v => N0.format(v);
  const ym = s => { const [y, m] = s.split('-'); return MESES[+m - 1] + '/' + y.slice(2); };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const title = s => String(s).toLowerCase().replace(/(^|[\s\-/(])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase());

  /* ===================== CORES ===================== */
  const C = { s1: '#2a78d6', s2: '#eb6834', s3: '#1baf7a', s4: '#eda100', s5: '#e87ba4', s6: '#008300', s7: '#6250d6', s8: '#e34948',
    ink: '#1c1c1b', b700: '#0d366b', b600: '#184f95', b550: '#1c5cab', b450: '#2a78d6', b350: '#5598e7', b250: '#86b6ef', b200: '#9ec5f4', b100: '#cde2fb',
    crit: '#d03b3b', orc: '#b8b6ae', real: '#0d366b', grid: '#efeee9', text2: '#52514e', muted: '#8a8984' };
  const EMPS = ['ALOHI', 'BELLEVIE', 'KALA', 'KOA', 'LOTE COMERCIAL', 'NALU', 'VILLA NOAH'];
  const EMP_COLOR = { ALOHI: C.s1, BELLEVIE: C.s2, KALA: C.s3, KOA: C.s4, 'LOTE COMERCIAL': C.s5, NALU: C.s6, 'VILLA NOAH': C.s7 };
  const sw = c => `<span class="sw" style="background:${c}"></span>`;

  /* ===================== CHART.JS BASE ===================== */
  function setupChart() {
    Chart.defaults.font.family = 'Inter, "Segoe UI", system-ui, sans-serif';
    Chart.defaults.font.size = 11.5;
    Chart.defaults.color = C.text2;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation.duration = 500;
    Chart.defaults.plugins.legend.position = 'top';
    Chart.defaults.plugins.legend.align = 'start';
    Chart.defaults.plugins.legend.labels.boxWidth = 10;
    Chart.defaults.plugins.legend.labels.boxHeight = 10;
    Chart.defaults.plugins.legend.labels.useBorderRadius = true;
    Chart.defaults.plugins.legend.labels.borderRadius = 2;
    Chart.defaults.plugins.tooltip.backgroundColor = '#111';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 6;
    Chart.defaults.plugins.tooltip.boxPadding = 4;
    Chart.defaults.elements.bar.borderRadius = 3;
    Chart.defaults.elements.line.borderWidth = 2;
    Chart.defaults.elements.point.radius = 0;
    Chart.defaults.elements.point.hoverRadius = 5;
  }
  const moneyAxis = { grid: { color: C.grid }, border: { display: false }, ticks: { callback: v => money(v), maxRotation: 0, autoSkipPadding: 14 } };
  const plainAxis = { grid: { display: false }, border: { color: '#d9d7d0' }, ticks: { maxRotation: 0, autoSkipPadding: 8 } };
  const moneyTip = { callbacks: { label: c => ' ' + c.dataset.label + ': ' + full(c.parsed[c.chart.options.indexAxis === 'y' ? 'x' : 'y']) } };
  const charts = {};
  function chart(id, cfg) {
    const el = document.getElementById(id); if (!el) return;
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(el, cfg);
  }
  const bar = (label, data, color, extra) => Object.assign({ type: 'bar', label, data, backgroundColor: color, hoverBackgroundColor: color, maxBarThickness: 34, categoryPercentage: .72, barPercentage: .9 }, extra || {});

  /* ===================== HELPERS DE HTML ===================== */
  const kpi = (lbl, val, det, hero) => `<div class="kpi${hero ? ' hero' : ''}"><div class="lbl">${lbl}</div><div class="val">${val}</div><div class="det">${det || ''}</div></div>`;
  const card = (t, note, body, cls) => `<div class="card ${cls || ''}"><h3>${t}</h3><div class="note">${note || ''}</div>${body}</div>`;
  const cv = (id, cls) => `<div class="chart ${cls || ''}"><canvas id="${id}" role="img"></canvas></div>`;
  function statusChip(s) {
    const m = { 'Saudável': ['good', '✓'], 'Esgotado': ['neutral', '●'], 'Giro lento': ['warn', '▲'], 'Estoque parado': ['bad', '■'], 'Entregue': ['good', '✓'], 'Holding': ['neutral', '◆'], 'Não lançado': ['neutral', '○'],
      'Credora líquida': ['good', '↓'], 'Devedora líquida': ['warn', '↑'], 'Cobrança': ['warn', '▲'], 'Negociação': ['neutral', '↔'], 'Concluído': ['good', '✓'], 'Sem registro': ['bad', '!'] };
    const [k, i] = m[s] || ['neutral', '•'];
    return `<span class="chip ${k}"><i>${i}</i>${esc(s)}</span>`;
  }

  /* ===================== APP ===================== */
  let D, MB = '2026-10', DB = '31/10/2026';
  const mlab = m => ym(m);                          // '2026-11' -> 'nov/26'
  const nextM = m => { let [y, mm] = m.split('-').map(Number); mm++; if (mm > 12) { mm = 1; y++; } return y + '-' + String(mm).padStart(2, '0'); };
  const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const partes26 = () => { const m = +MB.slice(5); return m === 12 ? '2026 = realizado' : `*2026 = jan–${MESES[m - 1]} realizado + ${MESES[m]}${m < 11 ? '–dez' : ''} projetado`; };
  const built = {};
  const PAGES = {};

  function start(data) {
    D = data;
    if (D.mes_base) { MB = D.mes_base; DB = D.data_base; }
    const sf = document.querySelector('.side-foot b'); if (sf) sf.textContent = DB;
    setupChart();
    $('#login').hidden = true; $('#app').hidden = false;
    $('#geradoEm').innerHTML = D.gerado_em ? 'Atualizado em ' + esc(D.gerado_em) : '';
    document.querySelectorAll('#nav a').forEach(a => a.addEventListener('click', () => go(a.dataset.page)));
    window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'visao', true));
    go(location.hash.slice(1) || 'visao', true);
  }

  function go(p, fromHash) {
    if (!PAGES[p]) p = 'visao';
    if (!fromHash && location.hash.slice(1) !== p) { history.replaceState(null, '', '#' + p); }
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.page === p));
    const pg = PAGES[p];
    $('#pageTitle').textContent = pg.title; $('#pageSub').textContent = pg.sub;
    document.querySelectorAll('#pages > section').forEach(s => s.hidden = true);
    if (!built[p]) {
      const s = document.createElement('section'); s.id = 'pg-' + p; s.innerHTML = pg.html();
      $('#pages').appendChild(s); built[p] = true; pg.charts && pg.charts(); pg.after && pg.after();
    }
    $('#pg-' + p).hidden = false;
    window.scrollTo(0, 0);
  }


  function dreTableHTML(X, anos) {
    const keep = anos.map((y, i) => i);
    const pj = y => typeof y === 'string' ? 'proj' : '';
    const hd = y => typeof y === 'string' ? '2027+<br><span>previsão</span>' : `${y === 2026 ? '2026*' : y}<br><span>${y === 2026 ? 'real+proj.' : 'real'}</span>`;
    const rows = X.linhas.map(l => {
      const isM = /^Margem/.test(l.lin), isT = /^\(=\)/.test(l.lin) || /^Saldo de caixa final/.test(l.lin);
      const f = v => isM ? pct(v) : mil(v * 1000);
      return `<tr class="${isT ? 'total' : ''}${isM ? ' mrow' : ''}"><td class="stick">${esc(l.lin)}</td><td class="acc"><b>${f(l.tot)}</b></td><td class="dim acc">${l.pct == null ? '' : pct(l.pct)}</td>${keep.map(i => `<td class="${pj(anos[i])}">${f(l.anos[i])}</td>`).join('')}</tr>`;
    }).join('');
    return `<table class="t evo"><thead><tr><th class="stick">R$ mil</th><th class="acc">Total</th><th class="acc">% rec.</th>${keep.map(i => `<th class="${pj(anos[i])}">${hd(anos[i])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  }


  function evoResumo() {
    const X = D.dre_all.dados['Todos'], anos = D.dre_all.anos;
    const L = n => X.linhas.find(l => l.lin.startsWith(n));
    const rl = L('(=) Receita líquida'), ro = L('(=) Resultado operacional'), mg = L('Margem operacional'), fi = L('(±) Resultado financeiro'), fa = L('(=) Fluxo antes'), gl = L('(=) Geração');
    const sub = (a, b) => ({ tot: a.tot - b.tot, anos: a.anos.map((v, i) => v - b.anos[i]) });
    const lin = [['Receita líquida', rl], ['Custos operacionais', sub(ro, rl)], ['Resultado operacional', ro], ['Margem operacional', mg, 'm'],
      ['Resultado financeiro', fi], ['Sócios e distribuições', sub(gl, fa)], ['Geração líquida de caixa', gl, 't']];
    const pj = y => typeof y === 'string' ? 'proj' : '';
    const hd = y => typeof y === 'string' ? '2027+<br><span>previsão</span>' : `${y === 2026 ? '2026*' : y}<br><span>${y === 2026 ? 'real+proj.' : 'real'}</span>`;
    const f = (m, v) => m === 'm' ? pct(v) : mil(v * 1000);
    const rows = lin.map(([n, o, m]) => `<tr class="${m === 't' ? 'total' : ''}${m === 'm' ? ' mrow' : ''}"><td class="stick">${n}</td><td class="acc"><b>${f(m, o.tot)}</b></td>${o.anos.map((v, i) => `<td class="${pj(anos[i])}">${f(m, v)}</td>`).join('')}</tr>`).join('');
    return `<table class="t evo"><thead><tr><th class="stick">Indicador</th><th class="acc">Total</th>${anos.map(y => `<th class="${pj(y)}">${hd(y)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  }

  /* ---------------- helpers de dados ---------------- */
  const realized = () => D.fluxo_mensal.filter(m => m.m <= MB);
  const projected = () => D.fluxo_mensal.filter(m => m.m > MB);
  const COST_KEYS = [['obra', 'Obra'], ['terreno', 'Terreno'], ['impostos', 'Impostos'], ['comissao', 'Comissão'], ['adm', 'Administrativo'], ['marketing', 'Marketing e plantão'], ['aprovacao', 'Aprovação'], ['taxa', 'Taxa de administração']];
  const costSum = m => COST_KEYS.reduce((a, [k]) => a + m[k], 0);

  /* ================================================================= */
  /*                            VISÃO GERAL                            */
  /* ================================================================= */
  PAGES.visao = {
    title: 'Visão geral', sub: 'Resumo consolidado de caixa, VGV e carteira · grupo Avos',
    html() {
      const k = D.cx_kpi, v = D.vgv_kpi, r = D.cr_kpi;
      const alerts = D.vgv_emp.filter(e => e.alertas && e.nome !== 'Total');
      return `
      <div class="kpis">
        ${kpi('Geração líquida de caixa', money(k.geracao), 'acumulado 2019 → ' + DB, true)}
        ${kpi('Receita líquida (caixa)', money(k.receita), 'margem operacional ' + pct(k.margem))}
        ${kpi('VGV total', money(v.vgv), pct(v.pct) + ' do VGV já vendido')}
        ${kpi('Estoque a tabela', money(v.estoque), int(v.disp) + ' lotes · ' + N0.format(v.meses) + ' meses de estoque')}
        ${kpi('Carteira a receber', money(r.avencer), 'já recebido ' + money(r.recebido))}
        ${kpi('Inadimplência', pct(r.inad, 2), 'vencido ' + money(r.vencido))}
      </div>
      <div class="grid g2">
        ${card('Receita líquida e resultado operacional por ano', 'Regime de caixa · 2026 até ' + MESES_LONGO[+MB.slice(5) - 1], cv('c_vis_anual'))}
        ${card('Saldo de caixa acumulado', 'Realizado até ' + mlab(MB) + ' · projetado até ' + mlab(D.fluxo_mensal[D.fluxo_mensal.length - 1].m) + ' pela Fluxo grupo (parcelas a vencer, obra, administrativo, impostos e lucro a terceiros previstos)', cv('c_vis_saldo'))}
      </div>
      <div class="grid g32">
        ${card('VGV por empreendimento', 'Vendido, estoque a preço de tabela e em proposta', cv('c_vis_vgv', 'tall'))}
        ${card('Pontos de atenção', 'Alertas do painel de VGV', `<ul class="alerts">${alerts.map(e => `<li><div class="an">${esc(title(e.nome))}<div style="margin-top:6px">${statusChip(e.status)}</div></div><div class="at">${esc(e.alertas).split(' · ').map(x => '• ' + x).join('<br>')}</div></li>`).join('')}
          <li><div class="an">Cobrança</div><div class="at">• ${money(D.cob_kpi.vencido)} vencidos em ${int(D.cob_kpi.parcelas)} parcelas (visão 100%)<br>• ${pct(D.aging[3][3] + D.aging[4][3] + D.aging[5][3])} do vencido tem mais de 90 dias</div></li></ul>`)}
      </div>`;
    },
    charts() {
      const a = D.cx_anual;
      chart('c_vis_anual', { data: { labels: a.anos, datasets: [bar('Receita líquida', a.receita, C.s1), bar('Resultado operacional', a.resultado, C.s2)] },
        options: { scales: { x: plainAxis, y: moneyAxis }, plugins: { tooltip: moneyTip } } });
      saldoChart('c_vis_saldo');
      const e = D.vgv_emp.filter(x => x.nome !== 'Total');
      chart('c_vis_vgv', { data: { labels: e.map(x => title(x.nome)), datasets: [
        bar('VGV vendido', e.map(x => x.vgv_vendido), C.b550, { stack: 's' }),
        bar('Estoque a tabela', e.map(x => x.estoque), C.b200, { stack: 's' }),
        bar('Em proposta', e.map(x => x.em_proposta), C.s4, { stack: 's' })] },
        options: { indexAxis: 'y', scales: { x: Object.assign({ stacked: true }, moneyAxis), y: Object.assign({ stacked: true }, plainAxis) },
          plugins: { tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.x), footer: it => { const x = e[it[0].dataIndex]; return pct(x.pct) + ' vendido · ' + int(x.disp) + ' lotes disponíveis'; } } } } } });
    }
  };

  function saldoChart(id) {
    const all = D.fluxo_mensal;
    const cut = all.findIndex(m => m.m === MB);
    chart(id, { type: 'line', data: { labels: all.map(m => ym(m.m)), datasets: [
      { label: 'Realizado', data: all.map((m, i) => i <= cut ? m.saldo : null), borderColor: C.ink, backgroundColor: C.ink, fill: false, tension: .2 },
      { label: 'Projetado', data: all.map((m, i) => i >= cut ? m.saldo : null), borderColor: C.s1, backgroundColor: C.s1, borderDash: [5, 4], fill: false, tension: .2 }] },
      options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({}, plainAxis, { ticks: { maxTicksLimit: 10, maxRotation: 0 } }), y: moneyAxis },
        plugins: { legend: { labels: { usePointStyle: true, pointStyle: 'line', pointStyleWidth: 22 } }, tooltip: { callbacks: { label: c => c.parsed.y == null ? null : ' ' + c.dataset.label + ': ' + full(c.parsed.y) } } } } });
  }

  /* ================================================================= */
  /*                          CAIXA E RESULTADO                        */
  /* ================================================================= */
  PAGES.caixa = {
    title: 'Caixa e resultado', get sub() { return 'Painel executivo, fluxo do grupo e projeção · regime de caixa, acumulado desde 2019 até ' + DB; },
    html() {
      const k = D.cx_kpi;
      const RA = D.receita_avos || {};
      const partOf = e => RA[e.nome] && RA[e.nome].pct != null ? RA[e.nome].pct : null;
      const avosOf = e => RA[e.nome] ? RA[e.nome].avos : null;
      const recAvosTot = Object.entries(RA).reduce((t, [n, x]) => t + (n !== 'Total do grupo' && x.avos ? x.avos : 0), 0);
      const stOf = n => { const c = D.cx_emp.find(e => e.nome.toUpperCase() === n.toUpperCase()) || (/^Todos Bambuzal$/i.test(n) ? D.cx_emp.find(e => e.nome.toUpperCase() === 'BAMBUZAL') : null); return c ? c.status : ''; };
      const DIF = RA._dif || null, temDif = DIF && (Math.abs(DIF.geracao) > 500 || Math.abs(DIF.receitas) > 500);
      const lista = Object.keys(RA).filter(n => n !== 'Total do grupo' && n !== '_dif').map(n => ({ nome: n, status: stOf(n) }))
        .concat(temDif ? [{ nome: '_dif', status: '' }] : [], [{ nome: 'Total do grupo', status: '' }]);
      const nm = n => n === '_dif' ? 'Diferença de cadastro <span class="dim">(' + esc((DIF.detalhe || []).join(', ') || 'base de contas a receber') + ')</span>' : esc(/^Todos/.test(n) ? n : title(n));
      const rows = lista.map(e => {
        const T = e.nome === 'Total do grupo', x = RA[e.nome] || {};
        return `<tr class="${T ? 'total' : ''}"><td>${T ? 'Total do grupo' : nm(e.nome)}</td><td class="l">${e.status ? statusChip(e.status) : ''}</td>
        <td class="dim">${x.pct == null ? '–' : pct(x.pct, Math.abs(x.pct * 100 - Math.round(x.pct * 100)) > 1e-6 ? 2 : 0)}</td>
        <td class="avos">${T ? mil(x.avos != null ? x.avos : recAvosTot) : x.avos == null ? '<span class="dim">–</span>' : mil(x.avos)}</td>
        <td>${mil(x.receitas)}</td><td>${mil(x.custos)}</td><td>${mil(x.resultado)}</td><td>${x.margem == null ? '<span class="dim">n.a.</span>' : pct(x.margem)}</td>
        <td>${mil(x.fin)}</td><td>${mil(x.aportes)}</td><td>${mil(x.retirada)}</td><td>${mil(x.distrib)}</td><td><b>${mil(x.geracao)}</b></td></tr>`; }).join('');
      return `
      <div class="kpis">
        ${kpi('Receita líquida', money(k.receita), 'vendas − distratos')}
        ${kpi('Custos operacionais', money(k.custos), 'obra, comissões, impostos, adm.')}
        ${kpi('Resultado operacional', money(k.resultado), 'receita − custos')}
        ${kpi('Margem operacional', pct(k.margem), 'resultado ÷ receita líquida')}
        ${kpi('Distribuições', money(k.distrib), 'lucro a terceiros + grupo')}
        ${kpi('Geração líquida', money(k.geracao), 'após sócios e financeiro', true)}
      </div>
      ${card('Desempenho por empreendimento · fluxo completo (realizado + previsão)', 'R$ mil · mesmos totais da aba Fluxo grupo de cada empreendimento: Receitas = receita − distratos + parcelas a vencer; Custos = impostos, terreno, aprovação, obra (com previsão), comissão, marketing, administrativo e taxa; Distribuições = lucro grupo + lucro a terceiros · linhas = mesma lista de empreendimentos da DRE / Fluxo grupo (Todos Bambuzal = Kala, Nalu, Alohi, Koa, Bambuzal e Lote Comercial, com a obra, o marketing e o administrativo previstos do grupo) · Receita Avos = coluna "Total Avos" da aba Fluxo grupo: (receitas realizadas − distratos + parcelas a vencer) × % de participação Avos (lista depara; Todos Bambuzal = 60%; sem % cadastrado = 100%); total = Total Avos da Fluxo grupo em "Todos" (% de cada empreendimento sobre o saldo das parcelas a vencer, por isso difere da soma das linhas em ' + mil(Math.abs((DIF || {}).avos_dif || 0)) + ' mil) · AVOS = holding' + (temDif ? ' · "Diferença de cadastro" = parcelas a vencer cujo empreendimento e grupo divergem na base de contas a receber: entram no "Todos" mas em nenhuma opção individual da Fluxo grupo' : ''),
        `<div class="tbl-wrap"><table class="t"><thead><tr><th>Empreendimento</th><th class="l">Status</th><th>% Avos</th><th>Receita Avos</th><th>Receitas</th><th>Custos oper.</th><th>Resultado oper.</th><th>Margem</th><th>Financeiro</th><th>Aportes</th><th>Retirada sócios</th><th>Distribuições</th><th>Geração líq.</th></tr></thead><tbody>${rows}</tbody></table></div>`)}
      <div style="margin-top:16px">${card('Evolução anual consolidada', 'R$ mil · valores da aba DRE por empreendimento com a seleção "Todos" (montada a partir da Fluxo grupo) · ' + partes26() + ' · 2027+ = previsão (parcelas a vencer, impostos 4% e obra prevista) · margem = resultado operacional ÷ receita bruta, como na DRE', `<div class="tbl-wrap">${evoResumo()}</div>`)}</div>
      <div class="grid g2" style="margin-top:16px">
        ${card('Fluxo mensal realizado · últimos 24 meses', 'Entradas (receita − distratos) e saídas operacionais', cv('c_cx_mensal'))}
        ${card('Composição das saídas operacionais', 'Acumulado de todo o período (inclui previsão de obra)', cv('c_cx_comp'))}
      </div>
      <div class="grid g2">
        ${card('Projeção a partir de ' + mlab(nextM(MB)), 'Receita a vencer (parcelas) e custos previstos (obra + impostos), por ano', cv('c_cx_proj'))}
        ${card('Saldo de caixa acumulado', 'Realizado até ' + mlab(MB) + ' e projetado até ' + mlab(D.fluxo_mensal[D.fluxo_mensal.length - 1].m) + ' (Fluxo grupo, já com lucro a terceiros previsto)', cv('c_cx_saldo'))}
      </div>`;
    },
    charts() {
      const r = realized().slice(-24);
      chart('c_cx_mensal', { data: { labels: r.map(m => ym(m.m)), datasets: [
        bar('Entradas', r.map(m => m.receita + m.distrato), C.s1), bar('Saídas operacionais', r.map(m => -costSum(m)), C.s2)] },
        options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({}, plainAxis, { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } }), y: moneyAxis }, plugins: { tooltip: moneyTip } } });
      const t = D.fluxo_total;
      const comp = COST_KEYS.map(([kk, n]) => [n, -t[kk]]).sort((x, y) => y[1] - x[1]);
      chart('c_cx_comp', { data: { labels: comp.map(x => x[0]), datasets: [bar('Saídas', comp.map(x => x[1]), C.ink)] },
        options: { indexAxis: 'y', scales: { x: moneyAxis, y: plainAxis }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + full(c.parsed.x) + ' · ' + pct(c.parsed.x / comp.reduce((a, b) => a + b[1], 0)) } } } } });
      const byY = {};
      projected().forEach(m => { const y = m.m.slice(0, 4); byY[y] = byY[y] || [0, 0]; byY[y][0] += m.avencer; byY[y][1] += -(m.obra + m.impostos); });
      const ys = Object.keys(byY).filter(y => byY[y][0] + byY[y][1] > 500);
      saldoChart('c_cx_saldo');
      chart('c_cx_proj', { data: { labels: ys.map(y => y === '2026' ? (+MB.slice(5) === 11 ? 'dez/26' : MESES[+MB.slice(5)] + '–dez/26') : y), datasets: [bar('Receita a vencer', ys.map(y => byY[y][0]), C.s1), bar('Obra + impostos previstos', ys.map(y => byY[y][1]), C.s2)] },
        options: { scales: { x: plainAxis, y: moneyAxis }, plugins: { tooltip: moneyTip } } });
    }
  };

  /* ================================================================= */
  /*                               DRE                                 */
  /* ================================================================= */
  PAGES.dre = {
    title: 'DRE Empreendimentos', sub: 'DRE gerencial de caixa por empreendimento · R$ mil · % sobre a receita bruta',
    html() {
      const R = D.dre_all;
      const nome = o => o === 'Todos' ? 'Todos' : o === 'Todos Bambuzal' ? 'Todos Bambuzal' : title(o);
      return `
      <div class="selbar">
        <label for="dreSel">Empreendimento</label>
        <select id="dreSel">${R.opcoes.map(o => `<option value="${esc(o)}"${o === 'Todos' ? ' selected' : ''}>${esc(nome(o))}</option>`).join('')}</select>
        <span class="selhint">selecione na lista (ou "Todos")</span>
      </div>
      ${card('Demonstrativo por ano', 'Igual à aba DRE por empreendimento: montado a partir da Fluxo grupo do empreendimento selecionado · ' + partes26() + ' · 2027+ = previsão (parcelas a vencer, impostos 4% e obra prevista) · valores negativos entre parênteses', '<div class="tbl-wrap" id="dreTbl"></div>')}
      <div class="grid g23" style="margin-top:16px">
        ${card('Indicadores do empreendimento', 'Produto, custo de obra, rentabilidade e exposição', '<div class="ind" id="dreInd"></div>')}
        ${card('Saldo acumulado antes dos sócios', '<span id="dreChartNote"></span>', cv('c_dre_saldo', 'xtall'))}
      </div>`;
    },
    after() {
      const R = D.dre_all;
      const fmtI = ([t, v]) => t === 'n' ? (Number.isInteger(v) ? int(v) : N1.format(v)) : t === 'r' ? full(v) : t === 'p' ? pct(v) : t === 'x' ? N2.format(v) + 'x' : t === 'i' ? int(v) : esc(v);
      const render = () => {
        const sel = $('#dreSel').value, X = R.dados[sel];
        $('#dreTbl').innerHTML = dreTableHTML(X, R.anos);
        $('#dreInd').innerHTML = X.ind.map(([n, v]) => v == null ? `<div class="h">${esc(n)}</div>` : `<div class="r"><span>${esc(n)}</span><b>${fmtI(v)}</b></div>`).join('');
        const first = X.saldo.findIndex(x => Math.abs(x[1]) > 0.5);
        const s = first < 0 ? [] : X.saldo.slice(first);
        $('#dreChartNote').textContent = 'Fluxo mensal acumulado (receitas + custos + recuperação + financeiro), todo o período · ' + $('#dreSel').selectedOptions[0].text;
        chart('c_dre_saldo', { type: 'line', data: { labels: s.map(x => ym(x[0])), datasets: [{ label: 'Saldo acumulado', data: s.map(x => x[1]), borderColor: C.ink, backgroundColor: 'rgba(28,28,27,.06)', fill: true, tension: .2 }] },
          options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({}, plainAxis, { ticks: { maxRotation: 0, maxTicksLimit: 14 } }), y: moneyAxis }, plugins: { legend: { display: false }, tooltip: moneyTip } } });
      };
      $('#dreSel').addEventListener('change', render);
      render();
    }
  };

  /* ================================================================= */
  /*                             VGV E VENDAS                          */
  /* ================================================================= */
  PAGES.vgv = {
    title: 'VGV e vendas', sub: 'Painel de VGV e carteira · loteamentos Avos',
    html() {
      const ord = D.vgv_emp.filter(e => e.nome !== 'Total').sort((x, y) => (y.estoque > 0) - (x.estoque > 0) || y.vgv_total - x.vgv_total);
      const TOT = D.vgv_emp.find(e => e.nome === 'Total');
      const dash = '<span class="dim">–</span>';
      const vgvHead = `<thead>
        <tr class="grp"><th rowspan="2" class="l first">Empreendimento</th><th colspan="4" class="g1">Lotes</th><th colspan="3" class="g2">VGV (R$ mil)</th><th colspan="4" class="g3">Velocidade de vendas</th><th colspan="3" class="g4">Preço e comissão</th><th rowspan="2" class="g5">Distratos</th></tr>
        <tr><th class="g1">Total</th><th class="g1">Vendidos</th><th class="g1">Disponíveis</th><th class="g1 l">% vendido</th>
            <th class="g2">Vendido</th><th class="g2">Estoque</th><th class="g2">Total</th>
            <th class="g3">Vendas 90d</th><th class="g3">Vendas/mês</th><th class="g3">VSO 90d</th><th class="g3">Meses estoque</th>
            <th class="g4">Ticket médio</th><th class="g4">Desconto</th><th class="g4">Comissão</th></tr></thead>`;
      const vrow = (e, T) => {
        const p = e.lotes ? e.vendidos / e.lotes : 0;
        return `<tr class="${T ? 'total' : ''}">
          <td class="l first">${T ? '<b>Total</b>' : `<div class="vn">${sw(EMP_COLOR[e.nome])}<b>${esc(title(e.nome))}</b></div><div class="vs">${statusChip(e.status)}</div>`}</td>
          <td class="g1">${int(e.lotes)}</td><td class="g1">${int(e.vendidos)}</td><td class="g1"><b>${int(e.disp)}</b></td>
          <td class="g1 l"><div class="pbar"><div class="pb"><i style="width:${p * 100}%"></i></div><span>${pct(p)}</span></div></td>
          <td class="g2">${mil(e.vgv_vendido)}</td><td class="g2">${e.estoque ? '<b>' + mil(e.estoque) + '</b>' : dash}</td><td class="g2">${mil(e.vgv_total)}</td>
          <td class="g3">${int(e.v90)}</td><td class="g3">${N1.format(e.vmes)}</td><td class="g3">${pct(e.vso)}</td><td class="g3">${e.meses ? N1.format(e.meses) : dash}</td>
          <td class="g4">${mil(e.ticket_v)}</td><td class="g4 ${e.desconto > 0.1 ? 'warnv' : ''}">${pct(e.desconto)}</td><td class="g4">${pct(e.com_pct)}</td>
          <td class="g5">${int(e.distratos)}</td></tr>`;
      };
      const vgvRows = ord.map(e => vrow(e, false)).join('') + vrow(TOT, true);
      const v = D.vgv_kpi;
      const rows = D.vgv_emp.map(e => { const T = e.nome === 'Total'; return `<tr class="${T ? 'total' : ''}"><td>${T ? 'Total' : sw(EMP_COLOR[e.nome]) + esc(title(e.nome)) + '<div style="margin:4px 0 0 16px">' + statusChip(e.status) + '</div>'}</td>
        <td>${int(e.lotes)}</td><td>${int(e.vendidos)}</td><td>${int(e.disp)}</td><td>${pct(e.pct)}</td>
        <td>${mil(e.vgv_vendido)}</td><td>${mil(e.estoque)}</td><td>${mil(e.vgv_total)}</td><td>${mil(e.ticket_v)}</td>
        <td>${pct(e.desconto)}</td><td>${int(e.v90)}</td><td>${e.meses ? N1.format(e.meses) : '<span class="dim">–</span>'}</td><td>${pct(e.vso)}</td><td>${pct(e.com_pct)}</td><td>${int(e.distratos)}</td></tr>`; }).join('');
      return `
      <div class="kpis k4">
        ${kpi('VGV total', money(v.vgv), int(v.lotes) + ' lotes', true)}
        ${kpi('VGV vendido', money(v.vendido), pct(v.pct) + ' do VGV')}
        ${kpi('Estoque a tabela', money(v.estoque), int(v.disp) + ' lotes disponíveis')}
        ${kpi('VSO 90 dias', pct(v.vso), int(v.vendas90) + ' vendas em 90 dias')}
        ${kpi('Vendas / mês (6m)', N1.format(v.vendasmes), 'lotes por mês')}
        ${kpi('Meses de estoque', N1.format(v.meses), 'no ritmo atual')}
        ${kpi('Desconto vs. tabela', pct(v.desc), 'média ponderada')}
        ${kpi('Comissão média', pct(v.comissao), 'sobre o valor vendido')}
      </div>
      ${card('Desempenho por empreendimento', 'Valores em R$ mil · VSO = vendas ÷ (vendas + estoque) em 90 dias · ordenado por estoque disponível', `<div class="tbl-wrap"><table class="t vt">${vgvHead}<tbody>${vgvRows}</tbody></table></div>`)}
      <div class="grid g32" style="margin-top:16px">
        ${card('Vendas mensais · últimos 24 meses', 'Lotes vendidos por mês e empreendimento', cv('c_vgv_vendas', 'tall'))}
        ${card('Top 10 imobiliárias parceiras', 'Valor vendido acumulado', cv('c_vgv_top', 'tall'))}
      </div>
      <div class="grid g2">
        ${card('Ticket médio: vendido x estoque', 'Empreendimentos com estoque disponível', cv('c_vgv_ticket'))}
        ${card('Vendas por ano', 'VGV vendido por ano de venda', cv('c_vgv_ano'))}
      </div>`;
    },
    charts() {
      const vm = D.vendas_mensais.slice(-24);
      chart('c_vgv_vendas', { data: { labels: vm.map(m => ym(m.m)), datasets: EMPS.map((e, i) => bar(title(e), vm.map(m => m.q[i]), EMP_COLOR[e], { stack: 's' })) },
        options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({ stacked: true }, plainAxis, { ticks: { maxRotation: 0, maxTicksLimit: 12 } }), y: { stacked: true, grid: { color: C.grid }, border: { display: false }, ticks: { precision: 0 } } },
          plugins: { tooltip: { filter: c => c.parsed.y > 0, callbacks: { label: c => ' ' + c.dataset.label + ': ' + c.parsed.y + ' lote(s) · ' + money(vm[c.dataIndex].v[EMPS.indexOf(c.dataset.label.toUpperCase())]), footer: it => 'Total: ' + vm[it[0].dataIndex].qt + ' lotes · ' + money(vm[it[0].dataIndex].vt) } } } } });
      const t = D.vgv_top;
      chart('c_vgv_top', { data: { labels: t.map(x => title(x[1])), datasets: [bar('Valor vendido', t.map(x => x[3]), C.s1)] },
        options: { indexAxis: 'y', scales: { x: moneyAxis, y: plainAxis }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => { const x = t[c.dataIndex]; return [' ' + full(x[3]), ' ' + int(x[2]) + ' lotes · ' + pct(x[4]) + ' do total', ' comissão ' + pct(x[5], 2)]; } } } } } });
      const e = D.vgv_emp.filter(x => x.nome !== 'Total' && x.ticket_e > 0);
      chart('c_vgv_ticket', { data: { labels: e.map(x => title(x.nome)), datasets: [bar('Ticket médio vendido', e.map(x => x.ticket_v), C.s1), bar('Ticket médio do estoque', e.map(x => x.ticket_e), C.b250)] },
        options: { scales: { x: plainAxis, y: moneyAxis }, plugins: { tooltip: moneyTip } } });
      const byY = {}; D.vendas_mensais.forEach(m => { const y = m.m.slice(0, 4); byY[y] = byY[y] || EMPS.map(() => 0); m.v.forEach((v, i) => byY[y][i] += v); });
      const ys = Object.keys(byY);
      chart('c_vgv_ano', { data: { labels: ys.map(y => y === '2026' ? '2026 (até ' + MESES[+MB.slice(5) - 1] + ')' : y), datasets: EMPS.map((e, i) => bar(title(e), ys.map(y => byY[y][i]), EMP_COLOR[e], { stack: 's' })) },
        options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({ stacked: true }, plainAxis), y: Object.assign({ stacked: true }, moneyAxis) }, plugins: { tooltip: Object.assign({ filter: c => c.parsed.y > 0 }, moneyTip) } } });
    }
  };

  /* ================================================================= */
  /*                          CONTAS A RECEBER                         */
  /* ================================================================= */
  PAGES.receber = {
    title: 'Contas a receber', sub: 'Carteira de recebíveis · todos os empreendimentos · valores na participação Avos',
    html() {
      const r = D.cr_kpi;
      const max = Math.max(...D.cr_emp.filter(e => e.nome !== 'Total').flatMap(e => e.heat));
      const heat = v => { const t = v / max; const bg = v <= 0 ? 'transparent' : t > .66 ? C.b600 : t > .4 ? C.b350 : t > .2 ? C.b200 : C.b100; return `<td style="background:${bg};color:${t > .4 ? '#fff' : 'inherit'}">${mil(v)}</td>`; };
      const rows = D.cr_emp.map(e => { const T = e.nome === 'Total'; return `<tr class="${T ? 'total' : ''}"><td>${T ? 'Total' : sw(EMP_COLOR[e.nome]) + esc(title(e.nome))}</td><td>${mil(e.recebido)}</td><td>${mil(e.avencer)}</td><td>${mil(e.vencido)}</td><td>${pct(e.pv, 2)}</td>${T ? e.heat.map(v => `<td>${mil(v)}</td>`).join('') : e.heat.map(heat).join('')}</tr>`; }).join('');
      return `
      <div class="kpis">
        ${kpi('Recebido', money(r.recebido), 'acumulado desde 2019', true)}
        ${kpi('A vencer', money(r.avencer), 'parcelas futuras')}
        ${kpi('Vencido', money(r.vencido), 'em aberto')}
        ${kpi('% inadimplência', pct(r.inad, 2), 'vencido ÷ (vencido + a vencer)')}
        ${kpi('Multa e juros', money(r.multa), 'sobre parcelas pagas em atraso')}
      </div>
      <div class="grid g2">
        ${card('Carteira por empreendimento', 'Recebido, a vencer e vencido', cv('c_cr_emp'))}
        ${card('Fluxo de recebimento por ano', 'Realizado até hoje e projeção pelas parcelas a vencer', cv('c_cr_ano'))}
      </div>
      ${card('Situação da carteira e saldo a receber por ano de vencimento', 'R$ mil · mapa de calor do saldo a vencer (mais escuro = maior valor)',
        `<div class="tbl-wrap"><table class="t"><thead><tr><th>Empreendimento</th><th>Recebido</th><th>A vencer</th><th>Vencido</th><th>% vencido</th>${D.cr_anos_venc.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`)}
      <div class="grid g2" style="margin-top:16px">
        ${card('Recebimentos por mês · últimos 12 meses', 'Por empreendimento', cv('c_cr_rec12'))}
        ${card('Parcelas a vencer · próximos meses', 'Total da carteira, mês a mês (após set/28: ' + money(D.cr_mensal[D.cr_mensal.length - 1].apos) + ')', cv('c_cr_prox'))}
      </div>`;
    },
    charts() {
      const e = D.cr_emp.filter(x => x.nome !== 'Total');
      chart('c_cr_emp', { data: { labels: e.map(x => title(x.nome)), datasets: [bar('Recebido', e.map(x => x.recebido), C.b550, { stack: 's' }), bar('A vencer', e.map(x => x.avencer), C.b200, { stack: 's' }), bar('Vencido', e.map(x => x.vencido), C.crit, { stack: 's' })] },
        options: { indexAxis: 'y', scales: { x: Object.assign({ stacked: true }, moneyAxis), y: Object.assign({ stacked: true }, plainAxis) }, plugins: { tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.x), footer: it => '% vencido: ' + pct(e[it[0].dataIndex].pv, 2) } } } } });
      const f = D.cr_fluxo.slice(0, -1);
      chart('c_cr_ano', { data: { labels: f.map(x => x[0]), datasets: [bar('Recebido', f.map(x => x[1]), C.b550, { stack: 's' }), bar('A vencer', f.map(x => x[2]), C.b200, { stack: 's' }), bar('Vencido', f.map(x => x[3]), C.crit, { stack: 's' })] },
        options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({ stacked: true }, plainAxis), y: Object.assign({ stacked: true }, moneyAxis) }, plugins: { tooltip: Object.assign({ filter: c => c.parsed.y > 0 }, moneyTip) } } });
      const r = D.rec12;
      chart('c_cr_rec12', { data: { labels: r.map(x => ym(x.m)), datasets: EMPS.map(n => { const j = D.rec12_emps.indexOf(n); return bar(title(n), r.map(x => x.v[j]), EMP_COLOR[n], { stack: 's' }); }) },
        options: { interaction: { mode: 'index', intersect: false }, scales: { x: Object.assign({ stacked: true }, plainAxis), y: Object.assign({ stacked: true }, moneyAxis) },
          plugins: { tooltip: { filter: c => c.parsed.y > 0, callbacks: { label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.y), footer: it => 'Total: ' + full(r[it[0].dataIndex].t) } } } } });
      const tot = D.cr_mensal[D.cr_mensal.length - 1];
      chart('c_cr_prox', { data: { labels: D.cr_meses.map(ym), datasets: [bar('A vencer', tot.m, C.s1)] },
        options: { scales: { x: Object.assign({}, plainAxis, { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } }), y: moneyAxis }, plugins: { legend: { display: false }, tooltip: moneyTip } } });
    }
  };

  /* ================================================================= */
  /*                              COBRANÇA                             */
  /* ================================================================= */
  PAGES.cobranca = {
    title: 'Cobrança e inadimplência', sub: 'Painel de cobrança · visão total dos empreendimentos (100%), não apenas a participação Avos',
    html() {
      const k = D.cob_kpi;
      const top = D.top_dev.map((x, i) => `<tr><td class="dim">${i + 1}</td><td class="l">${esc(x[0])}</td><td class="l">${sw(EMP_COLOR[x[1]] || '#999')}${esc(title(x[1]))}</td><td>${int(x[2])}</td><td>${full(x[3])}</td><td>${int(x[4])} d</td></tr>`).join('');
      const emps = [...new Set(D.clientes.map(c => c[0]))];
      const etapas = [...new Set(D.clientes.map(c => c[8]).filter(Boolean))];
      return `
      <div class="kpis">
        ${kpi('Valor vencido', money(k.vencido), 'total em aberto', true)}
        ${kpi('Parcelas vencidas', int(k.parcelas), D.clientes.length + ' clientes')}
        ${kpi('% inadimplência', pct(k.inad, 2), 'sobre a carteira total')}
        ${kpi('Multa e juros', money(k.multa), 'cobrados sobre atrasos')}
      </div>
      <div class="grid g12">
        ${card('Aging do vencido', 'Quanto está vencido e há quanto tempo · faixas em dias de atraso', cv('c_cob_aging'))}
        ${card('Maiores valores vencidos por cliente', 'Prioridade de cobrança',
          `<div class="tbl-wrap"><table class="t"><thead><tr><th>#</th><th class="l">Cliente</th><th class="l">Empreend.</th><th>Parc.</th><th>Vencido</th><th>Atraso</th></tr></thead><tbody>${top}</tbody></table></div>`)}
      </div>
      ${card('Inadimplência por imobiliária', 'Imobiliárias com valor inadimplente · % sobre o valor vendido no tooltip', cv('c_cob_imob', 'tall'))}
      <div style="margin-top:16px">${card('Todos os clientes com parcelas vencidas', 'Filtre por empreendimento, etapa de cobrança ou busque por nome',
        `<div class="toolbar"><select id="fEmp"><option value="">Todos os empreendimentos</option>${emps.map(e => `<option>${esc(e)}</option>`).join('')}</select>
          <select id="fEt"${etapas.length ? '' : ' hidden'}><option value="">Todas as etapas</option>${etapas.map(e => `<option>${esc(e)}</option>`).join('')}</select>
          <input id="fQ" type="search" placeholder="Buscar cliente, lote ou imobiliária"><span class="count" id="fCount"></span></div>
         <div class="tbl-wrap scroll"><table class="t${etapas.length ? '' : ' noet'}" id="tCli"><thead><tr>
          <th class="l sortable" data-k="0">Empreend.</th><th class="l sortable" data-k="1">Lote</th><th class="l sortable" data-k="2">Cliente</th><th class="l sortable" data-k="3">Imobiliária</th>
          <th class="sortable" data-k="4">Parc.</th><th class="sortable" data-k="5">Vencido</th><th class="sortable" data-k="6">Pago</th><th class="sortable" data-k="7">A vencer</th>
          <th class="l sortable et" data-k="8">Etapa</th><th class="l sortable" data-k="9">Últ. evento</th><th class="l">Descrição</th></tr></thead><tbody></tbody></table></div>`)}</div>`;
    },
    charts() {
      const a = D.aging.slice(0, -1); const AG = ['1–30', '31–60', '61–90', '91–180', '181–365', '> 365'];
      const ramp = [C.b250, C.b350, C.b450, C.b550, C.b600, C.b700];
      chart('c_cob_aging', { data: { labels: AG, datasets: [bar('Valor vencido', a.map(x => x[1]), ramp)] },
        options: { scales: { x: Object.assign({}, plainAxis, { ticks: { autoSkip: false, maxRotation: 0, font: { size: 10.5 } } }), y: moneyAxis }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => { const x = a[c.dataIndex]; return [' ' + full(x[1]), ' ' + int(x[2]) + ' parcelas · ' + pct(x[3]) + ' do vencido']; } } } } } });
      const im = D.imob_inad.filter(x => x[3] > 1 && !/^Total|Não identificada/.test(x[0])).sort((p, q) => q[3] - p[3]);
      chart('c_cob_imob', { data: { labels: im.map(x => title(x[0])), datasets: [bar('Valor inadimplente', im.map(x => x[3]), C.crit)] },
        options: { indexAxis: 'y', scales: { x: moneyAxis, y: plainAxis }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => { const x = im[c.dataIndex]; return [' Inadimplente: ' + full(x[3]), ' Vendido: ' + money(x[1]) + ' · recebido: ' + money(x[2]), ' % inadimplente s/ vendido: ' + pct(x[4], 2)]; } } } } } });
    },
    after() {
      let sortK = 5, dir = -1;
      const render = () => {
        const fe = $('#fEmp').value, ft = $('#fEt').value, q = $('#fQ').value.trim().toLowerCase();
        let rows = D.clientes.filter(c => (!fe || c[0] === fe) && (!ft || c[8] === ft) && (!q || [c[1], c[2], c[3]].join(' ').toLowerCase().includes(q)));
        rows.sort((x, y) => { const a = x[sortK], b = y[sortK]; return (typeof a === 'number' ? a - b : String(a).localeCompare(String(b), 'pt-BR')) * dir; });
        const tv = rows.reduce((s, c) => s + (c[5] || 0), 0);
        $('#fCount').textContent = rows.length + ' clientes · ' + full(tv) + ' vencidos';
        $('#tCli tbody').innerHTML = rows.map(c => `<tr><td>${sw(EMP_COLOR[c[0]] || '#bbb')}${esc(title(c[0]))}</td><td class="l">${esc(c[1])}</td><td class="l wrap2">${esc(c[2])}</td><td class="l wrap2">${esc(c[3])}</td><td>${int(c[4])}</td><td><b>${full(c[5])}</b></td><td>${full(c[6])}</td><td>${full(c[7])}</td><td class="l et">${c[8] ? statusChip(c[8]) : ''}</td><td class="l">${c[9] ? c[9].split('-').reverse().join('/') : '<span class="dim">–</span>'}</td><td class="wrap">${esc(c[10])}</td></tr>`).join('');
      };
      ['#fEmp', '#fEt'].forEach(s => $(s).addEventListener('change', render));
      $('#fQ').addEventListener('input', render);
      document.querySelectorAll('#tCli th.sortable').forEach(th => th.addEventListener('click', () => { const k = +th.dataset.k; dir = sortK === k ? -dir : (k >= 4 && k <= 7 ? -1 : 1); sortK = k; render(); }));
      render();
    }
  };

  /* ================================================================= */
  /*                     SÓCIOS, GRUPO E IMPOSTOS                      */
  /* ================================================================= */
  PAGES.grupo = {
    title: 'Sócios, grupo e impostos', sub: 'Aportes, retiradas e lucros · intercompany · aplicações financeiras · tributos pagos',
    html() {
      const st = D.socios_tot;
      const soc = D.socios.map(s => `<tr><td>${esc(s[0])}</td><td>${mil(s[1])}</td><td>${mil(s[2])}</td><td>${mil(s[3])}</td><td><b>${mil(s[4])}</b></td></tr>`).join('') +
        `<tr class="total"><td>Total</td><td>${mil(st[0])}</td><td>${mil(st[1])}</td><td>${mil(st[2])}</td><td>${mil(st[3])}</td></tr>`;
      const pares = D.ic_pares.map(p => `<tr><td class="l">${esc(title(p[0]))}</td><td class="l">${esc(title(p[1]))}</td><td>${full(p[2])}</td></tr>`).join('') + `<tr class="total"><td class="l" colspan="2">Total</td><td>${full(D.ic_total)}</td></tr>`;
      const inv = D.inv.map(r => `<tr class="${r[0] === 'Total' ? 'total' : ''}"><td>${esc(r[0] === 'Total' ? 'Total' : title(r[0]))}</td><td>${full(r[1])}</td><td>${full(r[2])}</td><td>${full(r[3])}</td><td><b>${full(r[4])}</b></td><td>${pct(r[5], 2)}</td></tr>`).join('');
      const imp = D.imp.map(r => `<tr class="${r[0] === 'Total' ? 'total' : ''}"><td>${esc(r[0] === 'Total' ? 'Total' : title(r[0]))}</td>${r.slice(1, 8).map(v => `<td>${mil(v)}</td>`).join('')}<td>${pct(r[8])}</td></tr>`).join('');
      return `
      <div class="section-label">Sócios e terceiros</div>
      <div class="kpis">
        ${kpi('Total distribuído', money(-(st[1] + st[2])), 'retiradas + lucro a terceiros', true)}
        ${kpi('Lucro a terceiros', money(st[2]), '')}
        ${kpi('Retirada de sócios', money(st[1]), '')}
        ${kpi('Aporte de sócios', money(st[0]), 'entradas')}
        ${kpi('Beneficiários', '17', 'pessoas / empresas com movimento')}
      </div>
      <div class="grid g32">
        ${card('Resumo por pessoa / empresa', 'R$ mil · líquido = aporte + retirada + lucro a terceiros', `<div class="tbl-wrap scroll"><table class="t"><thead><tr><th>Pessoa / empresa</th><th>Aporte</th><th>Retirada</th><th>Lucro 3º</th><th>Líquido</th></tr></thead><tbody>${soc}</tbody></table></div>`)}
        ${card('Distribuições por ano', 'Líquido de aportes, retiradas e lucro a terceiros (saídas)', cv('c_soc_ano', 'tall'))}
      </div>
      <div class="section-label">Intercompany · quem deve para quem</div>
      <div class="grid g2">
        ${card('Posição líquida por empresa', 'Aporte de capital entre empresas · à direita = devedora líquida, à esquerda = credora líquida', cv('c_ic'))}
        ${card('Saldo por par de empresas', 'Saldo devido', `<div class="tbl-wrap"><table class="t"><thead><tr><th class="l">Quem deve</th><th class="l">Para quem</th><th>Saldo devido</th></tr></thead><tbody>${pares}</tbody></table></div>`)}
      </div>
      <div class="section-label">Aplicações financeiras</div>
      ${card('Rendimento de aplicações por empreendimento', 'Rendimento bruto, IRRF, IOF e rendimento líquido', `<div class="tbl-wrap"><table class="t"><thead><tr><th>Empreendimento</th><th>Rend. bruto</th><th>IRRF</th><th>IOF</th><th>Rend. líquido</th><th>Alíquota IRRF</th></tr></thead><tbody>${inv}</tbody></table></div>`)}
      <div class="section-label">Impostos</div>
      <div class="grid">
        ${card('Impostos pagos por empreendimento', 'Por tributo · regime de caixa · total ' + money(-D.imp[D.imp.length - 1][7]), cv('c_imp'))}
      </div>
      <div class="grid">
        ${card('Detalhe por tributo', 'R$ mil', `<div class="tbl-wrap"><table class="t"><thead><tr><th>Empreend.</th><th>PIS/COFINS</th><th>IRPJ</th><th>CSLL</th><th>IRPJ/CSLL</th><th>RET</th><th>Imp. fed.</th><th>Total</th><th>%</th></tr></thead><tbody>${imp}</tbody></table></div>`)}
      </div>`;
    },
    charts() {
      chart('c_soc_ano', { data: { labels: D.socios_anos, datasets: [bar('Distribuição líquida', D.socios_anual.map(v => -v), C.ink)] },
        options: { scales: { x: plainAxis, y: moneyAxis }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + full(c.parsed.y) } } } } });
      const ic = D.ic_pos.slice().sort((a, b) => b[1] - a[1]);
      chart('c_ic', { data: { labels: ic.map(x => title(x[0])), datasets: [bar('Saldo líquido', ic.map(x => x[1]), ic.map(x => x[1] >= 0 ? C.s8 : C.s1))] },
        options: { indexAxis: 'y', scales: { x: moneyAxis, y: plainAxis }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + ic[c.dataIndex][2] + ': ' + full(Math.abs(c.parsed.x)) } } } } });
      const rows = D.imp.filter(r => r[0] !== 'Total' && Math.abs(r[7]) > 0);
      const trib = ['PIS/COFINS', 'IRPJ', 'CSLL', 'IRPJ/CSLL', 'RET', 'Imp. federais'], col = [C.s1, C.s2, C.s3, C.s4, C.s5, C.s6];
      chart('c_imp', { data: { labels: rows.map(r => title(r[0])), datasets: trib.map((t, i) => bar(t, rows.map(r => -r[i + 1]), col[i], { stack: 's' })) },
        options: { indexAxis: 'y', scales: { x: Object.assign({ stacked: true }, moneyAxis), y: Object.assign({ stacked: true }, plainAxis) },
          plugins: { tooltip: { filter: c => c.parsed.x > 0, callbacks: { label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.x), footer: it => 'Total: ' + full(-rows[it[0].dataIndex][7]) } } } } });
    }
  };

  /* ================================================================= */
  /*                        ORÇADO x REALIZADO                         */
  /* ================================================================= */
  PAGES.orcado = {
    title: 'Orçado x Realizado', _sub: '', get sub() { return this._sub || 'Fluxo de caixa do mês · orçado x realizado'; }, set sub(v) { this._sub = v; },
    html() {
      const O = D.orcado;
      if (!O) return card('Orçado x Realizado', '', '<div class="dim" style="padding:20px 0">Arquivo de orçado não carregado nesta atualização.</div>');
      this.sub = 'Fluxo de caixa – orçado x realizado – ' + O.mes + ' · valores em R$';
      const nome = o => /^Todos/.test(o) ? o : title(o);
      const desv = O.desvios.map(d => { const tot = /^Efeito total/.test(d[0]);
        return `<tr class="${tot ? 'total' : ''}"><td class="l wrap2">${esc(d[0])}</td><td class="${d[1] < 0 ? 'neg' : 'posv'}"><b>${full(d[1])}</b></td><td class="wrapc">${esc(d[2] || '')}</td></tr>`; }).join('');
      const gpe = O.geracao_empresas.map(g => { const tot = /^Total/.test(g[0]), v = g[2] - g[1];
        return `<tr class="${tot ? 'total' : ''}"><td class="l wrap2">${esc(/^Total|^Bambuzal/.test(g[0]) ? g[0] : title(g[0]))}</td><td>${full(g[1])}</td><td>${full(g[2])}</td><td class="${v < 0 ? 'neg' : 'posv'}">${full(v)}</td><td>${g[1] ? pct(v / Math.abs(g[1])) : '<span class="dim">–</span>'}</td></tr>`; }).join('');
      const rec = O.receita_emp.map(r => { const tot = r[0] === 'Total', v = r[2] - r[1];
        return `<tr class="${tot ? 'total' : ''}"><td class="l">${tot ? 'Total' : sw(EMP_COLOR[r[0]] || '#999') + esc(title(r[0]))}</td><td>${full(r[1])}</td><td>${full(r[2])}</td><td class="${v < 0 ? 'neg' : 'posv'}">${full(v)}</td><td>${r[1] ? pct(v / r[1]) : '<span class="dim">–</span>'}</td></tr>`; }).join('');
      return `
      <div class="selbar">
        <label for="orcSel">Empresa / empreendimento</label>
        <select id="orcSel">${O.lista.map(o => `<option value="${esc(o)}">${esc(nome(o))}</option>`).join('')}</select>
        <span class="selhint">Todos = consolidado</span>
      </div>
      <div class="kpis" id="orcKpis"></div>
      <div class="grid">
        ${card('1. Orçado x realizado por linha', 'Variação = realizado − orçado · positivo = favorável ao caixa · % sobre o orçado', '<div class="tbl-wrap" id="orcTbl"></div>')}
      </div>
      <div class="grid" style="margin-top:16px">
        ${card('Orçado x realizado por linha', '<span id="orcChartNote"></span>', cv('c_orc_var', 'tall'))}
      </div>
      <div class="section-label">Visão consolidada (Todos)</div>
      <div class="grid g32">
        ${card('2. Principais desvios', 'Impacto na geração líquida de caixa do mês · comentários da planilha', `<div class="tbl-wrap"><table class="t"><thead><tr><th class="l">Desvio</th><th>Impacto (R$)</th><th class="l">Comentário</th></tr></thead><tbody>${desv}</tbody></table></div>`)}
        ${card('Principais desvios · orçado x realizado', 'R$ · grupo consolidado (Todos) · custos aparecem negativos', cv('c_orc_desv', 'tall'))}
      </div>
      <div class="grid">
        ${card('3. Geração líquida por empresa', 'Orçado ' + O.mes + ' x realizado ' + O.mes, `<div class="tbl-wrap"><table class="t"><thead><tr><th class="l">Empresa</th><th>Orçado</th><th>Realizado</th><th>Variação (R$)</th><th>Variação %</th></tr></thead><tbody>${gpe}</tbody></table></div><div class="note" style="margin:10px 0 0">${esc(O.nota)}</div>`)}
      </div>
      <div class="grid g2">
        ${card('4. ' + esc(O.titulo_rec || 'Receitas por empreendimento'), 'Receita (sem distratos) · orçado x realizado', `<div class="tbl-wrap"><table class="t"><thead><tr><th class="l">Empreendimento</th><th>Orçado</th><th>Realizado</th><th>Variação (R$)</th><th>Variação %</th></tr></thead><tbody>${rec}</tbody></table></div>`)}
        ${card('Receita por empreendimento', 'Orçado x realizado · R$', cv('c_orc_rec'))}
      </div>`;
    },
    after() {
      const O = D.orcado; if (!O) return;
      const nome = o => /^Todos/.test(o) ? o : title(o);
      $('#pageSub').textContent = this.sub;
      // gráficos consolidados
      const dv = O.desvios.filter(d => !/^Efeito total/.test(d[0]));
      const BT = O.base['Todos'] || {};
      const lin = Object.keys(BT);
      const linhasDoDesvio = t => {
        if (/^Receita/i.test(t)) return ['Receita', 'Distrato'].filter(l => BT[l]);
        const par = (t.match(/\(([^)]*)\)/) || [])[1];
        if (par) { const ls = par.split('+').map(x => x.trim()).map(x => lin.find(l => l.toLowerCase() === x.toLowerCase())).filter(Boolean); if (ls.length) return ls; }
        return lin.filter(l => t.toLowerCase().includes(l.toLowerCase())).sort((a, b) => b.length - a.length).slice(0, 1);
      };
      const dc = dv.map(d => { const ls = linhasDoDesvio(d[0]); const o = ls.reduce((a, l) => a + BT[l][0], 0), r = ls.reduce((a, l) => a + BT[l][1], 0); return { nome: d[0], ls, o, r, imp: d[1] }; });
      const quebra = t => { t = t.replace(/\s*\(.*\)/, ''); const w = t.split(' '), out = []; let cur = ''; w.forEach(x => { if ((cur + ' ' + x).trim().length > 11) { out.push(cur.trim()); cur = x; } else cur += ' ' + x; }); if (cur.trim()) out.push(cur.trim()); return out; };
      chart('c_orc_desv', { data: { labels: dc.map(d => d.ls.length ? quebra(d.ls.includes('Receita') ? 'Receitas' : d.ls.map(l => l.replace('Administrativo', 'Adm.')).join(' + ')) : quebra(d.nome)), datasets: [bar('Orçado', dc.map(d => d.o), C.orc), bar('Realizado', dc.map(d => d.r), C.real)] },
        options: { scales: { x: Object.assign({}, plainAxis, { ticks: Object.assign({}, plainAxis.ticks || {}, { autoSkip: false, maxRotation: 0 }) }), y: moneyAxis }, plugins: { tooltip: { callbacks: { title: it => dc[it[0].dataIndex].nome, label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.y), footer: it => { const d = dc[it[0].dataIndex]; return 'Impacto no caixa: ' + full(d.imp) + (d.ls.length > 1 ? '\nLinhas: ' + d.ls.join(' + ') : ''); } } } } } });
      const re = O.receita_emp.filter(r => r[0] !== 'Total');
      chart('c_orc_rec', { data: { labels: re.map(r => title(r[0])), datasets: [bar('Orçado', re.map(r => r[1]), C.orc), bar('Realizado', re.map(r => r[2]), C.real)] },
        options: { scales: { x: plainAxis, y: moneyAxis }, plugins: { tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.y), footer: it => { const r = re[it[0].dataIndex]; return 'Variação: ' + full(r[2] - r[1]) + (r[1] ? ' (' + pct((r[2] - r[1]) / r[1]) + ')' : ''); } } } } } });
      // por empresa (seletor)
      const SUB = { 'Receitas': 'Total receitas', 'Custos e despesas': 'Total custos e despesas', 'Sócios e resultado': 'Total sócios e resultado' };
      const render = () => {
        const sel = $('#orcSel').value, B = O.base[sel] || {};
        const val = l => B[l] || [0, 0];
        const rows = []; const tot = {}; let G = [0, 0];
        O.linhas.forEach(([l, g], i) => {
          const v = val(l); rows.push({ l, g, o: v[0], r: v[1] });
          tot[g] = tot[g] || [0, 0]; tot[g][0] += v[0]; tot[g][1] += v[1]; G[0] += v[0]; G[1] += v[1];
          const nxt = O.linhas[i + 1];
          if (SUB[g] && (!nxt || nxt[1] !== g)) rows.push({ l: SUB[g], g, o: tot[g][0], r: tot[g][1], sub: true });
        });
        rows.push({ l: 'Geração líquida de caixa', g: 'Caixa', o: G[0], r: G[1], tot: true });
        const vp = (o, r) => o === 0 ? '<span class="dim">–</span>' : pct((r - o) / Math.abs(o));
        const cell = v => Math.abs(v) < 0.5 ? '<span class="dim">–</span>' : (v < 0 ? '<span class="neg">' + full(v) + '</span>' : full(v));
        const vc = v => Math.abs(v) < 0.5 ? '<span class="dim">–</span>' : `<span class="${v < 0 ? 'neg' : 'posv'}">${v > 0 ? '+' : ''}${full(v)}</span>`;
        let lastG = '';
        $('#orcTbl').innerHTML = `<table class="t orc"><thead><tr><th class="l">Linha</th><th>Orçado ${esc(O.mes)}</th><th>Realizado ${esc(O.mes)}</th><th>Variação (R$)</th><th>Variação %</th></tr></thead><tbody>` +
          rows.map(x => { const gh = (!x.sub && !x.tot && x.g !== lastG) ? `<tr class="ghead"><td colspan="5">${esc(x.g)}</td></tr>` : ''; if (!x.sub && !x.tot) lastG = x.g;
            return gh + `<tr class="${x.tot ? 'total gtot' : x.sub ? 'sub' : ''}"><td class="l">${esc(x.l)}</td><td>${cell(x.o)}</td><td>${cell(x.r)}</td><td>${vc(x.r - x.o)}</td><td>${vp(x.o, x.r)}</td></tr>`; }).join('') + '</tbody></table>';
        // conferência com a geração da aba Fluxo grupo
        const gf = O.geracao[sel];
        const conf = gf ? (Math.abs(gf[0] - G[0]) < 1 && Math.abs(gf[1] - G[1]) < 1 ? '✓ confere com a geração líquida da aba Fluxo grupo' : '⚠ difere da geração da aba Fluxo grupo') : '';
        const Rc = tot['Receitas'] || [0, 0], Cu = tot['Custos e despesas'] || [0, 0], So = tot['Sócios e resultado'] || [0, 0];
        const k = (l, o, r, hero) => kpi(l, money(r), `orçado ${money(o)} · <b style="color:${hero ? '#fff' : (r - o) < 0 ? '#a32020' : '#0d5a2e'}">${(r - o) > 0 ? '+' : ''}${money(r - o)}</b>`, hero);
        $('#orcKpis').innerHTML = k('Total receitas', Rc[0], Rc[1]) + k('Custos e despesas', Cu[0], Cu[1]) + k('Sócios e resultado', So[0], So[1]) + k('Geração líquida de caixa', G[0], G[1], true) +
          kpi('Variação da geração', ((G[1] - G[0]) > 0 ? '+' : '') + money(G[1] - G[0]), G[0] ? pct((G[1] - G[0]) / Math.abs(G[0])) + ' sobre o orçado' : 'sem orçado para comparar');
        // gráfico de variação por linha
        const vl = O.linhas.map(([l]) => [l, val(l)]).filter(x => Math.abs(x[1][0]) > 0.5 || Math.abs(x[1][1]) > 0.5);
        $('#orcChartNote').textContent = 'R$ · ' + nome(sel) + ' · custos e saídas aparecem negativos · passe o mouse para ver a variação';
        const qb = t => { const w = t.split(' '), out = []; let cur = ''; w.forEach(x => { if ((cur + ' ' + x).trim().length > 12) { out.push(cur.trim()); cur = x; } else cur += ' ' + x; }); if (cur.trim()) out.push(cur.trim()); return out; };
        chart('c_orc_var', { data: { labels: vl.map(x => qb(x[0])), datasets: [bar('Orçado', vl.map(x => x[1][0]), C.orc), bar('Realizado', vl.map(x => x[1][1]), C.real)] },
          options: { scales: { x: Object.assign({}, plainAxis, { ticks: Object.assign({}, plainAxis.ticks || {}, { autoSkip: false, maxRotation: 0 }) }), y: moneyAxis }, plugins: { tooltip: { callbacks: { title: it => vl[it[0].dataIndex][0], label: c => ' ' + c.dataset.label + ': ' + full(c.parsed.y), footer: it => { const v = vl[it[0].dataIndex][1], d = v[1] - v[0]; return 'Variação: ' + (d >= 0 ? '+' : '') + full(d) + (d >= 0 ? ' (favorável)' : ' (desfavorável)'); } } } } } });
      };
      $('#orcSel').addEventListener('change', render);
      render();
    }
  };
})();
