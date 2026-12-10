export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  points: Point[];
  color: string;
  size: number;
  type: 'pen' | 'eraser';
}

export interface PlaygroundContextType {
  isActive: boolean;
  setIsActive: (active: boolean) => void;
  color: string;
  setColor: (color: string) => void;
  brushSize: number;
  setBrushSize: (size: number) => void;
  tool: 'pen' | 'eraser';
  setTool: (tool: 'pen' | 'eraser') => void;
  undo: () => void;
  clear: () => void;
  save: () => void;
  registerCanvasActions: (actions: { undo: () => void; clear: () => void; save: () => void }) => void;
}
