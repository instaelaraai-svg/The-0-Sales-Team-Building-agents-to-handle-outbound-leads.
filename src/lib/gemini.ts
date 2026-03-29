import { GoogleGenAI, Modality, Type } from "@google/genai";

export async function generateScript(prompt: string) {
  const currentApiKey = process.env.API_KEY || process.env.GEMINI_API_KEY!;
  const ai = new GoogleGenAI({ apiKey: currentApiKey });
  
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Create a detailed video script and storyboard for a ${prompt}. 
    Break it down into 10-20 scenes. Each scene should be 5-10 seconds long.
    For each scene, provide:
    1. A visual description for an AI video generator.
    2. A narration script for TTS.
    3. Estimated duration.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          scenes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                description: { type: Type.STRING },
                narration: { type: Type.STRING },
                duration: { type: Type.NUMBER }
              },
              required: ["description", "narration", "duration"]
            }
          }
        },
        required: ["title", "scenes"]
      }
    }
  });
  return JSON.parse(response.text);
}

export async function generateSceneVideo(description: string, aspectRatio: "16:9" | "9:16" = "16:9", image?: string) {
  try {
    const currentApiKey = process.env.API_KEY || process.env.GEMINI_API_KEY!;
    console.log("generateSceneVideo: Using API key (first 4 chars):", currentApiKey ? currentApiKey.substring(0, 4) + "..." : "undefined");
    
    if (!currentApiKey) {
      throw new Error("API Key is missing. Please select a valid API key.");
    }

    const ai = new GoogleGenAI({ apiKey: currentApiKey });
    
    console.log("generateSceneVideo: Calling generateVideos with prompt:", description);
    
    let operation = await ai.models.generateVideos({
      model: 'veo-3.1-fast-generate-preview',
      prompt: description,
      image: image ? {
        imageBytes: image.split(',')[1],
        mimeType: 'image/png',
      } : undefined,
      config: {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio
      }
    });

    while (!operation.done) {
      await new Promise(resolve => setTimeout(resolve, 10000));
      try {
        operation = await ai.operations.getVideosOperation({ operation: operation });
      } catch (pollError: any) {
        console.error("Polling error:", pollError);
        throw new Error(`Video generation status check failed: ${pollError.message || 'Unknown error'}`);
      }
    }

    if (operation.error) {
      throw new Error(`Video generation failed: ${operation.error.message || 'Unknown API error'}`);
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!downloadLink) throw new Error("Video generation completed but no download link was provided.");

    const downloadResponse = await globalThis.fetch(downloadLink, {
      method: 'GET',
      headers: { 'x-goog-api-key': currentApiKey },
    });
    
    if (!downloadResponse.ok) {
      throw new Error(`Failed to download generated video: ${downloadResponse.statusText} (${downloadResponse.status})`);
    }

    const blob = await downloadResponse.blob();
    return blob;
  } catch (error: any) {
    console.error("generateSceneVideo error:", error);
    throw error;
  }
}

export async function generateNarration(text: string) {
  const currentApiKey = process.env.API_KEY || process.env.GEMINI_API_KEY!;
  const ai = new GoogleGenAI({ apiKey: currentApiKey });
  
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("TTS generation failed");
  
  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'audio/mpeg' });
}
