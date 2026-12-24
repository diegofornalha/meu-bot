// As páginas /cortesia (Compartilhado) e /cortesia/videos (meu-bot-video): manda o e-mail a POST /cortesia/checkout e leva a pessoa ao checkout que o site criou para ela.
// ?pago=1 (a volta do pagamento, quando a oferta não tem página de obrigado própria) mostra o "Pagamento recebido".
// ?email=… preenche o campo (a página de vendas pode mandar o e-mail que a pessoa já digitou lá).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const comprar = $("cortesia-comprar"), paga = $("cortesia-paga");
  if (q.get("pago") === "1" && comprar && paga) { comprar.hidden = true; paga.hidden = false; return; }
  const f = $("cortesia-form"), campo = $("cortesia-email"), aviso = $("cortesia-aviso");
  if (!f || !campo || !aviso) return;
  const botao = f.querySelector("button");
  const oferta = location.pathname === "/cortesia/videos" ? { oferta: "videos" } : {};
  const padrao = aviso.textContent;
  const email = q.get("email");
  if (email && email.length <= 254 && campo.value === "") campo.value = email.trim();
  const dizer = (classe, texto) => { aviso.className = `lista-aviso${classe ? ` ${classe}` : ""}`; aviso.textContent = texto; };
  campo.addEventListener("input", () => { if (aviso.textContent !== padrao) dizer("", padrao); });
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    if (campo.value.trim() === "" || !botao || botao.disabled) return;
    botao.disabled = true; dizer("", "Abrindo o pagamento…");
    fetch("/cortesia/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: campo.value, ...oferta }) })
      .then((r) => r.json().catch(() => null).then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (ok && j && typeof j.url === "string" && /^https:\/\/([a-z0-9-]+\.)*abacatepay\.com\//.test(j.url)) { location.href = j.url; return; }
        // A frase vem pronta do site ("este e-mail já usou os 3 dias; …"): só ganha a maiúscula e o ponto.
        const erro = j && typeof j.erro === "string" && j.erro !== "" ? j.erro : "não deu para abrir o pagamento; tente de novo";
        dizer("ruim", `${erro.charAt(0).toUpperCase()}${erro.slice(1)}.`); botao.disabled = false;
      })
      .catch(() => { dizer("ruim", "Sem conexão; tente de novo."); botao.disabled = false; });
  });
})();
