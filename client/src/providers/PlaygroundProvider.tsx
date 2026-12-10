"use client";

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { PlaygroundContextType } from '@/types/playground';

const PlaygroundContext = createContext<PlaygroundContextType | undefined>(undefined);

export const usePlayground = () => {
  const context = useContext(PlaygroundContext);
  if (!context) {
    throw new Error('usePlayground must be used within a PlaygroundProvider');
  }
  return context;
};

export const PlaygroundProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isActive, setIsActive] = useState(false);
  const [color, setColor] = useState('#1E62FF'); // Platform primary
  const [brushSize, setBrushSize] = useState(4);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');

  // Refs for functions that will be provided by the Canvas component
  const undoRef = useRef<() => void>(() => {});
  const clearRef = useRef<() => void>(() => {});
  const saveRef = useRef<() => void>(() => {});

  const registerCanvasActions = useCallback((actions: { undo: () => void; clear: () => void; save: () => void }) => {
    undoRef.current = actions.undo;
    clearRef.current = actions.clear;
    saveRef.current = actions.save;
  }, []);

  const undo = useCallback(() => undoRef.current(), []);
  const clear = useCallback(() => clearRef.current(), []);
  const save = useCallback(() => saveRef.current(), []);

  const value: PlaygroundContextType = {
    isActive,
    setIsActive,
    color,
    setColor,
    brushSize,
    setBrushSize,
    tool,
    setTool,
    undo,
    clear,
    save,
    registerCanvasActions,
  };

  return (
    <PlaygroundContext.Provider value={value}>
      {children}
    </PlaygroundContext.Provider>
  );
};
