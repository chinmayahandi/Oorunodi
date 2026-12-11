export interface DestinationTemplateData {
  id: string;
  name: string;
  nameKn: string;
  district: string;
  region: string;
  category: string;
  summary: string;
  highlights: string[];
  accentColor: "forest" | "gold" | "sunset" | "coastal" | "cultural";
  isPreview?: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "warning" | "error";
  durationMs?: number;
}
