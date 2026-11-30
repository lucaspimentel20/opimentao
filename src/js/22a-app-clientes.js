// ============ APP DE CELULAR: SÓ CONSULTA DE CLIENTES (clientes.html) ============
// Mostra quem deve, notas pendentes com os produtos, pagamentos e compras. Não altera nada.
const MODO_CLIENTES = "__MODO__" === "clientes";

function qtdItemTxt(i) { return i.unidade === "cx" ? cxMeiaTxt(i.caixas, i.meias) : i.unidade === "meia" ? meiaTxt(i.meias || 1) : kg(i.gramas); }
function foneWa(f) { const t = String(f || "").replace(/\D/g, ""); return t ? (t.length <= 11 ? "55" + t : t) : ""; }

function ItensDaVenda({ c, v }) {
  return html`<div class="mc-itens">${v.itens.map((i) => html`<div class="mc-it"><span>${c.prod.get(i.produtoId)?.nome || i.nome || "Produto"}<small> ${i.antigo ? itemAntigoTxt(i) : qtdItemTxt(i) + " × " + reais(i.preco)}</small></span><b>${reais(i.total)}</b></div>`)}
    ${v.desconto ? html`<div class="mc-it"><span>Desconto</span><b>− ${reais(v.desconto)}</b></div>` : null}
    <div class="mc-it tot"><span>Total da nota</span><b>${reais(v.total)}</b></div>
    ${v.resto ? html`<div class="mc-it"><span>Resto anterior</span><b>${reais(v.resto)}</b></div><div class="mc-it tot"><span>Total devido</span><b>${reais(v.devido)}</b></div>` : null}
    ${v.total - (v.prazo || 0) > 0 ? html`<div class="mc-it"><span>Pago na hora</span><b>${reais(v.total - (v.prazo || 0))}</b></div>` : null}</div>`;
}

function textoCobranca(s, c, cl) {
  const e = extratoFiado(s, c, cl.id);
  const linhas = ["*O Pimentão Hortifruti*", `Olá, ${cl.nome}! Segue o resumo das suas contas em aberto:`, ""];
  for (const t of e.pend) {
    const v = !t.avulso && s.vendas.find((k) => k.id === t.vendaId);
    if (!v && t.itens) { linhas.push(`*${t.descricao || "Nota antiga"}* — ${dataBR(t.criadoEm)}`); for (const i of t.itens) linhas.push(`  ${c.prod.get(i.produtoId)?.nome || i.nome}: ${itemAntigoTxt(i)} = ${reais(i.total)}`); linhas.push(`  Total da nota ${reais(t.totalNota || t.valor)}${t.resto ? " + resto anterior " + reais(t.resto) : ""}${t.pago > 0 ? " · já pago " + reais(t.pago) : ""} · *falta ${reais(t.saldo)}*`, ""); continue; }
    if (!v) { linhas.push(`*${t.descricao || "Valor pendente"}* (${dataBR(t.criadoEm)}) — falta *${reais(t.saldo)}*`, ""); continue; }
    linhas.push(`*Nota ${numVenda(v.id)}* — ${dataHora(v.criadoEm)}`);
    for (const i of v.itens) linhas.push(`  ${c.prod.get(i.produtoId)?.nome || "Produto"}: ${qtdItemTxt(i)} × ${reais(i.preco)} = ${reais(i.total)}`);
    linhas.push(`  Total ${reais(v.total)}${t.pago > 0 ? " · já pago " + reais(t.pago) : ""} · *falta ${reais(t.saldo)}*${t.vencido ? " (VENCIDA)" : ""}`, "");
  }
  linhas.push(`*SALDO EM ABERTO: ${reais(e.deve)}*`);
  return linhas.join("\n");
}

function AppClientes({ s, c }) {
  const h = useHash();
  const [b, setB] = useState(""); const [filtro, setFiltro] = useState("devendo"); const [ordem, setOrdem] = useState("divida");
  const [aberto, setAberto] = useState({}); const [lendo, setLendo] = useState(false);
  const nome = s.pessoas.find((p) => p.id === s.eu)?.nome || s.euNome;
  const atualizar = async () => { setLendo(true); try { await lerDocs(); avisar(); toast("Atualizado"); } catch { toast("Sem internet: mostrando a última cópia.", true); } setLendo(false); };
  const k = (id) => c.clientes.get(id) || { deve: 0, vencido: 0, comprou: 0 };
  const totalDeve = s.clientes.reduce((a, x) => a + k(x.id).deve, 0), totalVenc = s.clientes.reduce((a, x) => a + Math.max(0, k(x.id).vencido), 0);
  const nDev = s.clientes.filter((x) => k(x.id).deve > 0).length;
  const topo = html`<header class="mc-topo"><div class="logo"><${Pimentao} t=${26}/><span><span class="o">O</span> Pimentão <small>Clientes</small></span></div>
    <div class="mc-acoes"><button class="mc-ic" disabled=${lendo} onClick=${atualizar} title="Atualizar">${lendo ? "…" : "⟳"}</button><button class="mc-ic" onClick=${sair} title="Sair">⎋</button></div></header>
    ${s.offline ? html`<div class="aviso-offline">📴 Sem internet — mostrando a última cópia guardada.</div>` : null}`;

  const cl = h.startsWith("c-") ? s.clientes.find((x) => x.id === h.slice(2)) : null;
  if (cl) {
    const kk = k(cl.id);
    const tits = c.titulos.filter((t) => t.clienteId === cl.id);
    const pend = tits.filter((t) => t.saldo > 0).sort((a, z) => (a.criadoEm < z.criadoEm ? -1 : 1));
    const recs = s.recebimentos.filter((r) => r.clienteId === cl.id && !r.estorno).sort((a, z) => (a.criadoEm < z.criadoEm ? 1 : -1)).slice(0, 15);
    const vs = s.vendas.filter((v) => v.clienteId === cl.id && v.status !== "cancelada").sort((a, z) => (a.criadoEm < z.criadoEm ? 1 : -1)).slice(0, 30);
    const cxm = new Map(); for (const m of c.cxMov) if (m.clienteId === cl.id) cxm.set(m.tipoId, (cxm.get(m.tipoId) || 0) - m.q);
    const cxs = [...cxm].filter(([, q]) => q > 0);
    const wa = foneWa(cl.telefone);
    const abre = (id) => setAberto({ ...aberto, [id]: !aberto[id] });
    return html`<div class="mc">${topo}
      <div class="mc-pag">
        <a class="mc-volta" href="#">← Clientes</a>
        <h1 class="mc-nome">${cl.nome}</h1>${cl.telefone ? html`<div class="txt">${cl.telefone}</div>` : null}
        <div class="mc-botoes">
          ${cl.telefone ? html`<a class="btn out" href=${"tel:" + String(cl.telefone).replace(/\D/g, "")}>📞 Ligar</a>` : null}
          ${wa ? html`<a class="btn out" href=${"https://wa.me/" + wa} target="_blank" rel="noopener">💬 WhatsApp</a>` : null}
          ${pend.length ? html`<a class="btn" href=${"https://wa.me/" + wa + "?text=" + encodeURIComponent(textoCobranca(s, c, cl))} target="_blank" rel="noopener">📤 Mandar cobrança</a>` : null}
        </div>
        <div class="mc-resumo">
          <div class=${"mc-box " + (kk.deve > 0 ? "alerta" : "bom")}><small>Deve</small><b>${reais(kk.deve)}</b>${cl.limite ? html`<small>limite ${reais(cl.limite)}</small>` : null}</div>
          <div class=${"mc-box " + (kk.vencido > 0 ? "ruim" : "")}><small>Vencido</small><b>${reais(Math.max(0, kk.vencido))}</b></div>
          <div class="mc-box"><small>Já comprou</small><b>${reais(kk.comprou)}</b></div>
          <div class="mc-box"><small>Caixas com ele</small><b>${cxs.reduce((a, [, q]) => a + q, 0)}</b></div>
        </div>
        ${cxs.length ? html`<div class="card"><h2>Caixas vazias com o cliente</h2>${cxs.map(([t, q]) => html`<div class="mc-it"><span>${c.tipos.get(t)?.nome || "Caixa"}</span><b>${q}</b></div>`)}</div>` : null}
        <div class="card"><h2>Contas em aberto ${pend.length ? html`<span class="tag warn">${pend.length}</span>` : null}</h2>
          ${pend.length ? pend.map((t) => { const v = !t.avulso && s.vendas.find((x) => x.id === t.vendaId); const id = "p" + t.vendaId;
            return html`<div class="mc-linha" onClick=${() => (v || t.itens) && abre(id)}>
              <div class="mc-l1"><span><b>${t.avulso ? t.descricao || "Valor pendente" : "Nota " + numVenda(t.vendaId)}</b><small>${t.avulso ? dataBR(t.criadoEm) : dataHora(t.criadoEm)}${t.venc ? " · vence " + dataBR(t.venc) : ""}</small></span>
                <span class="r"><b class=${t.vencido ? "neg" : ""}>${reais(t.saldo)}</b><small>${t.vencido ? "VENCIDA" : t.pago > 0 ? "pagou " + reais(t.pago) : t.itens ? "nota antiga · toque p/ ver" : t.avulso ? "fora de nota" : "toque p/ ver"}</small></span></div>
              ${aberto[id] && (v || t.itens) ? html`<${ItensDaVenda} c=${c} v=${v || { itens: t.itens.map((i) => ({ ...i, antigo: true })), total: t.totalNota || t.valor, prazo: t.totalNota || t.valor, resto: t.resto, devido: t.valor }}/>` : null}</div>`; }) : html`<p class="ok">Nada em aberto ✓</p>`}
          ${pend.length ? html`<div class="mc-it tot"><span>SALDO EM ABERTO</span><b>${reais(kk.deve)}</b></div>` : null}
        </div>
        <div class="card"><h2>Pagamentos recebidos</h2>${recs.length ? recs.map((r) => html`<div class="mc-it"><span>${dataHora(r.criadoEm)}<small> ${FORMAS[r.forma] || r.forma || ""}</small></span><b>${reais(r.valor)}</b></div>`) : html`<p class="txt">Nenhum pagamento ainda.</p>`}</div>
        <div class="card"><h2>Últimas compras</h2>${vs.length ? vs.map((v) => { const id = "v" + v.id; return html`<div class="mc-linha" onClick=${() => abre(id)}>
            <div class="mc-l1"><span><b>Nota ${numVenda(v.id)}</b><small>${dataHora(v.criadoEm)}</small></span><span class="r"><b>${reais(v.total)}</b><small>${v.prazo ? "fiado " + reais(v.prazo) : "pago"}</small></span></div>
            ${aberto[id] ? html`<${ItensDaVenda} c=${c} v=${v}/>` : null}</div>`; }) : html`<p class="txt">Nenhuma compra.</p>`}</div>
      </div><${Toast}/></div>`;
  }

  const q = b.trim().toLowerCase();
  let lista = s.clientes.filter((x) => x.ativo !== false && (`${x.nome} ${x.telefone || ""}`).toLowerCase().includes(q));
  if (!q && filtro === "devendo") lista = lista.filter((x) => k(x.id).deve > 0);
  if (!q && filtro === "vencido") lista = lista.filter((x) => k(x.id).vencido > 0);
  lista.sort((a, z) => (ordem === "divida" ? k(z.id).deve - k(a.id).deve || a.nome.localeCompare(z.nome) : a.nome.localeCompare(z.nome)));
  const chip = (v, r) => html`<button class=${"mc-chip " + (filtro === v ? "on" : "")} onClick=${() => setFiltro(v)}>${r}</button>`;
  return html`<div class="mc">${topo}
    <div class="mc-pag">
      <div class="mc-resumo">
        <div class="mc-box alerta"><small>A receber</small><b>${reais(totalDeve)}</b><small>${nDev} cliente${nDev === 1 ? "" : "s"}</small></div>
        <div class=${"mc-box " + (totalVenc ? "ruim" : "")}><small>Vencido</small><b>${reais(totalVenc)}</b></div>
      </div>
      <input class="mc-busca" type="search" placeholder="🔎 Buscar cliente ou telefone" value=${b} onInput=${(e) => setB(e.target.value)}/>
      <div class="mc-chips">${chip("devendo", "Devendo")}${chip("vencido", "Vencidos")}${chip("todos", "Todos")}
        <button class="mc-chip" onClick=${() => setOrdem(ordem === "divida" ? "nome" : "divida")}>${ordem === "divida" ? "↓ Maior dívida" : "A–Z"}</button></div>
      ${lista.length ? lista.map((x) => { const kk = k(x.id); return html`<a class="mc-cli" href=${"#c-" + x.id}>
          <span><b>${x.nome}</b><small>${x.telefone || "sem telefone"}</small></span>
          <span class="r">${kk.deve > 0 ? html`<b>${reais(kk.deve)}</b>${kk.vencido > 0 ? html`<small class="neg">vencido ${reais(kk.vencido)}</small>` : html`<small>em aberto</small>`}` : html`<small class="ok">em dia</small>`}</span></a>`; })
        : html`<p class="txt" style="text-align:center;padding:20px">${q ? "Nenhum cliente encontrado." : filtro === "todos" ? "Nenhum cliente." : "Ninguém nesta lista 🎉"}</p>`}
      <p class="txt" style="text-align:center;margin-top:14px"><small>${nome} · só consulta · atualizado ${s.atualizadoEm ? dataHora(new Date(s.atualizadoEm).toISOString()) : ""}</small></p>
    </div><${Toast}/></div>`;
}
