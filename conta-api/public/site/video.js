// A página de vendas do meu-bot-video: vídeos, linha do tempo e a conta por vídeo. Sem estilo embutido no HTML (CSP).
(() => {
const $ = id => document.getElementById(id);

/* VÍDEOS: para trocar, ponha o .mp4 e a capa .jpg em public/site/video e edite a lista. */
const VIDEOS = [
  { a: "predio",   t: "O prédio que se abre",          g: "Histórias",    s: 12, som: true },
  { a: "vendinha", t: "A vendinha de papel",           g: "Histórias",    s: 27, som: true },
  { a: "blocos",   t: "Cidade de blocos",              g: "Histórias",    s: 12, som: true },
  { a: "traco",    t: "Uma linha só",                  g: "Histórias",    s: 12, som: true },
  { a: "historia", t: "A luz do prédio",               g: "Histórias",    s: 97, som: true },
  { a: "vulcao",   t: "O que há dentro de um vulcão?", g: "Por dentro",   s: 20 },
  { a: "cadeado",  t: "Por que só a chave certa abre?", g: "Por dentro",  s: 18 },
  { a: "hospital", t: "O que há dentro de um hospital?", g: "Por dentro", s: 24 },
  { a: "suez",     t: "Por que o Canal de Suez importa", g: "Mapas",      s: 24 },
  { a: "lagosta",  t: "A guerra da lagosta",           g: "Mapas",        s: 20 }
];
const arq = (v, x) => "/site/video/" + v.a + x;
const info = v => v.g + " · " + v.s + " s" + (v.som ? " · com som" : " · sem som");
const icone = (b, n) => b.querySelector("use").setAttribute("href", "#" + n);
const calmo = matchMedia("(prefers-reduced-motion:reduce)").matches;
const num = (n, d = 1) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

/* celular da abertura */
const hv = $("hv"), naTela = VIDEOS.slice(0, 4);
let atual = 0, parado = calmo, visivel = false;
$("bars").innerHTML = naTela.map(() => "<i></i>").join("");
const tocar = () => { if (!parado && visivel && !$("dlg").open) hv.play().catch(() => {}); else hv.pause(); };
function mostra(n) {
  atual = (n + naTela.length) % naTela.length;
  const v = naTela[atual];
  hv.poster = arq(v, ".jpg"); hv.src = arq(v, ".mp4");
  $("hcap").textContent = v.t; $("hsom").hidden = !v.som;
  [...$("bars").children].forEach((b, i) => b.style.setProperty("--p", i < atual ? 1 : 0));
  tocar();
}
hv.addEventListener("timeupdate", () => $("bars").children[atual].style.setProperty("--p", hv.currentTime / (hv.duration || 1)));
hv.addEventListener("ended", () => mostra(atual + 1));
$("hprev").onclick = () => mostra(atual - 1);
$("hnext").onclick = () => mostra(atual + 1);
const botaoPlay = () => { icone($("hplay"), parado ? "play" : "pause"); $("hplay").setAttribute("aria-label", parado ? "Tocar" : "Pausar"); };
$("hplay").onclick = () => { parado = !parado; botaoPlay(); tocar(); };
$("hsom").onclick = () => { hv.muted = !hv.muted; icone($("hsom"), hv.muted ? "mudo" : "som"); $("hsom").setAttribute("aria-label", hv.muted ? "Ligar o som" : "Desligar o som"); };
botaoPlay(); mostra(0);
new IntersectionObserver(([e]) => { visivel = e.isIntersecting; tocar(); }, { threshold: .25 }).observe(hv);

/* galeria: a prévia toca ao passar o mouse; o clique abre o vídeo grande */
let aberto = 0;
VIDEOS.forEach((v, n) => {
  const b = document.createElement("button");
  b.className = "vid"; b.dataset.g = v.g;
  b.innerHTML = `<img loading="lazy" alt="" src="${arq(v, ".jpg")}"><svg class="i"><use href="#play"/></svg><span>${v.t}<small>${info(v)}</small></span>`;
  b.onclick = () => abre(n);
  if (!calmo && matchMedia("(hover:hover)").matches) {
    b.onmouseenter = () => { const p = document.createElement("video"); p.muted = p.loop = p.playsInline = true; p.src = arq(v, ".mp4"); b.querySelector("img").after(p); p.play().catch(() => {}); };
    b.onmouseleave = () => b.querySelectorAll("video").forEach(p => { p.pause(); p.remove(); });
  }
  $("gal").append(b);
});
["Todos", ...new Set(VIDEOS.map(v => v.g))].forEach((g, i) => {
  const b = document.createElement("button");
  b.textContent = g; b.setAttribute("aria-pressed", i === 0);
  b.onclick = () => { marca("filtro", b); document.querySelectorAll(".vid").forEach(c => c.hidden = i > 0 && c.dataset.g !== g); };
  $("filtro").append(b);
});
function marca(id, b) { $(id).querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); }
function abre(n) {
  aberto = (n + VIDEOS.length) % VIDEOS.length;
  const v = VIDEOS[aberto], d = $("dv");
  para(); d.poster = arq(v, ".jpg"); d.src = arq(v, ".mp4");
  $("dt").textContent = v.t; $("dd").textContent = info(v);
  if (!$("dlg").open) $("dlg").showModal();
  tocar(); d.play().catch(() => {});
}
$("dprev").onclick = () => abre(aberto - 1);
$("dnext").onclick = () => abre(aberto + 1);
$("dx").onclick = () => $("dlg").close();
$("dlg").onclick = e => { if (e.target === $("dlg")) $("dlg").close(); };
$("dlg").addEventListener("close", () => { $("dv").pause(); tocar(); });

/* barras da prova */
let metrica = "v";
const barras = () => { const bs = [...document.querySelectorAll(".bar")], m = Math.max(...bs.map(b => +b.dataset[metrica])); bs.forEach(b => b.firstChild.style.width = b.dataset[metrica] / m * 100 + "%"); };
$("metrica").querySelectorAll("button").forEach(b => b.onclick = () => { metrica = b.dataset.m; marca("metrica", b); barras(); });
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { barras(); o.disconnect(); } }, { threshold: .3 }).observe($("metrica").parentElement);

/* linha do tempo: volume em dB, com o salto aos 9,5 s */
const FIM = 16.5, SALTO = 9.5, db = t => t < SALTO ? -22 : -13;
const ATOS = [[0, "Ato 1 · A isca e a placa escondida"], [3.4, "Ato 2 · O pedestal de laboratório"], [SALTO, "Ato 3 · A explosão do trocadilho"]];
let pts = [];
for (let x = 0; x <= 1000; x += 4) {
  const alto = x / 1000 * FIM >= SALTO, onda = Math.sin(x * .19) * .6 + Math.sin(x * .073) * .4;
  pts.push(x + "," + (alto ? 52 + onda * 13 : 126 + onda * 6).toFixed(1));
}
$("linha").setAttribute("d", "M" + pts.join("L"));
$("area").setAttribute("d", "M0,170L" + pts.join("L") + "L1000,170Z");
let t0 = 0, quadro = 0, audio, osc, ganho;
function pinta(t) {
  const n = t < 3.4 ? 0 : t < SALTO ? 1 : 2;
  $("tt").textContent = num(t) + " s"; $("agulha").style.left = t / FIM * 100 + "%";
  $("tr").setAttribute("aria-valuetext", num(t) + " segundos, " + ATOS[n][1]);
  if ($("tact").textContent !== ATOS[n][1]) { $("tact").textContent = ATOS[n][1]; $("tdb").textContent = "Volume: −" + -db(t) + " dB"; }
  if (ganho) ganho.gain.setTargetAtTime(.45 * 10 ** (db(t) / 20), audio.currentTime, .015);
}
function para() {
  cancelAnimationFrame(quadro); quadro = 0;
  if (osc) { osc.stop(); osc = ganho = null; }
  icone($("tplay"), "play"); $("tplay").querySelector("span").textContent = "Tocar os 16 segundos";
}
$("tplay").onclick = () => {
  if (quadro) return para();
  let t = +$("tr").value; if (t >= FIM) t = 0;
  audio ??= new AudioContext(); audio.resume();
  osc = audio.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = 150;
  const f = audio.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1400;
  ganho = audio.createGain(); ganho.gain.value = 0; osc.connect(f).connect(ganho).connect(audio.destination); osc.start();
 icone($("tplay"), "pause"); $("tplay").querySelector("span").textContent = "Parar";
  t0 = performance.now() - t * 1000;
  const passo = () => { const a = Math.min(FIM, Math.max(0, (performance.now() - t0) / 1000)); $("tr").value = a; pinta(a); if (a >= FIM) para(); else quadro = requestAnimationFrame(passo); };
  quadro = requestAnimationFrame(passo);
};
$("tr").addEventListener("input", e => { const t = +e.target.value; t0 = performance.now() - t * 1000; pinta(t); });
document.addEventListener("visibilitychange", () => { if (document.hidden) para(); });
pinta(0);

/* quanto sai cada vídeo (com a primeira semana à venda, a página não tem a conta) */
const conta = () => {
  const n = +$("qtd").value, t = n + (n === 1 ? " vídeo" : " vídeos");
  $("qn").textContent = t; $("qtd").setAttribute("aria-valuetext", t);
  $("qv").textContent = "R$ " + num(+$("qv").dataset.preco / n, 2);
};
if ($("qtd")) { $("qtd").addEventListener("input", conta); conta(); }
})();
