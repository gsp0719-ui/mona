import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Eye, ArrowRight, ArrowLeft } from 'lucide-react';

export default function AsciiEyeStage({ onEnterNext, onPrev }) {
  const [countdown, setCountdown] = useState(19);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    if (countdown <= 0) {
      handleProceed();
      return;
    }

    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [countdown]);

  const handleProceed = () => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setTimeout(() => {
      onEnterNext();
    }, 800);
  };

  const handleSkip = () => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setTimeout(() => {
      onEnterNext();
    }, 400);
  };

  return (
    <AnimatePresence>
      {!isTransitioning && (
        <motion.div
          key="ascii-eye-container"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 0.8, ease: 'easeInOut' }}
          className="fixed inset-0 z-50 bg-[#010203] flex flex-col justify-between overflow-hidden w-full h-full"
        >
          {/* Fullscreen iframe embedding the procedural Animated ASCII Eye */}
          <iframe
            src="./Animated Ascii Eye/index.html"
            title="1st: Animated ASCII Eye"
            className="w-full h-full border-none absolute inset-0 z-10"
            allow="accelerometer; autoplay; encrypted-media; gyroscope"
          />

          {/* Top Subtle Status Bar */}
          <div className="relative z-20 pt-4 sm:pt-6 px-3.5 sm:px-6 flex justify-between items-center pointer-events-none w-full max-w-full">
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full glass-card border border-white/10 text-white/80 text-[10px] sm:text-xs tracking-wider uppercase">
              <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-romantic-400 animate-pulse" />
              <span>2nd • Cosmic Eye</span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
              {onPrev && (
                <button
                  onClick={onPrev}
                  className="text-[10px] sm:text-xs text-white/60 hover:text-white transition-colors uppercase tracking-wider flex items-center gap-1 glass-card px-2.5 sm:px-3 py-1.5 rounded-full border border-white/10 hover:border-white/30 touch-manipulation active:scale-95"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span className="hidden sm:inline">Back</span>
                </button>
              )}

              <button
                onClick={handleSkip}
                className="text-[10px] sm:text-xs text-white/60 hover:text-white transition-colors uppercase tracking-wider flex items-center gap-1 glass-card px-2.5 sm:px-3 py-1.5 rounded-full border border-white/10 hover:border-white/30 touch-manipulation active:scale-95"
              >
                <span>Skip</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Bottom Glassmorphic Transition Controller */}
          <div className="relative z-20 pb-8 sm:pb-10 px-3 sm:px-4 flex flex-col items-center text-center w-full">
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.8, duration: 0.8 }}
              className="flex flex-col items-center gap-2.5 sm:gap-3 w-full max-w-md"
            >
              <button
                onClick={handleProceed}
                className="group relative inline-flex items-center justify-center gap-2 sm:gap-3 px-5 sm:px-11 py-3.5 sm:py-4 rounded-full text-xs sm:text-lg font-semibold tracking-wide text-white bg-gradient-to-r from-romantic-500 via-roseGold to-romantic-600 hover:from-romantic-600 hover:to-roseGold shadow-[0_0_35px_rgba(244,63,110,0.6)] hover:shadow-[0_0_55px_rgba(244,63,110,0.9)] transition-all duration-300 transform hover:scale-105 active:scale-95 touch-manipulation max-w-[calc(100vw-28px)]"
              >
                <span className="absolute inset-0 rounded-full overflow-hidden">
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
                </span>

                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200 group-hover:rotate-45 transition-transform duration-300 flex-shrink-0" />
                <span className="truncate">Next: Blooming Love Tree ❤️</span>
              </button>

              <span className="text-[11px] sm:text-xs text-white/60 tracking-wider px-2">
                Advancing to 3rd Stage in <span className="font-semibold text-romantic-300">{countdown}s</span> (or tap to proceed)
              </span>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
