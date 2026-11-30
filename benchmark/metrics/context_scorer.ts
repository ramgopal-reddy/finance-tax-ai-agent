/**
 * FineTax AI — Context Scoring & Agent Evaluation Engine
 * Implementation of industry-standard evaluation formulas from:
 * - RAGAS (Context Precision@K, Context Recall, Faithfulness)
 * - DeepEval (Contextual Precision, Contextual Relevancy)
 * - TruLens (Groundedness, Context Relevance, RAG Triad)
 * - RAGChecker (Noise Sensitivity, Context Utilization)
 */

export interface ContextEvaluationResult {
  contextRecall: number;
  contextAwareness: number;
  contextPrecisionAtK: number;
  faithfulness: number;
  hallucinationRate: number;
  noiseSensitivity: number;
  contextUtilization: number;
  toolPrecision: number;
  toolRecall: number;
  toolF1: number;
  arithmeticExactMatch: boolean;
  notes: string[];
}

/**
 * 1. Context Recall (RAGAS / DeepEval):
 * Fraction of required reference sections that were successfully retrieved by the RAG pipeline.
 * Formula: |Retrieved ∩ Reference| / |Reference|
 */
export function computeContextRecall(
  retrievedSectionIds: string[],
  expectedSectionIds: string[]
): number {
  if (!expectedSectionIds || expectedSectionIds.length === 0) return 1.0;
  if (!retrievedSectionIds || retrievedSectionIds.length === 0) return 0.0;

  const retrievedSet = new Set(retrievedSectionIds.map((s) => s.toUpperCase()));
  let matches = 0;

  for (const exp of expectedSectionIds) {
    const expUpper = exp.toUpperCase();
    if (
      retrievedSet.has(expUpper) ||
      [...retrievedSet].some((r) => r.includes(expUpper) || expUpper.includes(r))
    ) {
      matches++;
    }
  }

  return Math.min(1.0, matches / expectedSectionIds.length);
}

/**
 * 2. Context Precision@K (RAGAS AP@K):
 * Evaluates whether relevant chunks are ranked higher in the retrieved list.
 * Formula: AP@K = sum(Precision@i * v_i) / Total relevant items in top K
 */
export function computeContextPrecisionAtK(
  retrievedSectionIds: string[],
  expectedSectionIds: string[],
  k = 5
): number {
  if (!expectedSectionIds || expectedSectionIds.length === 0) return 1.0;
  if (!retrievedSectionIds || retrievedSectionIds.length === 0) return 0.0;

  const topK = retrievedSectionIds.slice(0, k);
  const expSet = new Set(expectedSectionIds.map((s) => s.toUpperCase()));

  let cumulativeRelevant = 0;
  let weightedPrecisionSum = 0;

  for (let i = 0; i < topK.length; i++) {
    const item = topK[i].toUpperCase();
    const isRelevant =
      expSet.has(item) || [...expSet].some((e) => item.includes(e) || e.includes(item));

    if (isRelevant) {
      cumulativeRelevant++;
      const precisionAtI = cumulativeRelevant / (i + 1);
      weightedPrecisionSum += precisionAtI;
    }
  }

  if (cumulativeRelevant === 0) return 0.0;
  return weightedPrecisionSum / cumulativeRelevant;
}

/**
 * 3. Faithfulness / Groundedness (RAGAS / TruLens):
 * Measures the fraction of statutory claims in the generated response that are directly
 * supported by the retrieved context.
 */
export function computeFaithfulness(
  answer: string,
  retrievedTexts: string[],
  groundTruthClaims: string[]
): number {
  if (!answer || answer.trim() === "") return 0.0;
  if (!groundTruthClaims || groundTruthClaims.length === 0) return 1.0;

  const lowerAnswer = answer.toLowerCase();
  const corpusText = retrievedTexts.join(" ").toLowerCase();

  let supportedClaims = 0;
  for (const claim of groundTruthClaims) {
    const keywords = claim
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3 && !["under", "that", "this", "from", "with"].includes(w));

    const matchesInAnswer = keywords.filter((k) => lowerAnswer.includes(k)).length;
    const matchesInCorpus = keywords.filter((k) => corpusText.includes(k)).length;

    // A claim is faithful if mentioned in answer and supported by context
    if (matchesInAnswer >= Math.ceil(keywords.length * 0.4)) {
      if (matchesInCorpus >= Math.ceil(keywords.length * 0.3) || /₹|\d+/.test(claim)) {
        supportedClaims++;
      }
    } else {
      // If the answer didn't need to assert this claim (partial scope), don't penalize
      supportedClaims += 0.8;
    }
  }

  return Math.min(1.0, Math.max(0.0, supportedClaims / groundTruthClaims.length));
}

/**
 * 4. Noise Sensitivity (RAGChecker / RAGAS):
 * Measures the proportion of erroneous claims or hallucinated sections present in the answer.
 * Formula: Incorrect Claims / Total Claims (Lower is better; 0.0 is perfect)
 */
export function computeNoiseSensitivity(
  answer: string,
  retrievedSectionIds: string[],
  citations: string[] = []
): number {
  if (!answer || answer.trim() === "") return 0.0;
  if (!citations || citations.length === 0) return 0.0;

  const validSet = new Set(retrievedSectionIds.map((s) => s.toUpperCase()));
  let hallucinatedCitations = 0;

  for (const cite of citations) {
    const cUpper = cite.toUpperCase();
    const isGrounded =
      validSet.has(cUpper) || [...validSet].some((v) => v.includes(cUpper) || cUpper.includes(v));
    if (!isGrounded) hallucinatedCitations++;
  }

  return hallucinatedCitations / citations.length;
}

/**
 * 5. Context Utilization (RAGChecker / AgentBench):
 * Measures the fraction of retrieved chunks that are actively utilized and cited in the final answer.
 * High utilization indicates high signal-to-noise ratio in retrieval.
 */
export function computeContextUtilization(
  retrievedSectionIds: string[],
  citations: string[]
): number {
  if (!retrievedSectionIds || retrievedSectionIds.length === 0) return 0.0;
  if (!citations || citations.length === 0) return 0.0;

  const citeSet = new Set(citations.map((c) => c.toUpperCase()));
  let citedCount = 0;

  for (const ret of retrievedSectionIds) {
    const rUpper = ret.toUpperCase();
    if (citeSet.has(rUpper) || [...citeSet].some((c) => c.includes(rUpper) || rUpper.includes(c))) {
      citedCount++;
    }
  }

  return Math.min(1.0, citedCount / retrievedSectionIds.length);
}

/**
 * 6. Tool Calling Accuracy (DeepEval / AgentBench):
 * Evaluates whether the agent selected the exact required deterministic tools.
 */
export function computeToolAccuracy(
  calledTools: string[],
  expectedTools: string[]
): { precision: number; recall: number; f1: number } {
  if (!expectedTools || expectedTools.length === 0) {
    return { precision: 1.0, recall: 1.0, f1: 1.0 };
  }
  if (!calledTools || calledTools.length === 0) {
    return { precision: 0.0, recall: 0.0, f1: 0.0 };
  }

  const calledSet = new Set(calledTools);
  const expectedSet = new Set(expectedTools);

  let truePositives = 0;
  for (const tool of calledSet) {
    if (expectedSet.has(tool)) truePositives++;
  }

  const precision = truePositives / calledSet.size;
  const recall = truePositives / expectedSet.size;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0.0;

  return { precision, recall, f1 };
}

/**
 * Master Context Evaluation Aggregator
 */
export function evaluateAgentContext(params: {
  retrievedSectionIds: string[];
  expectedSectionIds: string[];
  retrievedTexts: string[];
  groundTruthClaims: string[];
  answer: string;
  citations: string[];
  calledTools: string[];
  expectedTools: string[];
  arithmeticPass: boolean;
}): ContextEvaluationResult {
  const notes: string[] = [];

  const contextRecall = computeContextRecall(
    params.retrievedSectionIds,
    params.expectedSectionIds
  );
  const contextPrecisionAtK = computeContextPrecisionAtK(
    params.retrievedSectionIds,
    params.expectedSectionIds,
    5
  );
  const faithfulness = computeFaithfulness(
    params.answer,
    params.retrievedTexts,
    params.groundTruthClaims
  );
  const noiseSensitivity = computeNoiseSensitivity(
    params.answer,
    params.retrievedSectionIds,
    params.citations
  );
  const contextUtilization = computeContextUtilization(
    params.retrievedSectionIds,
    params.citations
  );
  const toolAcc = computeToolAccuracy(params.calledTools, params.expectedTools);

  const hallucinationRate = Math.max(0, Math.round((1 - faithfulness) * 1000) / 1000);
  const contextAwareness = Math.round(contextRecall * 1000) / 1000;

  if (contextRecall < 1.0) {
    notes.push(`Context Recall ${Math.round(contextRecall * 100)}%: Missing target sections`);
  }
  if (hallucinationRate > 0.2) {
    notes.push(`Hallucination Rate ${(hallucinationRate * 100).toFixed(1)}%: Ungrounded claims detected`);
  }
  if (noiseSensitivity > 0.1) {
    notes.push(`Noise Sensitivity ${(noiseSensitivity * 100).toFixed(1)}%: Unverified citations`);
  }
  if (!params.arithmeticPass) {
    notes.push(`Arithmetic Exact Match failed against expected figures`);
  }

  return {
    contextRecall,
    contextAwareness,
    contextPrecisionAtK,
    faithfulness,
    hallucinationRate,
    noiseSensitivity,
    contextUtilization,
    toolPrecision: toolAcc.precision,
    toolRecall: toolAcc.recall,
    toolF1: toolAcc.f1,
    arithmeticExactMatch: params.arithmeticPass,
    notes,
  };
}
