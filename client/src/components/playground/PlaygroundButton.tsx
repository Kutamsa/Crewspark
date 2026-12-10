"use client";

import React, { useState, useEffect, useRef } from 'react';
import { usePlayground } from '@/providers/PlaygroundProvider';
import { Palette } from 'lucide-react';
import { motion, AnimatePresence, useAnimation } from 'framer-motion';

const STORAGE_KEY = 'playground-dock-y';

export const PlaygroundButton: React.FC = () => {
  const { isActive, setIsActive } = usePlayground();
  const [isHovered, setIsHovered] = useState(false);
  const [startY, setStartY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [y, setY] = useState<number>(0); // Percentage or pixel value
  const [isMobile, setIsMobile] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const controls = useAnimation();
  const dragStartPos = useRef({ y: 0 });
  const hasDragged = useRef(false);

  // Hide when any modal/popup opens (detected via body overflow:hidden, the
  // universal convention used by every modal in this codebase).
  useEffect(() => {
    const checkBodyOverflow = () => {
      const overflow = document.body.style.overflow;
      setIsModalOpen(overflow === 'hidden');
    };

    // Observe style attribute changes on body
    const observer = new MutationObserver(checkBodyOverflow);
    observer.observe(document.body, { attributes: true, attributeFilter: ['style'] });

    // Initial check
    checkBodyOverflow();

    return () => observer.disconnect();
  }, []);

  // Load position and initial states
  useEffect(() => {
    const savedY = localStorage.getItem(STORAGE_KEY);
    if (savedY) {
      setY(parseFloat(savedY));
    } else {
      setY(window.innerHeight * 0.6); // Default 60%
    }

    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);

    const handleKeyDown = (e: KeyboardEvent) => {
      // Use Alt + P for shortcut to prevent accidental triggers while typing
      if (e.altKey && e.key.toLowerCase() === 'p' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        setIsActive(!isActive);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isActive, setIsActive]);

  // Periodic animations for attention (bounce/glow)
  useEffect(() => {
    if (isActive || isModalOpen) return;

    const interval = setInterval(() => {
      if (!isHovered && !isDragging) {
        controls.start({
          x: [0, -4, 0],
          transition: { duration: 0.5, times: [0, 0.5, 1] }
        });
      }
    }, 8000);

    return () => clearInterval(interval);
  }, [isHovered, isDragging, isActive, isModalOpen, controls]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    setStartY(e.clientY - y);
    dragStartPos.current = { y: e.clientY };
    hasDragged.current = false;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;

    const threshold = isMobile ? 12 : 5;
    if (Math.abs(e.clientY - dragStartPos.current.y) > threshold) {
      hasDragged.current = true;
    }

    let nextY = e.clientY - startY;

    // Constraints
    const margin = 60;
    nextY = Math.max(margin, Math.min(window.innerHeight - margin, nextY));

    setY(nextY);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    localStorage.setItem(STORAGE_KEY, y.toString());
  };

  // Base positioning logic
  const commonStyle = {
    top: y,
    right: isActive ? (isMobile ? '12px' : '20px') : (isHovered || isDragging ? '10px' : (isMobile ? '-14px' : '-20px')),
    transform: 'translateY(-50%)',
  };

  // Return null to hide the button visually, keeping keyboard shortcut Alt+P active
  return null;

  return (
    <motion.div
      ref={containerRef}
      initial={false}
      animate={{
        ...commonStyle,
        scale: isActive ? (isMobile ? 1.2 : 1.5) : (isHovered ? (isMobile ? 1.2 : 1.5) : 1),
      }}
      transition={isDragging ? { duration: 0 } : {
        type: 'spring',
        stiffness: 400,
        damping: 30,
        right: { duration: 0.2 },
        scale: { duration: 0.2 }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`fixed z-[9998] cursor-pointer active:cursor-grabbing select-none touch-none`}
    >
      <motion.button
        animate={controls}
        suppressHydrationWarning={true}
        onClick={(e) => {
          if (hasDragged.current) {
            hasDragged.current = false;
            return;
          }
          setIsActive(!isActive);
        }}
        className={`relative group flex items-center justify-center rounded-full overflow-visible cursor-pointer 
          shadow-[0_4px_30px_rgba(0,0,0,0.1)] 
          border border-white/50 dark:border-white/20 
          bg-white/40 dark:bg-white/10 
          backdrop-blur-md 
          transition-colors duration-300
          ${isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-200'}`}
        style={{
          width: isMobile ? (isActive ? '44px' : '40px') : (isActive ? '56px' : '52px'),
          height: isMobile ? (isActive ? '44px' : '40px') : (isActive ? '56px' : '52px'),
          WebkitBackdropFilter: 'blur(12px)',
        }}
      >
        <Palette
          size={isMobile ? (isActive ? 20 : 18) : (isActive ? 26 : 24)}
          className={`${isActive ? "animate-pulse" : "group-hover:rotate-12 transition-transform"}`}
        />

        {/* Tooltip */}
        <AnimatePresence>
          {isHovered && !isDragging && !isActive && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="absolute right-full mr-3 px-3 py-1.5 bg-slate-900/90 text-white text-xs font-bold rounded-lg whitespace-nowrap pointer-events-none flex items-center gap-3"
            >
              <span className="tracking-tight">Open Playground</span>
              <kbd className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 border border-white/10 text-[10px] font-mono opacity-80 backdrop-blur-sm">
                Alt + P
              </kbd>
              <div className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 bg-slate-900/90 rotate-45" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Idle Glow */}
        {!isActive && !isHovered && (
          <motion.div
            animate={{
              opacity: [0, 0.5, 0],
              scale: [1, 1.2, 1],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              repeatDelay: 8
            }}
            className="absolute inset-0 rounded-2xl bg-blue-400/20 blur-md -z-10"
          />
        )}
      </motion.button>
    </motion.div>
  );
};
