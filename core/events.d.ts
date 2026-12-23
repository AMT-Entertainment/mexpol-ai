export type Phase = 'understand' | 'lookup' | 'compute' | 'write'
export type Progress =
  | { type: 'plan'; key: 'feedPlan' | 'planRPM' | 'planLookup' | 'planFiles' | 'planFormula' | 'planDrawing' }
  | { type: 'phase'; name: Phase }
  | { type: 'tool_start'; name: string; args: Record<string, unknown> }
  | { type: 'tool_end'; name: string; args: Record<string, unknown>; result: unknown }
  | { type: 'token'; length: number }
  | { type: 'network'; name: string; active: boolean; remote?: boolean }
  | { type: 'retry'; reason: string; sec: number }
  | { type: 'fallbackModel'; model: string }
  | { type: 'metrics'; tokens: number; ms: number; model: string }
  | { type: 'index'; name: string; current: number; total: number }
  | { type: 'lock' }
  | { type: 'field_filled'; field: string; data: unknown }
  | { type: 'question_needed'; field: string }
  | { type: 'download'; percent: number }
  | { type: 'hotkey' }
