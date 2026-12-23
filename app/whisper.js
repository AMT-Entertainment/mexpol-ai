import { pipeline, env } from './transformers.min.js'
env.allowLocalModels = true
env.allowRemoteModels = false
env.useBrowserCache = false
env.localModelPath = 'mexpol://app/models/'
env.backends.onnx.wasm.wasmPaths = 'mexpol://app/bundle/'
env.backends.onnx.wasm.numThreads = 1
let engine
onmessage = async ({ data: { samples, language, id } }) => {
  try {
    engine ??= await pipeline('automatic-speech-recognition', 'whisper', {
      dtype: 'q8',
      device: 'wasm',
      local_files_only: true,
    })
    const r = await engine(samples, {
      language,
      task: 'transcribe',
      max_new_tokens: 120,
      chunk_length_s: 28,
      stride_length_s: 4,
    })
    postMessage({ id, text: r.text.trim() })
  } catch (e) {
    postMessage({ id, error: true, kind: e.name })
  }
}
