### Módulos: importar pelo link aceita atalhos internos do repositório
#### Corrigido
- Importar um módulo pelo link recusava qualquer repositório com atalhos (symlinks), como o `meu-bot-video-biblia`. Agora os atalhos que apontam para dentro do próprio repositório passam; os que apontam para fora dele (caminho absoluto ou que sai da pasta), em círculo ou quebrados continuam recusados, e a prévia diz qual atalho é o problema.
