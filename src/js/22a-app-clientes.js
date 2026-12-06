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

// dar baixa numa nota (ou parte dela). Se a pessoa tem caixa aberto, entra no caixa dela; senão fica só a baixa.
function BaixaNota({ cl, t, onFechar }) {
  const [v, setV] = useState(txtReais(t.saldo)); const [forma, setForma] = useState("dinheiro"); const [chave] = useState(novoId("R")); const [oc, rodar] = useAcao();
  const val = paraCentavos(v); const ok = Number.isFinite(val) && val > 0 && val <= t.saldo; const sess = sessaoMinha(S);
  return html`<${Modal} titulo=${"Dar baixa — " + (t.avulso ? t.descricao || "Nota antiga" : "Nota " + numVenda(t.vendaId))} sub=${cl.nome + " · deve nesta nota " + reais(t.saldo)} onFechar=${onFechar} rod=${html`<button class="btn out" onClick=${onFechar}>Voltar</button><button class="btn" disabled=${!ok || oc} onClick=${() => rodar(async () => {
    await gravar("recebimentos", chave, { clienteId: cl.id, valor: val, forma, sessaoId: sess?.id || null, ...(sess ? {} : { foraDoCaixa: true }), alocacoes: [{ vendaId: t.vendaId, valor: val }], origem: "celular", criadoPor: S.eu, criadoEm: agora() }); onFechar();
  }, val === t.saldo ? "Nota quitada ✅" : "Baixa parcial registrada")}>${ok ? (val === t.saldo ? "Quitar " : "Dar baixa de ") + reais(val) : "Dar baixa"}</button>`}>
    <${Campo} r="Valor pago (R$)" d=${val > 0 && val < t.saldo ? "Baixa parcial: fica faltando " + reais(t.saldo - val) : "Valor todo: a nota fica quitada"}><input data-reais inputmode="numeric" value=${v} onInput=${(e) => setV(e.target.value)} style="font-size:1.3rem"/></${Campo}>
    ${val > t.saldo ? html`<p class="av">Passa do que deve nesta nota (${reais(t.saldo)}).</p>` : null}
    <${Campo} r="Como pagou"><div class="mc-chips" style="flex-wrap:wrap">${FORMAS_SEL.map(([k, r]) => html`<button class=${"mc-chip " + (forma === k ? "on" : "")} onClick=${() => setForma(k)}>${r}</button>`)}</div></${Campo}>
    <small class="txt">${sess ? "Entra no seu caixa aberto." : "Você não está com caixa aberto: fica registrada só a baixa da nota (não entra em caixa)."}</small>
  </${Modal}>`;
}

function AppClientes({ s, c }) {
  const h = useHash();
  const [b, setB] = useState(""); const [aberto, setAberto] = useState({}); const [lendo, setLendo] = useState(false); const [baixa, setBaixa] = useState(null);
  const nome = s.pessoas.find((p) => p.id === s.eu)?.nome || s.euNome;
  const atualizar = async () => { setLendo(true); try { await lerDocs(); avisar(); toast("Atualizado"); } catch { toast("Sem internet: mostrando a última cópia.", true); } setLendo(false); };
  const deve = (id) => c.clientes.get(id)?.deve || 0;
  const topo = html`<header class="mc-topo"><div class="logo"><${Pimentao} t=${26}/><span><span class="o">O</span> Pimentão <small>Contas</small></span></div>
    <div class="mc-acoes"><button class="mc-ic" disabled=${lendo} onClick=${atualizar} title="Atualizar">${lendo ? "…" : "⟳"}</button><button class="mc-ic" onClick=${sair} title="Sair">⎋</button></div></header>
    ${s.offline ? html`<div class="aviso-offline">📴 Sem internet — mostrando a última cópia guardada.</div>` : null}`;

  const cl = h.startsWith("c-") ? s.clientes.find((x) => x.id === h.slice(2)) : null;
  if (cl) {
    const pend = c.titulos.filter((t) => t.clienteId === cl.id && t.saldo > 0).sort((a, z) => (a.criadoEm < z.criadoEm ? -1 : 1));
    const wa = foneWa(cl.telefone);
    const abre = (id) => setAberto({ ...aberto, [id]: !aberto[id] });
    return html`<div class="mc">${topo}
      <div class="mc-pag">
        <a class="mc-volta" href="#">← Contas</a>
        <h1 class="mc-nome">${cl.nome}</h1>
        <div class=${"mc-box " + (deve(cl.id) > 0 ? "alerta" : "bom")} style="align-items:center;padding:14px"><small>Está devendo</small><b style="font-size:2rem">${reais(deve(cl.id))}</b><small>${pend.length} nota${pend.length === 1 ? "" : "s"} em aberto</small></div>
        ${pend.length ? pend.map((t) => { const v = !t.avulso && s.vendas.find((x) => x.id === t.vendaId); const id = "p" + t.vendaId;
          return html`<div class="card mc-nota">
            <div class="mc-l1" onClick=${() => abre(id)} style="cursor:pointer"><span><b>${t.avulso ? t.descricao || "Nota antiga" : "Nota " + numVenda(t.vendaId)}</b><small>${dataBR(t.criadoEm)} · ${aberto[id] ? "esconder" : "ver o que levou"} ${aberto[id] ? "▲" : "▼"}</small></span>
              <span class="r"><small>deve</small><b class="mc-deve">${reais(t.saldo)}</b></span></div>
            ${aberto[id] ? (v || t.itens ? html`<${ItensDaVenda} c=${c} v=${v || { itens: t.itens.map((i) => ({ ...i, antigo: true })), total: t.totalNota || t.valor, prazo: t.totalNota || t.valor, resto: t.resto, devido: t.valor }}/>` : html`<div class="mc-itens"><div class="mc-it"><span>Valor lançado sem produtos</span><b>${reais(t.valor)}</b></div></div>`) : null}
            ${aberto[id] && t.pago > 0 ? html`<div class="mc-it"><span>Já pagou desta nota</span><b>${reais(t.pago)}</b></div>` : null}
            <button class="btn" onClick=${() => setBaixa(t)}>✅ Dar baixa</button></div>`; }) : html`<p class="ok" style="text-align:center">Nada em aberto ✓</p>`}
        ${pend.length && wa ? html`<a class="btn out" href=${"https://wa.me/" + wa + "?text=" + encodeURIComponent(textoCobranca(s, c, cl))} target="_blank" rel="noopener">📤 Mandar cobrança no WhatsApp</a>` : null}
      </div>${baixa ? html`<${BaixaNota} cl=${cl} t=${baixa} onFechar=${() => setBaixa(null)}/>` : null}<${Toast}/></div>`;
  }

  const q = b.trim().toLowerCase();
  const lista = s.clientes.filter((x) => deve(x.id) > 0 && (`${x.nome} ${x.telefone || ""}`).toLowerCase().includes(q)).sort((a, z) => deve(z.id) - deve(a.id) || a.nome.localeCompare(z.nome));
  const total = s.clientes.reduce((a, x) => a + deve(x.id), 0);
  return html`<div class="mc">${topo}
    <div class="mc-pag">
      <div class="mc-box alerta" style="align-items:center;padding:14px"><small>Total a receber</small><b style="font-size:1.8rem">${reais(total)}</b></div>
      <input class="mc-busca" type="search" placeholder="🔎 Buscar cliente" value=${b} onInput=${(e) => setB(e.target.value)}/>
      ${lista.length ? lista.map((x) => html`<a class="mc-cli" href=${"#c-" + x.id}><b>${x.nome}</b><b class="mc-deve">${reais(deve(x.id))}</b></a>`)
        : html`<p class="txt" style="text-align:center;padding:20px">${q ? "Ninguém devendo com esse nome." : "Ninguém devendo 🎉"}</p>`}
      <p class="txt" style="text-align:center;margin-top:14px"><small>${nome}${s.atualizadoEm ? " · atualizado " + dataHora(new Date(s.atualizadoEm).toISOString()) : ""}</small></p>
    </div><${Toast}/></div>`;
}
