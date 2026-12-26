'use client';

import { useCallback, useRef } from 'react';

/** Draws the live waveform of a microphone stream onto `canvasRef`. */
export function useAudioVisualiser() {
  // Waveform visualiser
  const canvasRef   = useRef(null);
  const analyserRef = useRef(null);
  const animRef     = useRef(null);
  const audioCtxRef = useRef(null);

  const stopVisualiser = useCallback(() => {
    cancelAnimationFrame(animRef.current);
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    analyserRef.current = null;
    audioCtxRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'var(--border-subtle)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, canvas.height / 2);
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();
    }
  }, []);

  const startVisualiser = useCallback((stream) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtxRef.current = new AC();
      const source = audioCtxRef.current.createMediaStreamSource(stream);
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      analyserRef.current = analyser;

      const bufLen = analyser.frequencyBinCount;
      const data   = new Uint8Array(bufLen);

      const draw = () => {
        animRef.current = requestAnimationFrame(draw);
        const canvas = canvasRef.current;
        if (!canvas) return;
        analyser.getByteTimeDomainData(data);

        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        ctx.clearRect(0, 0, W, H);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();

        const step = W / (bufLen - 1);
        for (let i = 0; i < bufLen; i++) {
          const y = ((data[i] / 128) - 1) * (H * 0.45) + H / 2;
          i === 0 ? ctx.moveTo(0, y) : ctx.lineTo(i * step, y);
        }
        ctx.stroke();
      };
      draw();
    } catch {
      // Visualiser unavailable — recording still works
    }
  }, []);

  return { canvasRef, startVisualiser, stopVisualiser };
}
