// Um "app aberto" de mentira para os testes de scripts/app-fechar.mjs e do hook de rebuild: um servidor HTTP num socket
// Unix que responde GET /uso com o status e o JSON dados (qualquer outra rota: 404, como o app de verdade).
//   node uso-falso.mjs <socket> <status> '<json>'      → escreve "pronto" quando está escutando
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const [sock, status, json] = process.argv.slice(2);
fs.mkdirSync(path.dirname(sock), { recursive: true });
try { fs.unlinkSync(sock); } catch { /* não existia */ }
http.createServer((req, res) => {
  const ok = req.url === "/uso";
  res.writeHead(ok ? Number(status) : 404, { "Content-Type": "application/json" });
  res.end(ok ? json : JSON.stringify({ erro: `rota desconhecida: ${req.url}` }));
}).listen(sock, () => process.stdout.write("pronto\n"));
