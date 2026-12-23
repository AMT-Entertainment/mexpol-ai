const presets = {
  Groq: 'https://api.groq.com/openai/v1',
  'NVIDIA NIM': 'https://integrate.api.nvidia.com/v1',
  OpenRouter: 'https://openrouter.ai/api/v1',
  OpenAI: 'https://api.openai.com/v1',
  Ollama: 'http://localhost:11434/v1',
  'LM Studio': 'http://localhost:1234/v1',
  vLLM: 'http://localhost:8000/v1',
  custom: '',
}
const localPresets = ['Ollama', 'LM Studio', 'vLLM']
const roles = ['agent', 'extractor', 'vision', 'embeddings']
function model(id) {
  const oss = /gpt[-_]oss/i.test(id)
  return {
    id,
    tools: oss || /gpt-4|gpt-5|qwen3/i.test(id),
    effort: oss || /gpt-5/i.test(id),
    vision: /qwen3\.8|scout|maverick|vision|[-_]vl|gpt-4o|gpt-5/i.test(id),
    json: oss || /gpt-|qwen/i.test(id),
  }
}
const list = (p) =>
  (p.providers || [])
    .filter((x) => x.enabled && (!p.local || x.hosting === 'local'))
    .flatMap((x) =>
      x.models.map((m) => ({
        ...m,
        key: x.id + ':' + m.id,
        provider: x.name,
        pid: x.id,
        hosting: x.hosting,
      })),
    )
function recommended(m, role) {
  return role === 'agent'
    ? /gpt[-_]oss/i.test(m.id)
    : role === 'vision'
      ? m.vision
      : role === 'extractor'
        ? /qwen.*27b/i.test(m.id)
        : m.hosting === 'local' && /embed|bge|e5-/i.test(m.id)
}
module.exports = { presets, localPresets, roles, model, list, recommended }
