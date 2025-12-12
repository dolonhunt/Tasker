import { GoogleGenAI } from "@google/genai";
import { Note, Task, ItemType } from "../types";

const getAI = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key missing. Configuration error.");
  }
  return new GoogleGenAI({ apiKey });
};

export const optimizeNote = async (note: Note): Promise<string> => {
  const ai = getAI();
  try {
    const prompt = `
      You are an elite editor. Rewrite the following note to be concise, professional, and clear.
      Remove fluff. Fix grammar. Use bullet points if applicable.
      
      Original Content:
      "${note.content}"
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    
    return response.text || note.content;
  } catch (error) {
    console.error("AI Optimization Failed:", error);
    throw error;
  }
};

export const generateSubtasks = async (taskTitle: string, taskDesc?: string): Promise<string[]> => {
  const ai = getAI();
  try {
    const prompt = `
      I have a task: "${taskTitle}".
      Description: "${taskDesc || ''}".
      
      Break this down into 3-5 actionable, concrete sub-steps.
      Return ONLY the steps as a JSON array of strings. Do not include markdown formatting like \`\`\`json.
      Example: ["Research topic", "Draft outline", "Review with team"]
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    let text = response.text || "[]";
    // Sanitize if model adds markdown blocks
    text = text.replace(/```json/g, '').replace(/```/g, '').trim();
    
    try {
      return JSON.parse(text);
    } catch (e) {
      // Fallback if JSON parsing fails
      return text.split('\n').filter(line => line.trim().length > 0).map(l => l.replace(/^- /, ''));
    }
  } catch (error) {
    console.error("AI Subtask Generation Failed:", error);
    throw error;
  }
};
