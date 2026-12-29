// O tema antes da primeira pintura: o escolhido no console ou, sem escolha, o do celular.
(() => { let t = null; try { t = localStorage.getItem("meu-bot.console.tema"); } catch { /* sem armazenamento */ } document.documentElement.dataset.tema = t === "escuro" ? "escuro" : t === "claro" ? "claro" : "sistema"; })();
