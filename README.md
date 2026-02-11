# PathFlow (site)

Um site que **lê a estrutura de uma pasta escolhida pelo usuário** e a exibe como um **fluxograma**, com **barra de pesquisa em destaque** para encontrar **pastas e arquivos** e mostrar o **caminho completo**.

> ✅ Tudo roda **localmente no navegador** (sem enviar nada para servidor).

## Por que ele não mostra o caminho absoluto do seu PC?
Por motivos de privacidade/segurança, navegadores **não expõem o caminho absoluto** do sistema de arquivos. O PathFlow exibe o caminho **relativo à pasta selecionada**.

Se você realmente precisar de **caminho absoluto**, a abordagem correta é uma versão **desktop** (ex.: Electron/Tauri), onde o app tem permissão explícita do SO.

## Como rodar

### Opção 1 — Abrir direto
1. Baixe o projeto.
2. Abra `index.html` no Edge/Chrome.
3. Clique em **Selecionar pasta** e escolha a pasta.

> Dica: a opção **Selecionar pasta** usa a File System Access API (mais confortável).

### Opção 2 — Servidor local (recomendado)
Alguns navegadores restringem recursos quando aberto como arquivo. Use um servidor simples:

```bash
# Python
python -m http.server 5173
```

Depois acesse:
`http://localhost:5173/PathFlow/`

## Recursos
- Visual de **fluxograma**, com arestas conectando pai → filho.
- **Busca** com destaque de nós e lista de resultados.
- Clique em um nó para ver detalhes (tipo, nome, caminho e tamanho quando disponível).
- Botões: **Ajustar na tela**, **Alternar orientação (vertical/horizontal)** e **Exportar PNG**.

## Estrutura
- `index.html` — layout e UI.
- `styles.css` — tema escuro com roxo/ciano.
- `app.js` — leitura da pasta, montagem do grafo e busca.

## Próximos upgrades (se quiser)
- Filtro por extensão e tamanho.
- “Fixar” caminho como trilha.
- Agrupamento por profundidade e colapsar/expandir pastas.
- Versão Desktop (Electron/Tauri) para caminhos absolutos.

---
Feito para impressionar e ser útil. 🚀
