// Estado global dos agentes
const agentStates = {};

document.addEventListener('DOMContentLoaded', () => Anim.panelIntro());

function addTask() {
  const row = document.createElement('div');
  row.className = 'task-row';
  row.innerHTML = `
    <input type="text" class="task-name" placeholder="Nome do agente" />
    <input type="text" class="task-desc" placeholder="Tarefa para o agente" />
    <input type="text" class="task-image" placeholder="URL da imagem (opcional)" />
    <button class="btn-remove" onclick="removeTask(this)" title="Remover">✕</button>
  `;
  document.getElementById('tasksInput').appendChild(row);
}

function removeTask(btn) {
  const rows = document.querySelectorAll('.task-row');
  if (rows.length > 1) btn.closest('.task-row').remove();
}

async function startAgents() {
  const rows = document.querySelectorAll('.task-row');
  const tasks = [];

  rows.forEach((row) => {
    const name = row.querySelector('.task-name').value.trim();
    const task = row.querySelector('.task-desc').value.trim();
    const imageUrl = row.querySelector('.task-image').value.trim();
    if (task) tasks.push({ name: name || 'Agente', task, imageUrl: imageUrl || null });
  });

  if (tasks.length === 0) return alert('Adicione pelo menos uma tarefa.');

  // Limpa grid e desabilita botão
  const btn = document.getElementById('btnStart');
  Anim.buttonPress(btn);
  btn.disabled = true;
  btn.textContent = '⏳ Iniciando...';

  document.getElementById('emptyState')?.remove();
  const grid = document.getElementById('agentsGrid');
  grid.innerHTML = '';

  try {
    const res = await fetch('/api/run-agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tasks }),
    });

    if (!res.ok) throw new Error(await res.text());
    const { agents } = await res.json();

    // Atualiza contador
    Anim.countTo(document.getElementById('agentCount'), agents.length);

    // Cria card e conecta SSE para cada agente, com entrada em stagger
    agents.forEach(({ id, name, task }, i) => {
      createAgentCard(grid, id, name, task);
      connectAgentStream(id);
      setTimeout(() => Anim.cardEnter(document.getElementById(`card-${id}`)), i * 80);
    });

    btn.textContent = '▶ Iniciar Agentes';
    btn.disabled = false;
  } catch (err) {
    btn.textContent = '▶ Iniciar Agentes';
    btn.disabled = false;
    alert('Erro ao iniciar agentes: ' + err.message);
  }
}

function createAgentCard(grid, agentId, name, task) {
  agentStates[agentId] = { status: 'idle', streamText: '' };

  const card = document.createElement('div');
  card.className = 'agent-card status-idle';
  card.id = `card-${agentId}`;
  card.innerHTML = `
    <div class="card-header">
      <div class="status-dot"></div>
      <span class="agent-name">${escapeHtml(name)}</span>
      <span class="status-label">Aguardando</span>
    </div>
    <div class="card-body" id="body-${agentId}">
      <div class="event-thinking" style="color: var(--text-muted); font-size: 0.82rem;">
        ${escapeHtml(task)}
      </div>
    </div>
  `;
  grid.appendChild(card);
}

function connectAgentStream(agentId) {
  const es = new EventSource(`/api/stream/${agentId}`);

  es.onmessage = (e) => {
    const event = JSON.parse(e.data);
    handleAgentEvent(agentId, event, es);
  };

  es.onerror = () => {
    es.close();
    setCardStatus(agentId, 'error');
    appendEvent(agentId, 'error', { message: 'Conexão perdida com o agente.' });
  };
}

function handleAgentEvent(agentId, event, es) {
  const state = agentStates[agentId];
  if (!state) return;

  switch (event.type) {
    case 'start':
      setCardStatus(agentId, 'thinking');
      state.streamText = '';
      state.streamEl = null;
      break;

    case 'thinking': {
      setCardStatus(agentId, 'thinking');
      // Acumula texto em streaming no mesmo elemento
      if (!state.streamEl) {
        state.streamEl = document.createElement('div');
        state.streamEl.className = 'event-thinking-stream';
        getBody(agentId).appendChild(state.streamEl);
      }
      state.streamText += event.text;
      state.streamEl.textContent = state.streamText;
      scrollBody(agentId);
      break;
    }

    case 'tool_use': {
      // Finaliza o bloco de stream anterior
      if (state.streamEl) {
        state.streamEl.className = 'event-thinking';
        state.streamEl = null;
        state.streamText = '';
      }
      setCardStatus(agentId, 'tool');
      appendEvent(agentId, 'tool_use', event);
      break;
    }

    case 'tool_result': {
      appendEvent(agentId, 'tool_result', event);
      setCardStatus(agentId, 'thinking');
      state.streamEl = null;
      state.streamText = '';
      break;
    }

    case 'done': {
      if (state.streamEl) {
        state.streamEl.className = 'event-thinking';
        state.streamEl = null;
      }
      setCardStatus(agentId, 'done');
      appendEvent(agentId, 'done', {});
      Anim.doneCelebrate(document.getElementById(`card-${agentId}`));
      es.close();
      break;
    }

    case 'error': {
      setCardStatus(agentId, 'error');
      appendEvent(agentId, 'error', event);
      es.close();
      break;
    }
  }
}

function setCardStatus(agentId, status) {
  const card = document.getElementById(`card-${agentId}`);
  if (!card) return;

  const changed = !card.classList.contains(`status-${status}`);
  card.className = `agent-card status-${status}`;
  if (changed) Anim.statusPulse(card, status);

  const labels = {
    idle: 'Aguardando',
    thinking: 'Pensando...',
    tool: 'Usando ferramenta',
    done: 'Concluído',
    error: 'Erro',
  };
  card.querySelector('.status-label').textContent = labels[status] || status;
}

function appendEvent(agentId, type, event) {
  const body = getBody(agentId);
  if (!body) return;

  let el;

  if (type === 'tool_use') {
    el = document.createElement('div');
    el.className = 'event-tool-use';
    const inputStr = JSON.stringify(event.toolInput || {}, null, 2);
    el.innerHTML = `
      <div class="tool-name">⚙ ${escapeHtml(event.toolName)}</div>
      <div class="tool-input">${escapeHtml(inputStr)}</div>
    `;
  } else if (type === 'tool_result') {
    el = document.createElement('div');
    el.className = 'event-tool-result';
    const resultStr = JSON.stringify(event.result || {}, null, 2);
    el.innerHTML = `
      <div class="result-label">✓ Resultado: ${escapeHtml(event.toolName)}</div>
      <div class="result-content">${escapeHtml(resultStr)}</div>
    `;
  } else if (type === 'done') {
    el = document.createElement('div');
    el.className = 'event-done';
    el.innerHTML = '✅ Agente concluiu a tarefa!';
  } else if (type === 'error') {
    el = document.createElement('div');
    el.className = 'event-error';
    el.textContent = '❌ ' + (event.message || 'Erro desconhecido');
  }

  if (el) {
    body.appendChild(el);
    Anim.eventEnter(el);
    scrollBody(agentId);
  }
}

function getBody(agentId) {
  return document.getElementById(`body-${agentId}`);
}

function scrollBody(agentId) {
  const body = getBody(agentId);
  if (body) body.scrollTop = body.scrollHeight;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
