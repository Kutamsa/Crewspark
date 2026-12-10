"use client";

import React, { useState } from 'react';
import { usePlayground } from '@/providers/PlaygroundProvider';
import {
  Pencil,
  Eraser,
  RotateCcw,
  Trash2,
  Download,
  X,
  ChevronDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const COLORS = [
  '#1E62FF', // Primary
  '#F43F5E', // Red
  '#10B981', // Green
  '#F59E0B', // Amber
  '#8B5CF6', // Purple
  '#000000', // Black
  '#FFFFFF', // White
];

const SIZES = [2, 4, 8, 12, 20];

export const PlaygroundToolbar: React.FC = () => {
  const {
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
    save
  } = usePlayground();

  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showSizePicker, setShowSizePicker] = useState(false);

  if (!isActive) return null;

  return (
    <motion.div
      initial={{ y: -100, x: '-50%', opacity: 0 }}
      animate={{ y: 16, x: '-50%', opacity: 1 }}
      exit={{ y: -100, x: '-50%', opacity: 0 }}
      className="fixed top-0 left-1/2 z-[9999] flex items-center gap-1 sm:gap-2 p-1.5 sm:p-2 bg-white/60 backdrop-blur-2xl border border-white/50 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.12)] max-w-[95vw] sm:max-w-none overflow-x-auto no-scrollbar"
    >
      {/* Tool Toggle */}
      <div className="flex gap-0.5 sm:gap-1 bg-slate-500/10 p-1 rounded-xl shrink-0">
        <button
          onClick={() => setTool('pen')}
          className={`p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer ${tool === 'pen' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
          title="Pen"
        >
          <Pencil size={18} className="sm:w-5 sm:h-5" />
        </button>
        <button
          onClick={() => setTool('eraser')}
          className={`p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer ${tool === 'eraser' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
          title="Eraser"
        >
          <Eraser size={18} className="sm:w-5 sm:h-5" />
        </button>
      </div>

      <div className="w-px h-5 sm:h-6 bg-slate-200/50 mx-0.5 shrink-0" />

      {/* Color Picker */}
      <div className="relative shrink-0">
        <button
          onClick={() => {
            setShowColorPicker(!showColorPicker);
            setShowSizePicker(false);
          }}
          className="flex items-center gap-1 sm:gap-2 p-1.5 sm:p-2 rounded-xl hover:bg-slate-500/5 transition-all cursor-pointer"
        >
          <div
            className="w-4 h-4 sm:w-5 sm:h-5 rounded-full border border-white/80 shadow-sm"
            style={{ backgroundColor: color }}
          />
          <ChevronDown size={12} className={`text-slate-400 transition-transform ${showColorPicker ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {showColorPicker && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute top-full left-1/2 -translate-x-1/2 mt-3 p-3 bg-white/70 backdrop-blur-2xl border border-white/50 rounded-2xl shadow-2xl flex flex-wrap gap-2 w-[164px] z-20"
            >
              {COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => {
                    setColor(c);
                    setShowColorPicker(false);
                  }}
                  className={`w-7 h-7 rounded-full border-2 transition-all hover:scale-110 active:scale-95 shadow-sm ${color === c ? 'border-blue-500 ring-1 ring-blue-100' : 'border-white/50'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Size Picker */}
      <div className="relative shrink-0">
        <button
          onClick={() => {
            setShowSizePicker(!showSizePicker);
            setShowColorPicker(false);
          }}
          className="flex items-center gap-1 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl hover:bg-slate-500/5 transition-all font-bold text-slate-700 min-w-[50px] sm:min-w-[70px] justify-between cursor-pointer"
        >
          <span className="text-xs sm:text-sm">{brushSize}px</span>
          <ChevronDown size={12} className={`text-slate-400 transition-transform duration-200 ${showSizePicker ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {showSizePicker && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute top-full left-1/2 -translate-x-1/2 mt-3 p-2 bg-white/70 backdrop-blur-2xl border border-white/50 rounded-2xl shadow-2xl flex flex-col gap-1 min-w-[90px] sm:min-w-[104px] z-20"
            >
              {SIZES.map(s => (
                <button
                  key={s}
                  onClick={() => {
                    setBrushSize(s);
                    setShowSizePicker(false);
                  }}
                  className={`px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center justify-between ${brushSize === s ? 'bg-white shadow-sm text-blue-600' : 'text-slate-600 hover:bg-white/40'}`}
                >
                  {s}px
                  <div className="rounded-full bg-slate-400/50" style={{ width: Math.min(s, 10), height: Math.min(s, 10) }} />
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="w-px h-5 sm:h-6 bg-slate-200 mx-0.5 shrink-0" />

      {/* Actions */}
      <div className="flex gap-0.5 sm:gap-1 shrink-0">
        <button
          onClick={undo}
          className="p-1.5 sm:p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-500/10 transition-all cursor-pointer"
          title="Undo (Ctrl+Z)"
        >
          <RotateCcw size={18} className="sm:w-5 sm:h-5" />
        </button>
        <button
          onClick={clear}
          className="p-1.5 sm:p-2 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-500/20 transition-all cursor-pointer"
          title="Clear (C)"
        >
          <Trash2 size={18} className="sm:w-5 sm:h-5" />
        </button>
        <button
          onClick={save}
          className="p-1.5 sm:p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-500/10 transition-all cursor-pointer"
          title="Download Image"
        >
          <Download size={18} className="sm:w-5 sm:h-5" />
        </button>
      </div>

      <div className="w-px h-5 sm:h-6 bg-slate-200/50 mx-0.5 shrink-0" />

      <button
        onClick={(e) => {
          e.stopPropagation();
          setIsActive(false);
        }}
        className="p-1.5 sm:p-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-all cursor-pointer shrink-0"
        title="Exit (Esc)"
      >
        <X size={18} className="sm:w-5 sm:h-5" />
      </button>
    </motion.div>
  );
};
