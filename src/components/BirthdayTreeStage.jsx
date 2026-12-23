import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, ArrowLeft, RotateCcw, Eye, Stars, Sparkles } from 'lucide-react';

export default function BirthdayTreeStage({ onPrev, onJumpToSgb }) {
  const [scale, setScale] = useState(1);
  const [bloomStarted, setBloomStarted] = useState(false);
  const iframeRef = useRef(null);

  // Responsive scaling so the 1100x680 canvas fits mobile, tablet & desktop viewports proportionally
  useEffect(() => {
    const updateScale = () => {
      const availWidth = window.innerWidth;
      const availHeight = window.innerHeight;
      const scaleX = (availWidth - 16) / 1100;
      const scaleY = (availHeight - 130) / 680;
      const targetScale = Math.min(scaleX, scaleY, 1);
      setScale(Math.max(targetScale, 0.25));
    };

    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.data === 'tree-bloom-started') {
        setBloomStarted(true);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const triggerBloom = () => {
    setBloomStarted(true);
    try {
      iframeRef.current?.contentWindow?.postMessage('start-tree-bloom', '*');
    } catch {
      // ignore
    }
  };

  const scaledW = Math.round(1100 * scale);
  const scaledH = Math.round(680 * scale);

  return (
    <AnimatePresence>
      <motion.div
        key="tree-stage-container"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.8, ease: 'easeInOut' }}
        className="fixed inset-0 z-50 bg-[#ffe] flex flex-col items-center justify-between overflow-hidden w-full h-full"
      >
        {/* Top Stage Bar */}
        <div className="w-full z-30 pt-3 sm:pt-4 px-3 sm:px-5 flex justify-between items-center pointer-events-none max-w-full">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 backdrop-blur-md border border-romantic-200 text-romantic-800 text-[11px] sm:text-xs tracking-wider uppercase font-medium shadow-sm">
            <Heart className="w-3 h-3 text-romantic-500 fill-romantic-500" />
            <span>3rd • <span className="hidden sm:inline">Blooming </span>Love Tree</span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            {onJumpToSgb && (
              <button
                onClick={onJumpToSgb}
                className="text-[10px] sm:text-xs text-stone-600 hover:text-stone-900 transition-colors uppercase tracking-wider flex items-center gap-1 bg-white/85 backdrop-blur-md px-2.5 sm:px-3 py-1.5 rounded-full border border-stone-200 shadow-sm active:scale-95 touch-manipulation"
                title="Replay from 1st Stage (SGB)"
              >
                <Stars className="w-3 h-3 text-amber-500" />
                <span>1. SGB</span>
              </button>
            )}

            {onPrev && (
              <button
                onClick={onPrev}
                className="text-[10px] sm:text-xs text-stone-600 hover:text-stone-900 transition-colors uppercase tracking-wider flex items-center gap-1 bg-white/85 backdrop-blur-md px-2.5 sm:px-3 py-1.5 rounded-full border border-stone-200 shadow-sm active:scale-95 touch-manipulation"
                title="Back to 2nd Stage (Animated ASCII Eye)"
              >
                <ArrowLeft className="w-3 h-3" />
                <Eye className="w-3 h-3 text-romantic-500 sm:hidden" />
                <span className="hidden sm:inline">2. Eye</span>
              </button>
            )}
          </div>
        </div>

        {/* Centered Scaled Iframe for Love Tree Animation (fixed outer scaled dimensions prevent flexbox shrinking on mobile) */}
        <div className="relative flex-1 w-full flex items-center justify-center overflow-hidden px-2">
          <div
            style={{
              width: `${scaledW}px`,
              height: `${scaledH}px`,
            }}
            className="relative flex-shrink-0 rounded-2xl overflow-hidden bg-[#ffe] shadow-[0_12px_40px_rgba(183,110,121,0.18)] border border-romantic-200/60"
          >
            <div
              style={{
                width: '1100px',
                height: '680px',
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
              className="absolute top-0 left-0"
            >
              <iframe
                ref={iframeRef}
                src="./Birthday%20Animation/index.html"
                title="Birthday Blooming Love Tree Animation"
                className="w-[1100px] h-[680px] border-none block"
                allow="autoplay"
              />
            </div>
          </div>
        </div>

        {/* Bottom Subtle Hint, Tap-to-Bloom Helper & Replay */}
        <div className="w-full z-30 pb-4 sm:pb-5 px-3 sm:px-4 flex flex-col items-center text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {!bloomStarted ? (
              <button
                onClick={triggerBloom}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-gradient-to-r from-romantic-500 to-roseGold shadow-md hover:scale-105 active:scale-95 transition-all touch-manipulation"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tap Heart or Click Here to Bloom ❤️</span>
              </button>
            ) : (
              <span className="text-[11px] sm:text-xs text-stone-600 font-medium">
                Blooming with love for Bharat(BABY) ❤️
              </span>
            )}

            {onJumpToSgb && (
              <button
                onClick={onJumpToSgb}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] sm:text-xs font-medium text-romantic-700 hover:text-romantic-900 bg-white/90 border border-romantic-200 shadow-sm hover:scale-105 active:scale-95 transition-all touch-manipulation"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Replay All</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
