const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const IMAGE_TOOLS = [
  {
    name: 'analyze_image',
    description: 'Analisa os elementos visuais de uma imagem: cores, composição, objetos, pessoas, texto visível.',
    input_schema: {
      type: 'object',
      properties: {
        imageUrl: { type: 'string', description: 'URL da imagem a analisar' },
        focus: { type: 'string', description: 'Aspecto específico a focar (cores, objetos, texto, etc.)' },
      },
      required: ['imageUrl'],
    },
  },
  {
    name: 'generate_description',
    description: 'Gera uma descrição textual detalhada de uma imagem para uso em marketing.',
    input_schema: {
      type: 'object',
      properties: {
        imageUrl: { type: 'string', description: 'URL da imagem' },
        tone: { type: 'string', enum: ['formal', 'casual', 'empolgante'], description: 'Tom da descrição' },
        maxWords: { type: 'number', description: 'Número máximo de palavras' },
      },
      required: ['imageUrl'],
    },
  },
  {
    name: 'suggest_tags',
    description: 'Sugere hashtags e tags de SEO relevantes para uma imagem de marketing.',
    input_schema: {
      type: 'object',
      properties: {
        imageUrl: { type: 'string', description: 'URL da imagem' },
        platform: { type: 'string', enum: ['instagram', 'linkedin', 'facebook', 'google'], description: 'Plataforma alvo' },
        quantity: { type: 'number', description: 'Quantidade de tags a sugerir' },
      },
      required: ['imageUrl'],
    },
  },
  {
    name: 'create_caption',
    description: 'Cria uma legenda/caption engajante para publicar junto com a imagem nas redes sociais.',
    input_schema: {
      type: 'object',
      properties: {
        imageUrl: { type: 'string', description: 'URL da imagem' },
        brand: { type: 'string', description: 'Nome da marca ou contexto da empresa' },
        callToAction: { type: 'string', description: 'Chamada para ação desejada' },
        platform: { type: 'string', enum: ['instagram', 'linkedin', 'facebook'], description: 'Plataforma alvo' },
      },
      required: ['imageUrl'],
    },
  },
];

// Simula execução de ferramentas (em produção, chamaria APIs reais)
function executeTool(toolName, toolInput) {
  const results = {
    analyze_image: () => ({
      elements: ['produto em destaque', 'fundo neutro', 'iluminação profissional'],
      colors: ['branco', 'dourado', 'preto'],
      composition: 'centralizada com rule of thirds',
      mood: 'elegante e premium',
    }),
    generate_description: () => ({
      description: `Imagem de alta qualidade mostrando produto com estética premium. Iluminação profissional realça os detalhes. ${toolInput.tone === 'empolgante' ? 'Perfeito para capturar a atenção do público!' : 'Apresentação sofisticada e elegante.'}`,
      wordCount: 28,
    }),
    suggest_tags: () => ({
      hashtags: ['#marketing', '#branding', '#design', '#qualidade', '#premium'],
      seoTags: ['imagem produto', 'fotografia profissional', 'marketing visual'],
      platform: toolInput.platform || 'instagram',
    }),
    create_caption: () => ({
      caption: `✨ Qualidade que fala por si mesma. ${toolInput.brand ? `\n\n${toolInput.brand}` : ''} — onde cada detalhe importa.\n\n${toolInput.callToAction || 'Conheça mais no link da bio!'}`,
      estimatedEngagement: 'alto',
    }),
  };

  return results[toolName] ? results[toolName]() : { error: 'Ferramenta desconhecida' };
}

async function runImageAgent(agent, emit) {
  const systemPrompt = `Você é um agente especialista em marketing visual e imagens.
Seu nome é "${agent.name}". Use as ferramentas disponíveis para completar sua tarefa de forma completa e detalhada.
Sempre explique o que está fazendo antes de chamar cada ferramenta.`;

  const userMessage = agent.imageUrl
    ? `Tarefa: ${agent.task}\nImagem para processar: ${agent.imageUrl}`
    : `Tarefa: ${agent.task}`;

  emit({ type: 'start', agentId: agent.id, agentName: agent.name });

  const messages = [{ role: 'user', content: userMessage }];

  // Loop agentico: continua até o modelo parar de usar ferramentas
  while (true) {
    let currentText = '';

    const stream = await client.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      tools: IMAGE_TOOLS,
      messages,
    });

    const toolCalls = [];

    for await (const event of stream) {
      if (event.type === 'content_block_start') {
        if (event.content_block.type === 'text') {
          currentText = '';
        } else if (event.content_block.type === 'tool_use') {
          toolCalls.push({
            id: event.content_block.id,
            name: event.content_block.name,
            input: '',
          });
        }
      } else if (event.type === 'content_block_delta') {
        if (event.delta.type === 'text_delta') {
          currentText += event.delta.text;
          emit({ type: 'thinking', agentId: agent.id, text: event.delta.text });
        } else if (event.delta.type === 'input_json_delta' && toolCalls.length > 0) {
          toolCalls[toolCalls.length - 1].input += event.delta.partial_json;
        }
      }
    }

    const finalMessage = await stream.finalMessage();
    messages.push({ role: 'assistant', content: finalMessage.content });

    // Se parou por end_turn, terminou
    if (finalMessage.stop_reason === 'end_turn') {
      emit({ type: 'done', agentId: agent.id });
      break;
    }

    // Se parou por tool_use, executa ferramentas e continua
    if (finalMessage.stop_reason === 'tool_use') {
      const toolResults = [];

      for (const block of finalMessage.content) {
        if (block.type !== 'tool_use') continue;

        let parsedInput = {};
        try {
          parsedInput = typeof block.input === 'string' ? JSON.parse(block.input) : block.input;
        } catch (_) {}

        emit({
          type: 'tool_use',
          agentId: agent.id,
          toolName: block.name,
          toolInput: parsedInput,
        });

        const result = executeTool(block.name, parsedInput);

        emit({
          type: 'tool_result',
          agentId: agent.id,
          toolName: block.name,
          result,
        });

        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: JSON.stringify(result),
        });
      }

      messages.push({ role: 'user', content: toolResults });
    }
  }
}

module.exports = { runImageAgent };
