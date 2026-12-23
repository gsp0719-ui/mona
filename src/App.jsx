import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Volume2, VolumeX, Music, Sparkles, Heart } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import DroneShowStage from './components/DroneShowStage';
import AsciiEyeStage from './components/AsciiEyeStage';
import BirthdayTreeStage from './components/BirthdayTreeStage';

export default function App() {
  // 'started' ensures a guaranteed user gesture so the song plays cleanly from Stage 1 -> Stage 2 -> Stage 3
  const [started, setStarted] = useState(false);
  // Stages: 'sgb' (1st) -> 'eye' (2nd) -> 'tree' (3rd / final)
  const [stage, setStage] = useState('sgb');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const userPausedRef = useRef(false);
  const audioRef = useRef(null);

  const playSongNow = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    userPausedRef.current = false;
    audio.muted = false;
    setIsMuted(false);
    audio.volume = 0.85;
    const promise = audio.play();
    if (promise && typeof promise.then === 'function') {
      promise
        .then(() => setIsPlaying(true))
        .catch(() => {});
    }
  }, []);

  const handleStartExperience = () => {
    playSongNow();
    setStage('sgb');
    setStarted(true);
  };

  // Keep song playing smoothly across stage changes if user didn't mute/pause
  useEffect(() => {
    if (!started || userPausedRef.current) return;
    const audio = audioRef.current;
    if (audio && audio.paused) {
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [stage, started]);

  const toggleMusic = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      playSongNow();
    } else {
      const nextMuted = !isMuted;
      setIsMuted(nextMuted);
      audio.muted = nextMuted;
    }
  };

  const isLightStage = started && stage === 'tree';

  return (
    <div className="relative min-h-screen text-romantic-50 selection:bg-romantic-500 selection:text-white bg-[#03040c] overflow-x-hidden w-full">
      {/* Persistent song from 3rd stage playing continuously across 1st, 2nd & 3rd stages */}
      <audio
        ref={audioRef}
        src="./Birthday%20Animation/aud.mp3"
        loop
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      {/* Initial Start Screen (unlocks browser audio so song plays from 0:00 across all 3 stages) */}
      <AnimatePresence>
        {!started && (
          <motion.div
            key="start-gate"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
            onClick={handleStartExperience}
            className="fixed inset-0 z-[70] bg-[radial-gradient(ellipse_at_50%_20%,#1e0b36_0%,#090414_55%,#03040c_100%)] flex flex-col items-center justify-center px-4 text-center cursor-pointer select-none"
          >
            {/* Ambient soft glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[520px] h-[300px] sm:h-[520px] bg-romantic-500/15 rounded-full blur-[130px] pointer-events-none" />

            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.9 }}
              className="relative z-10 flex flex-col items-center max-w-lg"
            >
              <motion.div
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-full glass-card border border-romantic-400/40 flex items-center justify-center mb-6 shadow-[0_0_35px_rgba(244,63,110,0.45)]"
              >
                <Heart className="w-8 h-8 sm:w-9 sm:h-9 text-romantic-400 fill-romantic-500" />
              </motion.div>

              <h1 className="font-serif text-3xl sm:text-5xl font-bold text-white tracking-tight mb-3">
                A Special Surprise <span className="text-romantic-400">For You.</span>
              </h1>

              <p className="text-xs sm:text-base text-romantic-200/80 font-light mb-8 px-2">
                To the best boyfriend in the world — hope your special day is as amazing as you are.
              </p>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleStartExperience();
                }}
                className="group relative inline-flex items-center justify-center gap-2.5 px-8 sm:px-11 py-4 rounded-full text-sm sm:text-lg font-semibold tracking-wide text-white bg-gradient-to-r from-romantic-500 via-roseGold to-romantic-600 hover:from-romantic-600 hover:to-roseGold shadow-[0_0_35px_rgba(244,63,110,0.6)] hover:shadow-[0_0_55px_rgba(244,63,110,0.9)] transition-all duration-300 transform hover:scale-105 active:scale-95 touch-manipulation"
              >
                <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200 group-hover:rotate-45 transition-transform duration-300" />
                <span>Click Me Bharat(BABY)</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Floating Music Control */}
      {started && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={toggleMusic}
          className={`fixed top-14 right-3.5 sm:top-auto sm:bottom-6 sm:right-6 z-[60] inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-[10px] sm:text-xs font-medium tracking-wider uppercase transition-all duration-300 shadow-lg active:scale-95 touch-manipulation ${
            isLightStage
              ? 'bg-white/90 text-romantic-800 border border-romantic-200 hover:bg-white'
              : 'glass-card text-white/85 border border-white/15 hover:border-romantic-400/50 hover:text-white'
          }`}
          title={isPlaying ? (isMuted ? 'Unmute song' : 'Mute song') : 'Play song'}
          aria-label={isPlaying ? (isMuted ? 'Unmute song' : 'Mute song') : 'Play song'}
        >
          {!isPlaying ? (
            <>
              <Music className="w-3.5 h-3.5 text-romantic-400 animate-pulse" />
              <span>Play Song</span>
            </>
          ) : isMuted ? (
            <>
              <VolumeX className="w-3.5 h-3.5 text-romantic-400" />
              <span className="hidden sm:inline">Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 text-romantic-400 animate-pulse" />
              <span className="hidden sm:inline">Music On</span>
            </>
          )}
        </button>
      )}

      {/* 1st Stage: SGB Night-Sky Drone Light Show */}
      {started && stage === 'sgb' && (
        <DroneShowStage
          onEnterNext={() => setStage('eye')}
          onSkip={() => setStage('tree')}
        />
      )}

      {/* 2nd Stage: Animated ASCII Eye */}
      {started && stage === 'eye' && (
        <AsciiEyeStage
          onEnterNext={() => setStage('tree')}
          onPrev={() => setStage('sgb')}
        />
      )}

      {/* 3rd Stage: Birthday Animation (Blooming Love Tree) */}
      {started && stage === 'tree' && (
        <BirthdayTreeStage
          onPrev={() => setStage('eye')}
          onJumpToSgb={() => setStage('sgb')}
        />
      )}
    </div>
  );
}
