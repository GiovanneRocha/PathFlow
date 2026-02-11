/* PathFlow
   - Lê estrutura de pastas/arquivos (local) via File System Access API (quando disponível)
   - Fallback via input webkitdirectory (upload de pasta)
   - Renderiza um grafo/fluxograma com Cytoscape
   - Busca destaca nós e mostra caminho completo
*/

const $ = (q) => document.querySelector(q);
const $$ = (q) => Array.from(document.querySelectorAll(q));

const els = {
  cy: $('#cy'),
  hint: $('#hint'),
  dot: $('#dot'),
  statusText: $('#statusText'),
  counts: $('#counts'),
  search: $('#search'),
  clearSearch: $('#clearSearch'),
  pickDir: $('#pickDir'),
  pickDir2: $('#pickDir2'),
  uploadDirBtn: $('#uploadDirBtn'),
  uploadDirBtn2: $('#uploadDirBtn2'),
  uploadDir: $('#uploadDir'),
  fit: $('#fit'),
  toggleOrient: $('#toggleOrient'),
  exportPng: $('#exportPng'),
  results: $('#results'),
  resultsList: $('#resultsList'),
  closeResults: $('#closeResults'),
  resultsTitle: $('#resultsTitle'),
  resultsMeta: $('#resultsMeta'),
  side: $('#side'),
  collapse: $('#collapse'),
  detailsEmpty: $('#detailsEmpty'),
  details: $('#details'),
  dType: $('#dType'),
  dName: $('#dName'),
  dPath: $('#dPath'),
  dSize: $('#dSize'),
  sizeRow: $('#sizeRow'),
  showPath: $('#showPath'),
  copyPath: $('#copyPath'),
};

const state = {
  cy: null,
  orient: 'TB', // TB (top-bottom) or LR (left-right)
  rootName: null,
  nodeSeq: 0,
  nodeIdByPath: new Map(),
  nodeDataById: new Map(),
  lastSelectedId: null,
  scanning: false,
};

function setStatus(kind, text){
  // kind: idle | scan | ok | warn | bad
  const map = {
    idle: 'rgba(255,255,255,.22)',
    scan: 'rgba(251,191,36,.95)',
    ok: 'rgba(52,211,153,.95)',
    warn: 'rgba(251,191,36,.95)',
    bad: 'rgba(251,113,133,.95)',
  };
  els.dot.style.background = map[kind] || map.idle;
  els.statusText.textContent = text;
}

function humanSize(bytes){
  if(bytes == null) return '';
  const thresh = 1024;
  if (Math.abs(bytes) < thresh) return bytes + ' B';
  const units = ['KB','MB','GB','TB'];
  let u = -1;
  do { bytes /= thresh; ++u; } while (Math.abs(bytes) >= thresh && u < units.length-1);
  return bytes.toFixed(bytes < 10 ? 2 : 1) + ' ' + units[u];
}

function resetAll(){
  state.nodeSeq = 0;
  state.nodeIdByPath.clear();
  state.nodeDataById.clear();
  state.lastSelectedId = null;
  els.counts.textContent = '';
  els.search.value = '';
  hideResults();
  clearHighlights();
  showDetails(null);
}

function createRoot(rootName){
  state.rootName = rootName || 'Pasta';
  const id = 'root';
  state.nodeIdByPath.set('', id);
  const data = {
    id,
    label: state.rootName,
    fullPath: state.rootName,
    parent: null,
    type: 'root',
    name: state.rootName,
    size: null,
  };
  state.nodeDataById.set(id, data);
  return data;
}

function ensureNodeForPath(path, type, name, parentPath, size=null){
  if(state.nodeIdByPath.has(path)){
    const id = state.nodeIdByPath.get(path);
    const d = state.nodeDataById.get(id);
    // Se agora souber tamanho, atualiza
    if(size != null && d.size == null) d.size = size;
    return d;
  }
  const id = 'n' + (++state.nodeSeq);
  state.nodeIdByPath.set(path, id);
  const parentId = state.nodeIdByPath.get(parentPath ?? '');
  const fullPath = state.rootName + (path ? '/' + path : '');
  const data = {
    id,
    label: name,
    fullPath,
    parent: parentId,
    type,
    name,
    size,
    relPath: path,
  };
  state.nodeDataById.set(id, data);
  return data;
}

function buildElements(){
  const nodes = [];
  const edges = [];

  // Nodes
  for(const d of state.nodeDataById.values()){
    nodes.push({ data: d });
  }
  // Edges (pai -> filho)
  for(const d of state.nodeDataById.values()){
    if(d.parent){
      edges.push({ data: { id: `e_${d.parent}_${d.id}`, source: d.parent, target: d.id } });
    }
  }

  return { nodes, edges };
}

function initCy(){
  if(state.cy){
    state.cy.destroy();
    state.cy = null;
  }

  state.cy = cytoscape({
    container: els.cy,
    elements: [],
    minZoom: 0.18,
    maxZoom: 2.2,
    wheelSensitivity: 0.15,
    selectionType: 'single',
    style: [
      {
        selector: 'node',
        style: {
          'label': 'data(label)',
          'font-family': 'Inter, system-ui, sans-serif',
          'font-size': 12,
          'text-wrap': 'ellipsis',
          'text-max-width': 160,
          'text-valign': 'center',
          'text-halign': 'center',
          'color': 'rgba(255,255,255,0.92)',
          'background-color': 'rgba(255,255,255,0.08)',
          'border-color': 'rgba(255,255,255,0.16)',
          'border-width': 1,
          'shape': 'round-rectangle',
          'width': 'label',
          'padding': '10px',
          'height': 36,
        }
      },
      {
        selector: 'node[type="root"]',
        style: {
          'background-color': 'rgba(139,92,246,0.28)',
          'border-color': 'rgba(167,139,250,0.75)',
          'border-width': 2,
          'font-weight': 800,
          'height': 42,
        }
      },
      {
        selector: 'node[type="dir"]',
        style: {
          'background-color': 'rgba(139,92,246,0.14)',
          'border-color': 'rgba(139,92,246,0.32)',
          'shape': 'round-rectangle',
        }
      },
      {
        selector: 'node[type="file"]',
        style: {
          'background-color': 'rgba(34,211,238,0.10)',
          'border-color': 'rgba(34,211,238,0.30)',
          'shape': 'ellipse',
          'height': 34,
        }
      },
      {
        selector: 'edge',
        style: {
          'width': 1.25,
          'line-color': 'rgba(255,255,255,0.20)',
          'target-arrow-color': 'rgba(255,255,255,0.22)',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
        }
      },
      {
        selector: '.dim',
        style: {
          'opacity': 0.16,
        }
      },
      {
        selector: 'edge.dim',
        style: {
          'opacity': 0.12,
        }
      },
      {
        selector: '.match',
        style: {
          'border-width': 2,
          'border-color': 'rgba(167,139,250,0.95)',
          'background-color': 'rgba(167,139,250,0.20)',
          'text-outline-width': 0,
        }
      },
      {
        selector: '.path',
        style: {
          'border-width': 2,
          'border-color': 'rgba(34,211,238,0.92)',
          'background-color': 'rgba(34,211,238,0.16)',
        }
      },
      {
        selector: 'edge.path',
        style: {
          'line-color': 'rgba(34,211,238,0.55)',
          'target-arrow-color': 'rgba(34,211,238,0.62)',
          'width': 2,
        }
      },
    ]
  });

  state.cy.on('tap', 'node', (evt) => {
    const n = evt.target;
    state.lastSelectedId = n.id();
    showDetails(n.data());
  });

  state.cy.on('tap', (evt) => {
    if(evt.target === state.cy){
      // clique no fundo: não apaga seleção, mas remove caminho destacado
      removePathHighlight();
    }
  });
}

function runLayout(){
  if(!state.cy) return;
  const isTB = state.orient === 'TB';
  const layout = state.cy.layout({
    name: 'breadthfirst',
    directed: true,
    padding: 50,
    spacingFactor: 1.2,
    roots: '#root',
    animate: true,
    animationDuration: 350,
    circle: false,
    grid: false,
    orientation: isTB ? 'vertical' : 'horizontal',
  });
  layout.run();
}

function render(){
  els.hint.style.display = 'none';
  initCy();
  const {nodes, edges} = buildElements();
  state.cy.add(nodes);
  state.cy.add(edges);
  runLayout();
  setTimeout(() => state.cy.fit(undefined, 60), 380);

  const totalNodes = nodes.length;
  const totalEdges = edges.length;
  const files = nodes.filter(n => n.data.type === 'file').length;
  const dirs = nodes.filter(n => n.data.type === 'dir').length;
  els.counts.textContent = `${dirs} pastas • ${files} arquivos • ${totalNodes} nós`;
}

function showDetails(data){
  if(!data){
    els.details.hidden = true;
    els.detailsEmpty.hidden = false;
    return;
  }
  els.detailsEmpty.hidden = true;
  els.details.hidden = false;
  const typeMap = { root:'Pasta raiz', dir:'Pasta', file:'Arquivo' };
  els.dType.textContent = typeMap[data.type] || data.type;
  els.dName.textContent = data.name || data.label;
  els.dPath.textContent = data.fullPath;

  if(data.type === 'file' && data.size != null){
    els.sizeRow.hidden = false;
    els.dSize.textContent = humanSize(data.size);
  } else {
    els.sizeRow.hidden = true;
    els.dSize.textContent = '';
  }
}

function clearHighlights(){
  if(!state.cy) return;
  state.cy.elements().removeClass('dim match path');
}

function removePathHighlight(){
  if(!state.cy) return;
  state.cy.elements().removeClass('path');
}

function highlightSearch(query){
  if(!state.cy) return;
  const q = (query || '').trim().toLowerCase();
  removePathHighlight();

  if(!q){
    clearHighlights();
    hideResults();
    return;
  }

  const nodes = state.cy.nodes();
  const matches = nodes.filter(n => {
    const p = (n.data('fullPath') || '').toLowerCase();
    const name = (n.data('name') || '').toLowerCase();
    return p.includes(q) || name.includes(q);
  });

  nodes.removeClass('dim match');
  state.cy.edges().removeClass('dim');

  nodes.difference(matches).addClass('dim');
  // Diminui arestas que conectam nós não relevantes
  state.cy.edges().forEach(e => {
    const s = e.source();
    const t = e.target();
    const keep = matches.contains(s) || matches.contains(t);
    if(!keep) e.addClass('dim');
  });

  matches.addClass('match');

  // Resultados
  const list = matches
    .sort((a,b) => (a.data('fullPath') || '').localeCompare(b.data('fullPath') || ''))
    .slice(0, 120);

  showResults(list, q, matches.length);

  if(matches.length === 1){
    focusNode(matches[0]);
    showPath(matches[0]);
  }
}

function showResults(list, q, total){
  els.results.hidden = false;
  els.resultsTitle.textContent = `Resultados para “${q}”`;
  els.resultsMeta.textContent = ` • ${total} encontrado(s)`;
  els.resultsList.innerHTML = '';

  for(const n of list){
    const type = n.data('type');
    const icon = type === 'file' ? '📄' : (type === 'dir' ? '📁' : '🧭');

    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = `
      <div class="ico">${icon}</div>
      <div>
        <div class="itemTitle">${escapeHtml(n.data('name') || n.data('label') || '')}</div>
        <div class="itemPath">${escapeHtml(n.data('fullPath') || '')}</div>
      </div>
    `;

    item.addEventListener('click', () => {
      focusNode(n);
      state.lastSelectedId = n.id();
      showDetails(n.data());
      showPath(n);
    });

    els.resultsList.appendChild(item);
  }
}

function hideResults(){
  els.results.hidden = true;
}

function focusNode(node){
  if(!state.cy || !node) return;
  state.cy.animate({
    fit: { eles: node, padding: 110 },
    duration: 350
  });
}

function showPath(node){
  if(!state.cy || !node) return;

  removePathHighlight();

  const ids = [];
  let cur = node;
  while(cur && cur.id() !== 'root'){
    ids.push(cur.id());
    const parentId = cur.data('parent');
    cur = parentId ? state.cy.getElementById(parentId) : null;
  }
  ids.push('root');

  const pathNodes = state.cy.nodes().filter(n => ids.includes(n.id()));
  pathNodes.addClass('path');

  // arestas no caminho
  state.cy.edges().forEach(e => {
    const s = e.data('source');
    const t = e.data('target');
    if(ids.includes(s) && ids.includes(t)) e.addClass('path');
  });

  state.cy.animate({
    fit: { eles: pathNodes, padding: 90 },
    duration: 360
  });
}

function escapeHtml(s){
  return String(s)
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'",'&#039;');
}

// ------------------------
// Leitura da estrutura (local)
// ------------------------

async function pickDirectory(){
  if(!('showDirectoryPicker' in window)){
    setStatus('warn', 'Seu navegador não suporta seleção direta. Use “Upload de pasta”.');
    els.uploadDir.click();
    return;
  }

  try{
    resetAll();
    setStatus('scan', 'Aguardando permissão para acessar a pasta…');

    const dirHandle = await window.showDirectoryPicker({
      id: 'pathflow',
      mode: 'read',
      startIn: 'documents'
    });

    state.scanning = true;
    setStatus('scan', `Lendo estrutura de “${dirHandle.name}”…`);

    createRoot(dirHandle.name);

    await scanDirHandle(dirHandle, '');

    state.scanning = false;
    setStatus('ok', `Pronto! Estrutura de “${dirHandle.name}” carregada.`);

    render();

  } catch (err){
    state.scanning = false;
    if(err && (err.name === 'AbortError' || String(err).includes('The user aborted'))){
      setStatus('idle', 'Seleção cancelada.');
      return;
    }
    console.error(err);
    setStatus('bad', 'Falha ao ler a pasta. Tente o modo “Upload de pasta”.');
  }
}

async function scanDirHandle(dirHandle, parentRelPath){
  // parentRelPath: caminho relativo (sem incluir root)
  for await (const [name, handle] of dirHandle.entries()){
    // ignora itens comuns de sistema
    if(name === '.DS_Store') continue;

    const relPath = parentRelPath ? `${parentRelPath}/${name}` : name;

    if(handle.kind === 'directory'){
      ensureNodeForPath(relPath, 'dir', name, parentRelPath);
      // Atualiza status ocasionalmente
      if(state.nodeSeq % 40 === 0){
        setStatus('scan', `Lendo… (${state.nodeSeq} nós)`);
        await microYield();
      }
      await scanDirHandle(handle, relPath);

    } else if(handle.kind === 'file'){
      let size = null;
      try{
        const file = await handle.getFile();
        size = file.size;
      }catch{ /* permissões podem limitar metadados */ }
      ensureNodeForPath(relPath, 'file', name, parentRelPath, size);

      if(state.nodeSeq % 80 === 0){
        setStatus('scan', `Lendo… (${state.nodeSeq} nós)`);
        await microYield();
      }
    }
  }
}

function microYield(){
  // dá chance para o UI respirar em pastas grandes
  return new Promise(r => setTimeout(r, 0));
}

function handleUploadDirectory(files){
  resetAll();
  if(!files || !files.length){
    setStatus('idle', 'Nenhum arquivo selecionado.');
    return;
  }
  // Root fictício (browser não revela caminho absoluto)
  const first = files[0];
  const rootName = (first.webkitRelativePath || first.name).split('/')[0] || 'Pasta';
  createRoot(rootName);

  setStatus('scan', `Montando fluxograma de “${rootName}”…`);

  // Monta nós a partir dos webkitRelativePath
  for(const f of files){
    const rel = f.webkitRelativePath || f.name;
    const parts = rel.split('/');
    // remove root
    parts.shift();
    let parent = '';

    // cria diretórios
    for(let i=0;i<parts.length;i++){
      const name = parts[i];
      const isLast = i === parts.length - 1;
      const curPath = parent ? `${parent}/${name}` : name;

      if(isLast){
        ensureNodeForPath(curPath, 'file', name, parent, f.size);
      }else{
        ensureNodeForPath(curPath, 'dir', name, parent);
      }
      parent = curPath;
    }
  }

  setStatus('ok', `Pronto! Estrutura de “${rootName}” carregada (modo upload).`);
  render();
}

// ------------------------
// UI Events
// ------------------------

function setupEvents(){
  els.pickDir.addEventListener('click', pickDirectory);
  els.pickDir2.addEventListener('click', pickDirectory);

  els.uploadDirBtn.addEventListener('click', () => els.uploadDir.click());
  els.uploadDirBtn2.addEventListener('click', () => els.uploadDir.click());
  els.uploadDir.addEventListener('change', (e) => handleUploadDirectory(e.target.files));

  els.fit.addEventListener('click', () => state.cy && state.cy.fit(undefined, 70));

  els.toggleOrient.addEventListener('click', () => {
    state.orient = (state.orient === 'TB') ? 'LR' : 'TB';
    runLayout();
  });

  els.exportPng.addEventListener('click', () => {
    if(!state.cy){
      setStatus('warn', 'Carregue uma pasta antes de exportar.');
      return;
    }
    const png64 = state.cy.png({
      output: 'base64uri',
      bg: '#070812',
      scale: 2,
      full: true,
    });
    const a = document.createElement('a');
    a.href = png64;
    a.download = `pathflow_${(state.rootName||'pasta').replace(/\s+/g,'_')}.png`;
    a.click();
  });

  // busca
  const debounced = debounce((v) => highlightSearch(v), 120);
  els.search.addEventListener('input', (e) => debounced(e.target.value));
  els.clearSearch.addEventListener('click', () => {
    els.search.value = '';
    highlightSearch('');
    els.search.focus();
  });

  els.closeResults.addEventListener('click', hideResults);

  // detalhes
  els.showPath.addEventListener('click', () => {
    if(!state.cy || !state.lastSelectedId) return;
    const n = state.cy.getElementById(state.lastSelectedId);
    showPath(n);
  });

  els.copyPath.addEventListener('click', async () => {
    if(!state.lastSelectedId) return;
    const d = state.nodeDataById.get(state.lastSelectedId);
    if(!d) return;
    try{
      await navigator.clipboard.writeText(d.fullPath);
      setStatus('ok', 'Caminho copiado!');
      setTimeout(() => setStatus('ok', `Pronto! Estrutura de “${state.rootName}” carregada.`), 900);
    }catch{
      setStatus('warn', 'Não foi possível copiar automaticamente. Selecione e copie manualmente.');
    }
  });

  // atalhos
  window.addEventListener('keydown', (e) => {
    if(e.key === 'Escape'){
      els.search.value = '';
      highlightSearch('');
      hideResults();
    }
    if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'){
      e.preventDefault();
      els.search.focus();
    }
  });

  // recolher sidebar (em telas grandes)
  els.collapse.addEventListener('click', () => {
    if(window.matchMedia('(max-width: 980px)').matches) return;
    const isHidden = els.side.style.display === 'none';
    els.side.style.display = isHidden ? 'flex' : 'none';
  });
}

function debounce(fn, ms){
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

// Init
setStatus('idle', 'Aguardando seleção de pasta…');
setupEvents();

