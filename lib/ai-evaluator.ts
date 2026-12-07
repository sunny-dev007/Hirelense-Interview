export interface EvaluationResult {
  technicalScore: number;
  clarityScore: number;
  depthScore: number;
  problemSolvingScore: number;
  overallScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  recommendation: string;
  suggestedQuestions: { question: string; difficulty: string; topic: string }[];
}

export async function evaluateResponse(
  role: string,
  techStack: string[],
  level: string,
  conversationHistory: { hrQuestion: string; candidateResponse: string; score?: number }[],
  currentHRQuestion: string,
  candidateResponse: string
): Promise<EvaluationResult> {
  const apiKey = process.env.ABACUSAI_API_KEY;
  if (!apiKey) throw new Error('ABACUSAI_API_KEY not configured');

  const historyStr = conversationHistory
    .map((h: any) => `HR: ${h.hrQuestion}\nCandidate: ${h.candidateResponse}\nScore: ${h.score ?? 'N/A'}/10`)
    .join('\n\n');

  const prompt = `You are an expert technical interviewer and evaluator for a ${role} position (Tech Stack: ${techStack.join(', ')}, Level: ${level}).

INTERVIEW CONTEXT SO FAR:
${historyStr || 'This is the first question.'}

CURRENT EXCHANGE:
HR Question: "${currentHRQuestion}"
Candidate Response: "${candidateResponse}"

Evaluate the candidate's response and return ONLY valid JSON with this exact structure:
{
  "technicalScore": <1-10>,
  "clarityScore": <1-10>,
  "depthScore": <1-10>,
  "problemSolvingScore": <1-10>,
  "overallScore": <1-10>,
  "summary": "<2-3 sentence evaluation>",
  "strengths": ["<strength1>", "<strength2>"],
  "gaps": ["<gap1>", "<gap2>"],
  "recommendation": "<strong_pass|pass|borderline|concern|reject>",
  "suggestedQuestions": [
    {"question": "<follow-up question>", "difficulty": "<Easy|Medium|Hard>", "topic": "<topic>"},
    {"question": "<cross question>", "difficulty": "<Easy|Medium|Hard>", "topic": "<topic>"},
    {"question": "<deeper probe>", "difficulty": "<Easy|Medium|Hard>", "topic": "<topic>"}
  ]
}

Respond with raw JSON only. Do not include code blocks, markdown, or any other formatting.`;

  const response = await fetch('https://apps.abacus.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-5.4-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      max_tokens: 1500,
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`LLM API error: ${response.status} - ${errText}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content ?? '{}';
  try {
    return JSON.parse(content) as EvaluationResult;
  } catch {
    throw new Error('Failed to parse LLM evaluation JSON');
  }
}
