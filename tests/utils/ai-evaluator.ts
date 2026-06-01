/**
 * AI Response Evaluation System ("LLM-as-a-Judge")
 * 
 * Uses Neurolink SDK with Google Gemini Pro 2.5 for semantic response validation.
 * Provides detailed evaluation feedback beyond simple keyword matching.
 */

// Polyfill File for Node.js environment to satisfy undici/neurolink requirements
if (typeof globalThis.File === 'undefined') {
    class File extends Blob {
        name: string;
        lastModified: number;
        webkitRelativePath: string;

        constructor(fileBits: BlobPart[], fileName: string, options?: FilePropertyBag) {
            super(fileBits, options);
            this.name = fileName;
            this.lastModified = options?.lastModified || Date.now();
            this.webkitRelativePath = '';
        }
    }

    globalThis.File = File as any;
}

import { generateText, AIProviderName } from '@juspay/neurolink';

/** Supported AI providers for comparison */
export type AIProvider = 'bedrock' | 'vertex' | 'openai' | 'google-ai';

/** AI Response structure */
interface ParsedAIResponse {
    isMatch: boolean;
    score: number;
    confidence: number;
    analysis?: string;
    strengths?: unknown[];
    improvements?: unknown[];
}

/**
 * Parse AI response JSON string with type safety
 */
function parseAIResponse(json: string): ParsedAIResponse {
    const obj: unknown = JSON.parse(json);
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
        throw new Error('Invalid AI response: not an object');
    }
    
    // Helper to safely access properties using Reflect API
    function getProp(o: object, key: string): unknown {
        return Reflect.get(o, key);
    }

    const strengthsProp = getProp(obj, 'strengths');
    const improvementsProp = getProp(obj, 'improvements');

    return {
        isMatch: Boolean(getProp(obj, 'isMatch')),
        score: Number(getProp(obj, 'score')) || 0,
        confidence: Number(getProp(obj, 'confidence')) || 0,
        analysis: getProp(obj, 'analysis') !== undefined ? String(getProp(obj, 'analysis')) : undefined,
        strengths: Array.isArray(strengthsProp) ? strengthsProp : undefined,
        improvements: Array.isArray(improvementsProp) ? improvementsProp : undefined,
    };
}

export interface ComparisonInput {
    /** The user's transcribed response */
    userResponse: string;
    /** The original question/prompt */
    originalQuestion: string;
    /** What the question is trying to assess */
    intent: string;
    /** Key elements that should be present in a correct response (optional) */
    expectedElements?: string[];
    /** Additional context for comparison */
    context?: string;
    /** Example response for reference (not for pattern matching) */
    sampleResponse?: string;
}

export interface ComparisonResult {
    /** Whether the response matches expectations */
    isMatch: boolean;
    /** Confidence score (0-1) */
    confidence: number;
    /** Detailed analysis */
    analysis: string;
    /** Binary score: 0 (FAIL) or 1 (PASS) */
    score: number;
    /** Areas where response was good */
    strengths: string[];
    /** Areas needing improvement */
    improvements: string[];
    /** Processing time in ms */
    processingTime: number;
}

export class AIEvaluator {
    private provider: AIProviderName;

    constructor(provider: AIProvider = 'google-ai') {
        this.provider = this.mapProvider(provider);
        console.log(`🤖 AI Evaluator initialized with provider: ${provider} (mapped to ${this.provider})`);
    }

    /**
     * Map string provider to AIProviderName enum
     */
    private mapProvider(provider: AIProvider): AIProviderName {
        switch (provider) {
            case 'google-ai': return AIProviderName.GOOGLE_AI;
            case 'vertex': return AIProviderName.VERTEX;
            case 'openai': return AIProviderName.OPENAI;
            case 'bedrock': return AIProviderName.BEDROCK;
            default: return AIProviderName.GOOGLE_AI;
        }
    }

    /**
     * Compare user response with expected response using AI
     * Requires GOOGLE_AI_API_KEY environment variable
     */
    async compareResponses(input: ComparisonInput): Promise<ComparisonResult> {
        const startTime = Date.now();

        try {
            console.log(`🤖 Analyzing user response with AI...`);
            console.log(`📝 User said: "${input.userResponse.substring(0, 100)}..."`);

            // Create detailed prompt for AI comparison
            const comparisonPrompt = this.buildComparisonPrompt(input);

            // Use Neurolink with proper options
            // Expects process.env.GOOGLE_AI_API_KEY to be set
            const result = await generateText({
                prompt: comparisonPrompt,
                provider: this.provider,
                model: this.getOptimalModel(this.provider),
                temperature: 0.3,
                maxTokens: 2048,
                timeout: '30s',
            });

            console.log(`🔍 AI Raw Response Length: ${result.content?.length || 0}`);

            if (!result.content) {
                throw new Error('AI returned empty content');
            }

            // Parse the AI response
            const analysisResult = this.parseAIResponse(result.content);
            const processingTime = Date.now() - startTime;

            const comparisonResult: ComparisonResult = {
                ...analysisResult,
                processingTime,
            };

            console.log(`✅ AI analysis completed in ${processingTime}ms`);
            console.log(
                `📊 Score: ${comparisonResult.score} (${comparisonResult.score === 1 ? 'PASS' : 'FAIL'}) | Confidence: ${(comparisonResult.confidence * 100).toFixed(0)}%`
            );

            return comparisonResult;
        } catch (error) {
            const processingTime = Date.now() - startTime;
            console.error(`❌ AI comparison failed after ${processingTime}ms:`, error);

            // Return a fail result gracefully
            return {
                isMatch: false,
                confidence: 0,
                score: 0,
                analysis: `Evaluator Error: ${error instanceof Error ? error.message : String(error)}`,
                strengths: [],
                improvements: [],
                processingTime
            };
        }
    }

    /**
     * Build comprehensive prompt for AI comparison using semantic evaluation
     */
    private buildComparisonPrompt(input: ComparisonInput): string {
        return `
You are an expert voice bot testing analyst. Evaluate whether the user's response correctly answers the question based on semantic meaning, NOT exact word matching.

**QUESTION ASKED:**
"${input.originalQuestion}"

**QUESTION INTENT:**
${input.intent}

**USER'S ACTUAL RESPONSE:**
"${input.userResponse}"

**CONTEXT:**
${input.context || 'No additional context provided'}

${input.sampleResponse
                ? `**SAMPLE RESPONSE (for reference only, NOT for pattern matching):**
"${input.sampleResponse}"`
                : ''
            }

**ANALYSIS TASK:**
Evaluate whether the user's response successfully addresses the question's intent. Focus on SEMANTIC MEANING, not exact wording.

Provide your evaluation in this JSON format:

{
  "isMatch": boolean,
  "confidence": number (0.0 to 1.0),
  "score": number (0 or 1),
  "analysis": "detailed analysis text",
  "strengths": ["strength1", "strength2"],
  "improvements": ["improvement1", "improvement2"]
}

**EVALUATION CRITERIA:**
1. **Intent Fulfillment**: Does the response fulfill the question's intent?
2. **Semantic Accuracy**: Is the core meaning correct?
3. **Completeness**: Is sufficient information provided?
4. **Relevance**: Does it directly address what was asked?

**SCORING GUIDE (Binary):**
- **1 (PASS)**: Response fulfills the intent. The answer is correct and addresses the question adequately, even if phrasing differs.
- **0 (FAIL)**: Response does not fulfill the intent, or provides incorrect information.

**IMPORTANT GUIDELINES:**
- Focus on MEANING, not exact words or phrases
- Accept different ways of expressing the same concept
- Consider natural speech variations and casual language
- Account for potential transcription errors
- Evaluate based on whether a human would consider this a good answer
- Don't penalize for creative or unexpected but correct responses
- Be lenient: If the core answer is correct, give score 1

**RESPONSE FORMAT:**
You MUST respond with ONLY a valid, complete JSON object. Requirements:
- Keep analysis text SHORT (max 100 characters)
- Keep strengths and improvements arrays SHORT (max 2 items each, max 50 chars per item)
- NO markdown code blocks
- NO extra text before or after the JSON
- Ensure the JSON is COMPLETE and properly closed
`;
    }

    /**
     * Parse AI response and extract structured data with robust error handling
     */
    private parseAIResponse(aiResponse: string): Omit<ComparisonResult, 'processingTime'> {
        try {
            // Clean up the response and extract JSON
            let jsonStr = aiResponse.trim();

            // Remove any markdown code blocks
            jsonStr = jsonStr.replace(/```json\s*/g, '').replace(/```\s*/g, '');

            // Try to find and extract a complete JSON object
            const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                jsonStr = jsonMatch[0];
            }

            // Clean up common issues
            jsonStr = jsonStr.trim();

            // Check if JSON seems incomplete (unterminated strings)
            if (!jsonStr.endsWith('}')) {
                console.warn(`⚠️ JSON appears incomplete, attempting to fix...`);
                // Try to close any open strings and the object
                if (!jsonStr.includes('"analysis"') || !jsonStr.includes('"strengths"')) {
                    throw new Error('JSON is too incomplete to parse');
                }
                // Simple fix: close unterminated string and add missing fields
                if (jsonStr.includes('"analysis": "') && !jsonStr.match(/"analysis": "[^"]*"/)) {
                    jsonStr = jsonStr.replace(/"analysis": "([^"]*)$/, '"analysis": "$1"');
                }
                if (!jsonStr.includes('"strengths"')) {
                    jsonStr += ', "strengths": [], "improvements": []}';
                } else if (!jsonStr.endsWith('}')) {
                    jsonStr += '}';
                }
            }

            const parsed = parseAIResponse(jsonStr);

            console.log(
                `🔍 Parsed Object: isMatch=${parsed.isMatch}, score=${parsed.score}, confidence=${parsed.confidence}`
            );

            const strengths: string[] = [];
            if (Array.isArray(parsed.strengths)) {
                for (const item of parsed.strengths) {
                    if (typeof item === 'string') {
                        strengths.push(item);
                    }
                }
            }

            const improvements: string[] = [];
            if (Array.isArray(parsed.improvements)) {
                for (const item of parsed.improvements) {
                    if (typeof item === 'string') {
                        improvements.push(item);
                    }
                }
            }

            const result = {
                isMatch: Boolean(parsed.isMatch),
                confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
                score: Number(parsed.score) === 1 ? 1 : 0, // Binary: 0 or 1 only
                analysis: String(parsed.analysis || 'No analysis provided'),
                strengths,
                improvements,
            };

            return result;
        } catch (error) {
            console.error(`❌ Failed to parse AI response:`, error);
            console.error(`❌ Problematic JSON: ${aiResponse.substring(0, 200)}...`);

            // Fallback
            return {
                isMatch: false,
                confidence: 0,
                score: 0,
                analysis: `Fallback analysis: JSON parsing failed`,
                strengths: [],
                improvements: ['JSON parsing failed'],
            };
        }
    }

    /**
     * Get optimal model for each provider using proper Neurolink model names
     */
    private getOptimalModel(provider: AIProviderName): string {
        switch (provider) {
            case AIProviderName.GOOGLE_AI:
            case AIProviderName.VERTEX:
                return 'gemini-2.5-pro';
            case AIProviderName.BEDROCK:
                return 'claude-3-sonnet';
            case AIProviderName.OPENAI:
                return 'gpt-4';
            default:
                return 'gemini-2.5-pro';
        }
    }

    /**
     * Batch evaluate multiple responses
     */
    async evaluateBatch(
        inputs: ComparisonInput[]
    ): Promise<ComparisonResult[]> {
        console.log(`🔄 Starting batch evaluation of ${inputs.length} responses...`);
        const results = await Promise.all(
            inputs.map(input => this.compareResponses(input))
        );
        console.log(`✅ Batch evaluation complete`);
        return results;
    }

    /**
     * Generate summary report from evaluation results
     */
    generateReport(results: ComparisonResult[]): string {
        const totalScore = results.reduce((sum, r) => sum + r.score, 0);
        const averageScore = totalScore / results.length;
        const passed = results.filter(r => r.score === 1).length;
        const failed = results.filter(r => r.score === 0).length;
        const avgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;
        const avgProcessingTime = results.reduce((sum, r) => sum + r.processingTime, 0) / results.length;

        return `
📊 AI Evaluation Report
========================
Total Evaluations: ${results.length}
Passed: ${passed} (${((passed / results.length) * 100).toFixed(1)}%)
Failed: ${failed} (${((failed / results.length) * 100).toFixed(1)}%)
Average Score: ${averageScore.toFixed(2)}/1.00
Average Confidence: ${(avgConfidence * 100).toFixed(1)}%
Average Processing Time: ${avgProcessingTime.toFixed(0)}ms

${results.map((r, i) => `
Evaluation ${i + 1}:
  Score: ${r.score}/1 (${r.score === 1 ? 'PASS ✅' : 'FAIL ❌'})
  Confidence: ${(r.confidence * 100).toFixed(0)}%
  Analysis: ${r.analysis}
  ${r.strengths.length > 0 ? `Strengths: ${r.strengths.join(', ')}` : ''}
  ${r.improvements.length > 0 ? `Improvements: ${r.improvements.join(', ')}` : ''}
  Processing Time: ${r.processingTime}ms
`).join('\n')}
`;
    }

    /**
     * Create AI comparison service instance
     * 
     * @param provider - AI provider to use (default: 'google-ai')
     * @returns AIEvaluator instance
     */
    static create(provider: AIProvider = 'google-ai'): AIEvaluator {
        return new AIEvaluator(provider);
    }
}
