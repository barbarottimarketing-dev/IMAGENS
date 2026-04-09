# IMAGENS — Plugin Agents Dashboard

Dashboard visual para acompanhar agentes de IA trabalhando em tempo real em tarefas de imagens e marketing.

## Setup

```bash
cp .env.example .env
# Edite .env e adicione sua ANTHROPIC_API_KEY
npm install
npm start
```

Acesse: http://localhost:3000

## Estrutura

- `server.js` — Backend Express com SSE streaming
- `agents/imageAgent.js` — Lógica dos agentes com tool use
- `public/` — Frontend (dashboard visual)

## Ferramentas disponíveis para os agentes

- `analyze_image` — Analisa elementos visuais
- `generate_description` — Gera descrição de marketing
- `suggest_tags` — Sugere hashtags/SEO
- `create_caption` — Cria legendas para redes sociais
