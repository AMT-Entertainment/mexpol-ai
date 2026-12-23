const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads')
if (isMainThread) {
  module.exports = (code) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(__filename, {
        workerData: code,
        resourceLimits: { maxOldGenerationSizeMb: 48 },
      })
      const timer = setTimeout(() => end(), 2000)
      function end(result) {
        clearTimeout(timer)
        worker.terminate()
        if (result) resolve(result)
        else reject(Error('sandbox'))
      }
      worker.once('message', end)
      worker.once('error', () => end())
    })
} else {
  require('quickjs-emscripten')
    .getQuickJS()
    .then((vm) => {
      const rt = vm.newRuntime()
      rt.setMemoryLimit(12 * 1024 ** 2)
      rt.setMaxStackSize(256 * 1024)
      const stop = Date.now() + 1650
      rt.setInterruptHandler(() => Date.now() > stop)
      const ctx = rt.newContext()
      const result = ctx.evalCode('String((()=>{' + workerData + '\n})()).slice(0,2000)')
      if (result.error) result.error.dispose()
      else {
        parentPort.postMessage({ output: ctx.getString(result.value) })
        result.value.dispose()
      }
      ctx.dispose()
      rt.dispose()
    })
}
