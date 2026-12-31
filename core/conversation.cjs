const web = require('./web.cjs')
const { check } = require('./store.cjs')
const { llm, parse, prompt } = require('./llm.cjs')
const { norm } = require('./search.cjs')
const { understand } = require('./normalize.cjs')
const { list } = require('./models.cjs')
const { formulas } = require('./formulas.cjs')
const drawings = require('./drawings.cjs')

function social(n) {
  if (
    /^(who are you|what s your name|what is your name|who made you|what is mexpol ai|what software are you running in|introduce yourself|wer bist du|wie heisst du|wer hat dich entwickelt|was ist mexpol ai|stell dich vor|kim jestes|jak sie nazywasz|kto cie stworzyl|czym jest mexpol ai|przedstaw sie)$/.test(
      n,
    )
  )
    return 'identityReply'
  if (
    /^(?:(?:hi|hello|hallo|hey|ok|okay|ein|einmal|just|nur|a|das ist ein|this is a|to jest|mikrofon|mic|microphone|voice|audio|sound|kurzer) )*(?:test(?:ing|en|owy|uje)?|probe|check|can you hear me|horst du mich|kannst du mich horen|slyszysz mnie|czy mnie slyszysz)(?: (?:\d+|one|two|three|eins|zwei|drei|raz|dwa|trzy|test|ok|mikrofon))*$/.test(
      n,
    )
  )
    return 'testReply'
  if (
    /^(hi|hello|hey|hi there|hallo|moin|servus|guten (morgen|abend|tag)|greetings|hi there|good (morning|evening)|czesc|hej|witam|dzien dobry|siema)( mexpol( ai)?)?$/.test(
      n,
    )
  )
    return 'greeting'
  if (/^(thanks|thank you|danke|vielen dank|dzieki|dziekuje)( very much| sehr| schon| bardzo)?$/.test(n))
    return 'thankReply'
  if (/^(help|hilfe|pomoc|what can you do|was kannst du|co potrafisz)$/.test(n)) return 'helpReply'
}
const hasDrawing = (n) =>
  /\b(drawings?|blueprints?|schematics?|zeichnung\w*|schaltplan\w*|bauplan\w*|rysun(?:ek|k\w*)|schemat\w*)\b/.test(
    n,
  )
const technical = (n) =>
  /\b(rpm|speed|machine\w*|maschin\w*|maszyn\w*|werkzeug\w*|manuals?|handbuch\w*|anleitung\w*|pdf|dokument\w*|instrukcj\w*|drehzahl\w*|spind\w*|obrot\w*|bohr\w*|wier\w*|pressure|druck|bar|temperatur\w*|mm|specifications?|assembly|procedure|tool\w*|wartung|maintenance|konserwacja|lubric\w*|filter\w*|coolant|coating|lackier\w*|kuhl\w*|powlo\w*|paint|safety|sicher\w*|feed|motor\w*)\b/.test(
    n,
  )
function inlineFormula(q) {
  const n = norm(q)
  if (!/\b(formula\w*|formel\w*|wzor\w*)\b/.test(n)) return
  const id = /tooth|zahn|zab/.test(n)
    ? 'toothFormula'
    : /zeit|time|czas/.test(n)
      ? 'timeFormula'
      : /durchmesser|diameter|srednic/.test(n)
        ? 'diameterFormula'
        : /feed|vorschub|posuw/.test(n)
          ? 'feedFormula'
          : /schnittgeschwindigkeit|cutting speed|skrawania/.test(n)
            ? 'speedFormula'
            : 'rpmFormula'
  return { id }
}
function explicitInputs(q) {
  if (/\d\s*[/–-]\s*\d|\d+[.,]\d+[.,]\d+/.test(q)) return
  const values = {}
  for (const m of q.matchAll(
    /(-?\d+(?:[.,]\d+)?)\s*(mm\s*\/\s*(?:min|rev|u|obr|tooth|zahn|zab)|m\s*\/\s*min|rpm|mm|teeth|zähne|zeby)\b/gi,
  )) {
    const u = norm(m[2]),
      k =
        u === 'mm min'
          ? 'vf'
          : u === 'm min'
            ? 'vc'
            : u === 'mm'
              ? 'd'
              : u === 'rpm'
                ? 'n'
                : /mm (tooth|zahn|zab)/.test(u)
                  ? 'fz'
                  : u.startsWith('mm ')
                    ? 'f'
                    : 'z'
    if (k in values) return
    values[k] = Number(m[1].replace(',', '.'))
  }
  const keys = Object.keys(values).sort().join()
  const id = {
    'd,vc': 'rpmFormula',
    'd,n': 'speedFormula',
    'n,vc': 'diameterFormula',
    'f,n': 'feedFormula',
    'fz,n,z': 'millFormula',
    'd,vf': 'timeFormula',
    'n,vf': 'revFormula',
    'n,vf,z': 'toothFormula',
  }[keys]
  if (!id) return
  if (id === 'timeFormula') {
    values.L = values.d
    delete values.d
  }
  return { id, values }
}
const { normalize } = require('./normalize.cjs')
const { execute } = require('./tools.cjs')
const { violations } = require('./agent.cjs')
function arithmetic(q) {
  const text = q
    .trim()
    .replace(/^(?:und|and|a)\s+(?=[\d(+])/i, '')
    .replace(
      /^(?:(?:what(?:'s| is)|wie viel ist|wieviel ist|was ist|ile (?:to|wynosi)|calculate|compute|rechne|berechne|oblicz|convert|przelicz)\s+)/i,
      '',
    )
    .replace(/[?=]+$/, '')
    .trim()
  if (
    /^[\d\s+*/^().,π×÷-]+$/.test(text.replace(/sqrt|pi/g, 'π')) &&
    /[\dπ]/.test(text) &&
    /[+*/^π×÷-]|sqrt|pi/.test(text)
  )
    return text
  if (/^-?\d+([.,]\d+)?\s*[a-z]+(\/min)?\s*(in|to|auf|na|→|=)\s*[a-z]+(\/min)?$/i.test(text)) return text
}
const taskWords =
  /\b(translate|translation|rephrase|rewrite|write|summarize|draft|story|joke|poem|email|ubersetz\w*|schreib\w*|formulier\w*|gedicht|erzahl\w*|przetlumacz|napisz|wiersz|zart)\b/
const factual =
  /\b(rpm|drehzahl\w*|obrot\w*|travel|verfahrweg|werkzeugdurchmesser|kuhlmitteldruck|motorleistung|feed rate|cutting speed|schnittgeschwindigkeit|powinienem)\b/
function limitFeed(text) {
  if (
    !/\b(?:max(?:imum|imal\w*)?|min(?:imum|imal\w*)?|maksymal\w*|hochst\w*|lowest|highest)\b/i.test(
      norm(text),
    ) ||
    !/\b(?:rpm|speed|drehzahl\w*|obrot\w*)\b/i.test(norm(text))
  )
    return
  if (/\d\s*(?:[-–—/]|to|bis|do)\s*\d|\d+[.,]\d+[.,]\d+|\d\s*rpm\b/i.test(text)) return
  const values = [...text.matchAll(/(-?\d+(?:[.,]\d+)?)\s*mm\s*\/\s*(?:rev|u|obr)\b/gi)]
  if (values.length === 1) {
    const f = Number(values[0][1].replace(',', '.'))
    if (f > 0) return f
  }
}
function localIntent(n, q, hasContext) {
  if (taskWords.test(n)) return 'chat'
  if (hasDrawing(n)) return 'drawing'
  if (inlineFormula(q) || (explicitInputs(q) && !/\b(max|min|limit\w*|bei|on the machine)\b/.test(n)))
    return 'formula'
  if (
    technical(n) ||
    factual.test(n) ||
    /^javascript\s*:/i.test(q) ||
    /\b(fixture|station code|stationscode|checklist|vorrichtung|lubrication|service|schmierung|lubricant|coolbox|workshop|warehouse|lubricate|tooling|wklad|manual|database|datenbank)\b/.test(
      n,
    )
  )
    return 'machine'
  if (hasContext && /^(and |und |what about |a dla |bei |for )?\d+([.,]\d+)? *(mm|cm|in)$/.test(n))
    return 'machine'
  return 'chat'
}
async function classify(s, key, q, history, normalized, photo) {
  const r = await llm(
    s,
    'agent',
    [
      {
        role: 'system',
        content:
          prompt('intent') +
          (photo
            ? '\nAn image is active. Use additional intent "photo" for any question about its contents, including implicit references to depicted objects. Do not answer visual questions yourself.'
            : ''),
      },
      { role: 'user', content: JSON.stringify({ language: s.p.lang, history, question: q }) },
    ],
    { key, max: 2400, routing: true, stream: false },
  )
  const route = parse(r.message.content)
  if (['browser_search', 'web_search', 'search_web'].includes(route?.intent)) route.intent = 'web'
  if (route?.intent === 'run_code') route.intent = 'code'
  check(
    [
      ...(photo ? ['photo'] : []),
      'chat',
      'machine',
      'drawing',
      'math',
      'formula',
      'web',
      'code',
      'chain',
    ].includes(route?.intent),
    'unsupported',
  )
  const n = norm(q)
  if (route.intent === 'chat') {
    check(
      typeof route.reply === 'string' && route.reply.trim() && !/<\||<think>/i.test(route.reply),
      'unsupported',
    )
    if (
      !taskWords.test(n) &&
      ((factual.test(n) &&
        /\b(max|min|limit|maximum|minimum|settings?|maximal\w*|hochste\w*|zulassig\w*)\b/.test(n)) ||
        /\d\s*(?:rpm|mm|bar|kw|u\/min|m\/min|obr\/min)\b/i.test(route.reply))
    )
      route.intent = 'machine'
  }
  if (route.intent === 'math') {
    check(
      typeof route.expression === 'string' &&
        arithmetic(route.expression) === route.expression &&
        !violations(route.expression, normalized).length,
      'mathError',
    )
  }
  return { ...route, metrics: [r.metrics] }
}
async function converse(s, d) {
  const t = require('../locales/' + s.p.lang + '.json'),
    q = d.question
  check(typeof q === 'string' && q.trim() && q.length <= 3000)
  const base = {
    language: s.p.lang,
    headline: '',
    answer_short: '',
    basis: 'chat',
    trace: [],
    details: [],
    sources: [],
    confidence: 'high',
    warnings: [],
    metrics: [],
    machine: d.machine || '',
  }
  function reply(text, extras = {}) {
    return { ...base, headline: text, speak: text, ...extras }
  }
  const n = norm(q),
    normalized = normalize(q)
  s.emit({ type: 'phase', name: 'understand' })
  const greeting = social(n)
  if (greeting) return reply(t[greeting])
  const key = s.p.restricted ? s.p.roles.agent : d.model || s.p.roles.agent
  const selected = list(s.p).some((x) => x.key === key)
  const turns =
    (d.chat && s.p.history ? s.db.chats.find((x) => x.id === d.chat)?.turns : null) ||
    (d.parent && s.last?.id === d.parent ? [s.last] : [])
  const prev = turns.at(-1),
    expression = arithmetic(normalized)
  const demo = d.machine?.startsWith('demo:')
    ? require('./catalog.cjs')
        .demos(s.p.lang)
        .find((x) => x.id === d.machine)
    : null
  const scoped = demo && !/\b(?:tus|tub|cu) *\d/.test(n) ? demo.name + ' ' + q : q
  if (
    !d.formula && !d.photo && !hasDrawing(n) && !web.explicit(n) &&
    !taskWords.test(n.replace(/wiersz [a-z] kolumn|wiersz i kolumn/g, '')) &&
    !/^(?:javascript|python)\s*:/i.test(q)
  ) {
    if (selected && /instrukcj|dokumentac|karty technicz|specyfikac|handbuch|datenblatt|manual|document|datasheet/i.test(q)) {
      const reading = await require('./reader.cjs').run(s, d, key, base, demo)
      if (reading) return reading
    }
    const manual = require('./manualFacts.cjs').run(s, d, base, demo, prev)
    if (manual) return manual
    const expert = require('./expert.cjs').run(s, d, base, prev, demo)
    if (expert) return selected ? require('./checkTurn.cjs')(s, key, q, expert) : expert
  }
  const chain = require('./chain.cjs')
  if (selected && !d.formula && !d.photo && !taskWords.test(n) && !hasDrawing(n) && chain.requested(n))
    return chain.run(s, demo ? { ...d, question: scoped, machine: '' } : d, key, t, base)
  const browse = web.explicit(n)
  const script = /^javascript\s*:/i.test(q)
  if (!browse && !script && !d.formula && !hasDrawing(n) && !taskWords.test(n)) {
    const spec = require('./catalog.cjs').lookup(
      q,
      s.p.lang,
      demo ? { model: demo.name } : d.machine ? undefined : prev?.answer.catalog,
      (model) => {
        if (demo) return false
        s.emit({ type: 'plan', key: 'planLookup' })
        const compact = (x) => norm(x).replaceAll(' ', '')
        return s.db.machines.some(
          (m) => !m.sample && [m.name, ...(m.aliases || [])].some((a) => compact(a) === compact(model)),
        )
      },
    )
    if (
      demo &&
      !spec &&
      /\b(specs|specifications|overview|which machine|dane|daten|tell me about it)\b/.test(n)
    ) {
      const text = [
        demo.name,
        demo.family,
        ...demo.specs.slice(0, 5).map((f) => f.label + ' ' + f.value + ' ' + f.unit),
      ].join(' · ')
      return reply(text, {
        basis: 'knowledge_file',
        answer_short: t.catalogNote,
        sources: [{ file: demo.name, url: demo.url }],
      })
    }
    if (spec) {
      if (spec.missing) return reply(t.catalogMissing, { basis: 'none', plan: 'planLookup' })
      const text = [spec.model + ' · ' + spec.label, spec.display + ' ' + spec.unit].join(' · ').trim()
      return reply(text, {
        basis: 'knowledge_file',
        catalog: spec,
        plan: 'planLookup',
        answer_short: t.catalogNote,
        speak: text + '. ' + t.catalogNote,
        sources: [{ file: 'Mexpol · ' + spec.model }],
        details: [{ text: spec.url }],
        trace: [{ name: 'catalog_lookup', args: { model: spec.model }, result: spec }],
      })
    }
  }
  const previousTechnical = turns.findLast(
    (x) =>
      x.answer.machine &&
      x.answer.plan !== 'planFormula' &&
      !['chat', 'formulas', 'drawings', 'web'].includes(x.answer.basis),
  )
  const relative =
    previousTechnical &&
    /^(?:and |und |a |what about |wie war[es]? mit |a dla )?(?:(?:the|das|der|die|dem) )?(?:min(?:imum)?|max(?:imum)?|maximale|minimale|najnizsze|najwyzsze)$/.test(
      n,
    )
  const fallback = relative ? 'machine' : localIntent(n, normalized, !!previousTechnical)
  let route
  if (d.formula) route = { intent: 'formula' }
  else if (script) route = { intent: 'code', code: q.slice(q.indexOf(':') + 1) }
  else if (browse) route = { intent: 'web' }
  else if (hasDrawing(n)) route = { intent: 'drawing' }
  else if (expression) route = { intent: 'math', expression }
  else if (Object.keys(d.resolved || {}).length) route = { intent: 'machine' }
  else if (
    d.photo &&
    /\b(colou?r\w*|farbe\w*|farbig\w*|kolor\w*|bild|photo|picture|image|foto|zdjec\w*|foreground|background|hintergrund|vordergrund)\b/.test(
      n,
    ) &&
    !taskWords.test(n)
  )
    route = { intent: 'photo' }
  else if (relative) route = { intent: 'machine' }
  else if (
    previousTechnical &&
    /^(?:and |und |a |what about |dla |mit |for |bei |a dla |z )?[ø ]*\d+(?:[,.]\d+)?\s*(mm|cm|inch|in)\s*\??$/i.test(
      normalized,
    )
  )
    route = { intent: 'machine' }
  else if (selected) {
    const history = turns.slice(-3).map((x) => ({
      question: x.question.slice(0, 240),
      kind: x.answer.basis,
      ...(x.answer.basis === 'chat' ? { reply: x.answer.headline.slice(0, 350) } : {}),
    }))
    try {
      route = await classify(s, key, q, history, normalized, !!d.photo)
    } catch (e) {
      if (s.controller?.signal.aborted) throw e
      if (
        fallback === 'chat' &&
        !d.photo &&
        !taskWords.test(n) &&
        /\b(latest|current|today|aktuell\w*|najnowsz\w*)\b/.test(n) &&
        /\b(news|blog|headlines|weather|article|announcements|nachrichten|wetter|wiadomosci|pogoda)\b/.test(n)
      )
        route = { intent: 'web' }
      else if (fallback === 'chat')
        return reply(t.unavailableChat, { warnings: [t[e.message] ? e.message : 'offline'] })
    }
  }
  route ??= { intent: fallback, reply: t.helpReply }
  if (route.intent === 'photo' && d.photo)
    return require('./vision.cjs').inspect(s, { ...d.photo, question: q }, true)
  base.metrics = route.metrics || []
  if (route.intent === 'chat') return reply(route.reply.trim().slice(0, 2000))
  function announce(key) {
    s.emit({ type: 'plan', key })
    base.plan = key
  }
  const fmt = (v) => v.toLocaleString(s.p.lang, { maximumFractionDigits: 8, useGrouping: false })
  if (route.intent === 'chain')
    return chain.run(s, demo ? { ...d, question: scoped, machine: '' } : d, key, t, base)
  if (route.intent === 'web') {
    const query = q.trim()
    if (
      s.p.local ||
      s.p.webSearch === false ||
      /\b(without (the )?(?:web|internet|search)|do not search|don t search|ohne internet|bez internetu)\b/.test(
        n,
      )
    )
      return reply(t.webDisabled)
    announce('planWeb')
    s.emit({ type: 'tool_start', name: 'web_search', args: { query } })
    try {
      const result = await web.searchWeb(s, key, query)
      return reply(result.text, {
        basis: 'web',
        answer_short: t.webNote,
        sources: result.links,
        metrics: [...base.metrics, result.metrics],
        trace: [{ name: 'web_search', args: { query }, result: result.links }],
      })
    } catch (e) {
      if (s.controller?.signal.aborted || e.message === 'cancelled') throw e
      return reply(t[e.message] || t.webEmpty, {
        basis: 'none',
        trace: [{ name: 'web_search', args: {}, result: { error: e.message } }],
      })
    } finally {
      s.emit({ type: 'tool_end', name: 'web_search', result: { complete: true } })
    }
  }
  if (route.intent === 'code') {
    announce('planCode')
    const trace = []
    for (let attempt = 0; attempt < (script ? 1 : 2); attempt++) {
      try {
        const args = { language: 'javascript', code: route.code }
        check(typeof args.code === 'string' && args.code.length <= 3000, 'sandbox')
        // Accept an anonymous function as well as a function body from the router.
        if (!script && /^(?:function\s*\(\s*\)|\(\s*\)\s*=>)\s*\{[\s\S]*\};?$/.test(args.code.trim())) {
          args.code = 'return (' + args.code.trim().replace(/;$/, '') + ')()'
        }
        const result = await execute({}, 'run_code', args)
        check(result.output && !['undefined', 'NaN', '[object Object]'].includes(result.output), 'sandbox')
        trace.push({ name: 'run_code', args, result })
        return reply(result.output, { basis: 'tool_result', trace })
      } catch (e) {
        if (s.controller?.signal.aborted) throw e
        trace.push({ name: 'run_code', args: { language: 'javascript' }, result: { error: 'sandbox' } })
        if (script || attempt) break
        const fixed = await llm(
          s,
          'agent',
          [
            {
              role: 'system',
              content:
                'Return JSON {"code":"..."} with a standalone QuickJS function body solving this computation. Use JavaScript loops and a final return statement. No imports, tools, network, console or Markdown.',
            },
            { role: 'user', content: q },
          ],
          { key, routing: true, stream: false, max: 2400 },
        )
        base.metrics.push(fixed.metrics)
        route.code = parse(fixed.message.content)?.code
      }
    }
    return reply(t.sandbox, { basis: 'none', trace })
  }
  if (route.intent === 'math') {
    announce('planFormula')
    const args = { expression: route.expression }
    const r = await execute({}, 'calculate', args)
    check(!r.error, r.error)
    return reply((fmt(r.value) + ' ' + r.unit).trim(), {
      basis: 'tool_result',
      details: [r],
      value: r.value,
      unit: r.unit,
      trace: [{ name: 'calculate', args, result: r }],
    })
  }
  const feed = !d.formula && limitFeed(normalized)
  if (route.intent === 'formula' && !feed) {
    const form = d.formula ||
      explicitInputs(normalized) ||
      (Object.hasOwn(formulas, route.formulaId) ? { id: route.formulaId } : inlineFormula(q)) || {
        id: 'rpmFormula',
      }
    const { id, values } = form
    check(Object.hasOwn(formulas, id), 'mathError')
    const spec = formulas[id]
    if (!values)
      return reply(t[id] + ' · ' + spec.symbol + ' = ' + spec.expression, {
        basis: 'formulas',
        formulaId: id,
        details: [{ formula: spec.expression, variables: spec.inputs }],
        answer_short: t.formulaHelp,
      })
    announce('planFormula')
    const r = await execute({}, 'calculate_formula', { id, values })
    const text =
      r.value.toLocaleString(s.p.lang, { maximumSignificantDigits: 6, useGrouping: false }) + ' ' + r.unit
    return reply(text, {
      basis: 'formulas',
      formulaId: id,
      details: [r],
      answer_short: t.formulaResult,
      value: r.value,
      unit: r.unit,
      trace: [{ name: 'calculate_formula', args: form, result: r }],
      speak: text + '. ' + t.formulaResult,
    })
  }
  if (route.intent === 'drawing') {
    announce('planDrawing')
    const ctx = understand(s.db, q, d.machine)
    const id = ctx.machines.length === 1 ? ctx.machines[0] : ''
    const a = await drawings.present(s, scoped, id, t, selected ? key : null)
    return { ...base, ...a, machine: demo?.id || a.machine, metrics: [...base.metrics, ...a.metrics] }
  }
  if (demo) return reply(demo.name + ' · ' + t.catalogMissing, { basis: 'none' })
  const plan = feed
    ? 'feedPlan'
    : /\b(rpm|drehzahl\w*|obrot\w*|bohr\w*|drill\w*|wier\w*)\b/.test(n) &&
        /\d\s*(mm|inch|cm|in\b)/i.test(normalized)
      ? 'planRPM'
      : /\b(handbuch|pdf|manual|instrukcja)\b/.test(n)
        ? 'planFiles'
        : 'planLookup'
  announce(plan)
  if (selected && !relative && !d.formula && !d.photo && !taskWords.test(n)) {
    const reading = await require('./reader.cjs').run(s, d, key, base, demo)
    if (reading) return reading
  }
  const ctx = understand(s.db, q, d.machine)
  let query = q
  if (previousTechnical && !d.resolved?.machine) {
    const prior = previousTechnical.answer.trace?.find((x) => x.name === 'compute_rpm')?.args
    const field = previousTechnical.answer.trace?.find((x) => x.name === 'get_machine_field')?.args.field
    const subject = s.db.machines.find((m) => m.id === ctx.machines[0])
    if (relative && (prior || field?.startsWith('spindle_rpm'))) {
      query = (/min|najniz/.test(n) ? 'min' : 'max') + ' rpm'
      d = { ...d, machine: d.machine || previousTechnical.answer.machine }
    } else if (
      subject &&
      [subject.name, ...subject.aliases]
        .map(norm)
        .includes(n.replace(/^(and |und |a |what about |dla |mit |for |bei |a dla )+/, '')) &&
      (field || prior)
    ) {
      query = field || [t[prior.operation], prior.material, prior.diameter_mm, 'mm', 'rpm'].join(' ')
      d = { ...d, machine: subject.id }
    }
    if (
      prior &&
      ctx.dimensions.length === 1 &&
      !ctx.operations.length &&
      !ctx.materials.length &&
      /^(?:and |und |a |what about |wie war[es]?(?: es)? mit |dla |mit |for |bei |a dla |z )?[ø ]*\d+(?:[,.]\d+)?\s*(mm|cm|inch|in)\s*\??$/i.test(
        ctx.q,
      )
    ) {
      const dim = ctx.dimensions[0]
      query = [t[prior.operation], prior.material, dim.value, dim.unit, 'rpm'].join(' ')
      d = { ...d, machine: d.machine || prior.machine }
    } else if (
      prev?.answer.clarify === 'diameter' &&
      ctx.dimensions.length === 1 &&
      /^\d+([.,]\d+)?\s*(mm|cm|in|inch)$/i.test(ctx.q)
    ) {
      query = prev.question + ' ' + ctx.q
      d = { ...d, resolved: prev.resolved }
    }
  }
  const expansion = typeof route.query === 'string' ? route.query.slice(0, 240) : ''
  const a = await require('./agent.cjs').answer(s, {
    ...d,
    question: query,
    conversation: true,
    expansion,
    feed,
  })
  a.metrics.unshift(...base.metrics)
  a.plan = plan
  return a
}
module.exports = { limitFeed, converse, social, explicitInputs, arithmetic, classify }
