"use client";

import React, { useEffect, useRef, useCallback } from 'react';
import { usePlayground } from '@/providers/PlaygroundProvider';
import { Point, Stroke } from '@/types/playground';
import { toast } from 'sonner';

export const PlaygroundCanvas: React.FC = () => {
  const { 
    isActive, 
    color, 
    brushSize, 
    tool, 
    registerCanvasActions,
    setIsActive
  } = usePlayground();
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<Point[]>([]);
  const strokesRef = useRef<Stroke[]>([]);
  const requestRef = useRef<number | null>(null);
  const lastDrawnIndexRef = useRef(0);

  // Keep drawing settings in refs to avoid re-creating the draw loop on every setting change
  const settingsRef = useRef({ color, brushSize, tool });
  useEffect(() => {
    settingsRef.current = { color, brushSize, tool };
  }, [color, brushSize, tool]);

  // Initialize Canvas
  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    contextRef.current = ctx;
    
    // Redraw existing strokes if any
    redraw();
  }, []);

  const redraw = useCallback(() => {
    const ctx = contextRef.current;
    const canvas = canvasRef.current;
    if (!ctx || !canvas) return;

    const dpr = window.devicePixelRatio || 1;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    strokesRef.current.forEach(stroke => {
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.globalCompositeOperation = stroke.type === 'eraser' ? 'destination-out' : 'source-over';

      if (stroke.points.length < 2) {
        if (stroke.points.length === 1) {
          ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      
      for (let i = 1; i < stroke.points.length - 1; i++) {
        const xc = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
        const yc = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
        ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, xc, yc);
      }
      
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    });
    
    ctx.globalCompositeOperation = 'source-over';
  }, []);

  // Actions
  const undo = useCallback(() => {
    if (strokesRef.current.length > 0) {
      strokesRef.current.pop();
      redraw();
    }
  }, [redraw]);

  const clear = useCallback(() => {
    strokesRef.current = [];
    redraw();
    toast.success("Canvas cleared");
  }, [redraw]);

  const lastSaveTimeRef = useRef(0);

  const save = useCallback(() => {
    // 1. Throttle rapid clicks (2 seconds)
    const now = Date.now();
    if (now - lastSaveTimeRef.current < 2000) return;
    lastSaveTimeRef.current = now;

    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) {
      toast.error("Nothing to export.");
      return;
    }
    
    try {
      // 2. Prevent Empty Image Export
      // Check pixel data to see if anything was drawn
      const sourceCtx = canvas.getContext('2d');
      if (!sourceCtx) return;

      const imageData = sourceCtx.getImageData(0, 0, canvas.width, canvas.height);
      const pixelData = imageData.data;
      let hasContent = false;
      
      // Check the alpha channel for any non-transparent pixels
      for (let i = 3; i < pixelData.length; i += 4) {
        if (pixelData[i] > 0) {
          hasContent = true;
          break;
        }
      }

      if (!hasContent) {
        toast.info("Canvas is empty. Draw something first!");
        return;
      }

      // 3. Prepare High-Resolution Export Canvas
      const exportCanvas = document.createElement('canvas');
      const exportCtx = exportCanvas.getContext('2d');
      if (!exportCtx) return;

      // Match the internal pixel dimensions (maintains High DPI resolution)
      exportCanvas.width = canvas.width;
      exportCanvas.height = canvas.height;

      // Fill with solid white background (Prevents "File not found" or preview errors on some OSs)
      exportCtx.fillStyle = '#FFFFFF';
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

      // Draw original artwork on top
      exportCtx.drawImage(canvas, 0, 0);

      // 4. Standardized Safe Filename (YYYY-MM-DD-HH-MM-SS)
      const date = new Date();
      const timestamp = date.toISOString()
        .replace(/T/, '-')
        .replace(/\..+/, '')
        .replace(/:/g, '-');
      const fileName = `CrewSpark-Doodle-${timestamp}.png`;

      // 5. Trigger Download Pipeline
      const triggerDownload = (blobOrUrl: Blob | string) => {
        const isBlob = blobOrUrl instanceof Blob;
        const url = isBlob ? URL.createObjectURL(blobOrUrl) : (blobOrUrl as string);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.style.display = 'none';
        
        document.body.appendChild(link);
        link.click();
        
        // Extended cleanup delay (5 seconds) to ensure OS takes control of the file stream
        setTimeout(() => {
          if (document.body.contains(link)) {
            document.body.removeChild(link);
          }
          if (isBlob) {
            URL.revokeObjectURL(url);
          }
        }, 5000);
        
        toast.success("Doodle saved as PNG.");
      };

      // 6. Cross-Browser Content Streaming
      if (typeof exportCanvas.toBlob === 'function') {
        exportCanvas.toBlob((blob) => {
          if (blob) {
            triggerDownload(blob);
          } else {
            console.warn("Blob generation failed, falling back to dataURL");
            triggerDownload(exportCanvas.toDataURL('image/png', 1.0));
          }
        }, 'image/png', 1.0);
      } else {
        // Legacy fallback
        triggerDownload(exportCanvas.toDataURL('image/png', 1.0));
      }
    } catch (err) {
      console.error("PNG export failed", err);
      toast.error("Failed to export drawing. Please try again.");
    }
  }, []);

  useEffect(() => {
    registerCanvasActions({ undo, clear, save });
  }, [undo, clear, save, registerCanvasActions]);

  // Handle Resize
  useEffect(() => {
    if (isActive) {
      initCanvas();
      window.addEventListener('resize', initCanvas);
      
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setIsActive(false);
        if (e.ctrlKey && e.key === 'z') {
          e.preventDefault();
          undo();
        }
        if (e.key.toLowerCase() === 'c') clear();
      };
      
      window.addEventListener('keydown', handleKeyDown);
      
      return () => {
        window.removeEventListener('resize', initCanvas);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isActive, initCanvas, undo, clear, setIsActive]);

  const startDrawing = (e: React.PointerEvent) => {
    isDrawingRef.current = true;
    const { clientX, clientY } = e;
    currentStrokeRef.current = [{ x: clientX, y: clientY }];
    lastDrawnIndexRef.current = 0;
    
    const ctx = contextRef.current;
    if (ctx) {
      const { color: currentColor, brushSize: currentSize, tool: currentTool } = settingsRef.current;
      ctx.beginPath();
      ctx.moveTo(clientX, clientY);
      ctx.strokeStyle = currentTool === 'eraser' ? 'rgba(0,0,0,1)' : currentColor;
      ctx.lineWidth = currentSize;
      ctx.globalCompositeOperation = currentTool === 'eraser' ? 'destination-out' : 'source-over';
    }
  };

  const draw = useCallback(() => {
    if (!isDrawingRef.current) return;
    
    const ctx = contextRef.current;
    if (!ctx) return;

    const points = currentStrokeRef.current;
    if (points.length < 2) {
      requestRef.current = requestAnimationFrame(draw);
      return;
    }

    const { color: currentColor, brushSize: currentSize, tool: currentTool } = settingsRef.current;
    
    ctx.beginPath();
    ctx.strokeStyle = currentTool === 'eraser' ? 'rgba(0,0,0,1)' : currentColor;
    ctx.lineWidth = currentSize;
    ctx.globalCompositeOperation = currentTool === 'eraser' ? 'destination-out' : 'source-over';

    let i = lastDrawnIndexRef.current;

    if (i === 0) {
      ctx.moveTo(points[0].x, points[0].y);
      i = 1;
    } else {
      // Start from the last midpoint we calculated
      const p1 = points[i - 1];
      const p2 = points[i];
      ctx.moveTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
    }

    for (; i < points.length - 1; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];
        const xc = (p1.x + p2.x) / 2;
        const yc = (p1.y + p2.y) / 2;
        ctx.quadraticCurveTo(p1.x, p1.y, xc, yc);
    }

    ctx.stroke();
    lastDrawnIndexRef.current = i;
    
    requestRef.current = requestAnimationFrame(draw);
  }, []);

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isDrawingRef.current) return;
    
    const { clientX, clientY } = e;
    currentStrokeRef.current.push({ x: clientX, y: clientY });
    
    if (!requestRef.current) {
      requestRef.current = requestAnimationFrame(draw);
    }
  };

  const stopDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    
    if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
    }

    if (currentStrokeRef.current.length > 0) {
      const { color: currentColor, brushSize: currentSize, tool: currentTool } = settingsRef.current;
      strokesRef.current.push({
        points: [...currentStrokeRef.current],
        color: currentTool === 'eraser' ? 'rgba(0,0,0,1)' : currentColor,
        size: currentSize,
        type: currentTool
      });
      
      if (strokesRef.current.length > 100) {
        strokesRef.current.shift();
      }
    }
    
    currentStrokeRef.current = [];
    redraw(); // Final redraw to ensure smooth curves
  };

  if (!isActive) return null;

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 9997,
        pointerEvents: 'auto',
        background: 'transparent',
        cursor: 'crosshair',
        touchAction: 'none'
      }}
      onPointerDown={startDrawing}
      onPointerMove={onPointerMove}
      onPointerUp={stopDrawing}
      onPointerCancel={stopDrawing}
    />
  );
};
