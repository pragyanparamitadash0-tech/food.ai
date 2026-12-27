import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env['GEMINI_API_KEY'],
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export interface ExtractedLabelResult {
  productName: string | null;
  brand: string | null;
  rawIngredientsText: string | null;
  declaredAllergensText: string | null;
  precautionaryText: string | null;
  productClaims: string[];
  nutritionBasis: 'per_100g' | 'per_serving' | 'per_package' | 'unknown';
  nutrition: {
    energyKcal: number | null;
    carbohydratesG: number | null;
    proteinG: number | null;
    totalFatG: number | null;
    saturatedFatG: number | null;
    sugarG: number | null;
    fiberG: number | null;
    sodiumMg: number | null;
  };
  fullRawText: string;
  uncertaintyNotes: string;
}

export async function extractLabelWithGemini(
  imageBuffer: Buffer,
  mimeType: string,
): Promise<ExtractedLabelResult> {
  if (!process.env['GEMINI_API_KEY']) {
    throw new Error(
      'Label image extraction requires GEMINI_API_KEY to be configured on the server. You can still paste ingredient text manually.',
    );
  }

  const base64Data = imageBuffer.toString('base64');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an accurate food-label OCR transcription assistant. Transcribe ONLY text that is actually visible on the photographed food packaging. Never guess, infer, or invent missing nutrition numbers, allergens, or ingredient names. Use null whenever a value is unreadable or absent. Record any blurry, cropped, or uncertain regions in uncertaintyNotes.',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: 'Extract the back-of-pack food label text faithfully into the requested JSON schema. Preserve the original ingredient order and exact INS/E-numbers.',
      },
    ],
    store: false,
    generation_config: {
      thinking_level: 'minimal',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          productName: { type: ['string', 'null'] },
          brand: { type: ['string', 'null'] },
          rawIngredientsText: { type: ['string', 'null'] },
          declaredAllergensText: { type: ['string', 'null'] },
          precautionaryText: { type: ['string', 'null'] },
          productClaims: { type: 'array', items: { type: 'string' } },
          nutritionBasis: {
            type: 'string',
            enum: ['per_100g', 'per_serving', 'per_package', 'unknown'],
          },
          nutrition: {
            type: 'object',
            properties: {
              energyKcal: { type: ['number', 'null'] },
              carbohydratesG: { type: ['number', 'null'] },
              proteinG: { type: ['number', 'null'] },
              totalFatG: { type: ['number', 'null'] },
              saturatedFatG: { type: ['number', 'null'] },
              sugarG: { type: ['number', 'null'] },
              fiberG: { type: ['number', 'null'] },
              sodiumMg: { type: ['number', 'null'] },
            },
            required: [
              'energyKcal',
              'carbohydratesG',
              'proteinG',
              'totalFatG',
              'saturatedFatG',
              'sugarG',
              'fiberG',
              'sodiumMg',
            ],
          },
          fullRawText: { type: 'string' },
          uncertaintyNotes: { type: 'string' },
        },
        required: [
          'productName',
          'brand',
          'rawIngredientsText',
          'declaredAllergensText',
          'precautionaryText',
          'productClaims',
          'nutritionBasis',
          'nutrition',
          'fullRawText',
          'uncertaintyNotes',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Could not read text from this image. Please try a clearer photo or enter text manually.');
  }

  return JSON.parse(text) as ExtractedLabelResult;
}
