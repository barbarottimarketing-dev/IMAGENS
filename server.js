require('dotenv').config();
const express = require('express');
const path = require('path');
const { runImageAgent } = require('./agents/imageAgent');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Armazena streams ativos por agentId
const activeStreams = new Map();

// POST /api/run-agents — inicia múltiplos agentes em paralelo
app.post('/api/run-agents', (req, res) => {
  const { tasks } = req.body;
  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return res.status(400).json({ error: 'Envie um array de tasks' });
  }

  const agents = tasks.map((task, i) => ({
    id: `agent-${Date.now()}-${i}`,
    name: task.name || `Agente ${i + 1}`,
    task: task.task,
    imageUrl: task.imageUrl || null,
  }));

  // Inicia cada agente (assíncrono, sem await — roda em paralelo)
  agents.forEach((agent) => {
    activeStreams.set(agent.id, { events: [], listeners: [], done: false });
    runImageAgent(agent, (event) => {
      const stream = activeStreams.get(agent.id);
      if (!stream) return;
      stream.events.push(event);
      stream.listeners.forEach((fn) => fn(event));
    }).then(() => {
      const stream = activeStreams.get(agent.id);
      if (stream) stream.done = true;
    });
  });

  res.json({ agents: agents.map(({ id, name, task }) => ({ id, name, task })) });
});

// GET /api/stream/:agentId — SSE stream de eventos de um agente
app.get('/api/stream/:agentId', (req, res) => {
  const { agentId } = req.params;
  const stream = activeStreams.get(agentId);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (event) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  if (!stream) {
    send({ type: 'error', message: 'Agente não encontrado' });
    return res.end();
  }

  // Envia eventos já acumulados
  stream.events.forEach(send);

  if (stream.done) {
    return res.end();
  }

  // Registra listener para novos eventos
  stream.listeners.push(send);

  req.on('close', () => {
    const s = activeStreams.get(agentId);
    if (s) {
      s.listeners = s.listeners.filter((fn) => fn !== send);
    }
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
