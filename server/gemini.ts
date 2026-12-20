import { GoogleGenAI } from '@google/genai';

export interface CopilotStructuredResult {
  kind:
    | 'LEASE_TERMINATION'
    | 'RENT_WAIVER'
    | 'PAYOUT_RELEASE'
    | 'ROLE_CHANGE'
    | 'REMINDER_DRAFT'
    | 'MAINTENANCE_TRIAGE'
    | 'YIELD_SUMMARY'
    | 'PROPERTY_MATCH';
  title: string;
  summary: string;
  draftContent: string;
  requiresApproval: boolean;
  amountPkr: number | null;
}

const copilotSchema = {
  type: 'object',
  properties: {
    kind: {
      type: 'string',
      enum: [
        'LEASE_TERMINATION',
        'RENT_WAIVER',
        'PAYOUT_RELEASE',
        'ROLE_CHANGE',
        'REMINDER_DRAFT',
        'MAINTENANCE_TRIAGE',
        'YIELD_SUMMARY',
        'PROPERTY_MATCH',
      ],
    },
    title: { type: 'string' },
    summary: { type: 'string' },
    draftContent: { type: 'string' },
    requiresApproval: { type: 'boolean' },
    amountPkr: { type: ['number', 'null'] },
  },
  required: ['kind', 'title', 'summary', 'draftContent', 'requiresApproval'],
};

export async function runEstateCopilot(params: {
  prompt: string;
  contextSummary: string;
}): Promise<CopilotStructuredResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured. Add it in Settings -> Secrets to enable live AI Copilot analysis.'),
      { statusCode: 503 }
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are the EstateOS Property Operations Copilot for a multi-tenant Pakistan real estate platform. ' +
      'Provide concise, practical, PKR-denominated operational recommendations. ' +
      'CRITICAL HUMAN-IN-THE-LOOP RULE: Whenever the action involves LEASE_TERMINATION, RENT_WAIVER, PAYOUT_RELEASE, or ROLE_CHANGE, ' +
      'you MUST set requiresApproval to true. For informational drafts/triage/yield/matching set requiresApproval to false.',
    input: `Portfolio Context (strictly scoped to current agency):\n${params.contextSummary}\n\nOperator Request:\n${params.prompt}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: copilotSchema,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw Object.assign(new Error('AI Copilot returned an empty response.'), { statusCode: 502 });
  }

  const parsed = JSON.parse(raw) as CopilotStructuredResult;
  const highRiskKinds = new Set(['LEASE_TERMINATION', 'RENT_WAIVER', 'PAYOUT_RELEASE', 'ROLE_CHANGE']);
  return {
    ...parsed,
    // Enforce Human-in-the-Loop safeguard server-side regardless of model output
    requiresApproval: parsed.requiresApproval || highRiskKinds.has(parsed.kind),
    amountPkr: typeof parsed.amountPkr === 'number' ? parsed.amountPkr : null,
  };
}
