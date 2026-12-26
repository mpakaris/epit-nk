'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Sheet from '@/components/mobile/Sheet';
import { useApp } from '@/context/AppContext';
import { MAX_AUDIO_SECONDS } from '@/lib/audioLimits';
import { apiFetch } from '@/lib/apiFetch';

// ─── Iron Man mask icon ───────────────────────────────────────────────────────
function IronManIcon({ size = 32, color = '#FCD34D' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* Face plate */}
      <path d="M6 9C6 6.2 8.2 4 11 4H21C23.8 4 26 6.2 26 9V19C26 23.5 22 28 16 28C10 28 6 23.5 6 19V9Z" fill="#B91C1C" />
      {/* Top forehead panel */}
      <path d="M10 4H22L23 11H9L10 4Z" fill="#991B1B" />
      {/* Left eye – angled slit */}
      <path d="M7.5 13.5L12.5 11.5V14.5L7.5 15.5Z" fill={color} />
      {/* Right eye – angled slit */}
      <path d="M24.5 13.5L19.5 11.5V14.5L24.5 15.5Z" fill={color} />
      {/* Cheek panels */}
      <path d="M6 16L9 15V20L6 20.5Z" fill="#991B1B" />
      <path d="M26 16L23 15V20L26 20.5Z" fill="#991B1B" />
      {/* Chin vent */}
      <rect x="12" y="22" width="8" height="2.5" rx="1.25" fill={color} opacity="0.5" />
    </svg>
  );
}

// ─── INTENT labels + routes ───────────────────────────────────────────────────
const INTENT_META = {
  new_survey:      { label: 'Új felmérés',          route: (_, p) => `${p}/felmeres/uj`,      action: 'Létrehozás' },
  specific_survey: { label: 'Felmérés megnyitása',  route: (id, p) => `${p}/felmeres/${id}`,  action: 'Megnyitás'  },
  new_quote:       { label: 'Új ajánlat',           route: (_, p) => `${p}/ajanlatok/uj`,     action: 'Létrehozás' },
  specific_quote:  { label: 'Ajánlat megnyitása',   route: (id, p) => `${p}/ajanlatok/${id}`, action: 'Megnyitás'  },
  new_project:     { label: 'Új projekt',           route: (_, p) => `${p}/projektek/uj`,     action: 'Létrehozás' },
  specific_project:{ label: 'Projekt megnyitása',   route: (id, p) => `${p}/projektek/${id}`, action: 'Megnyitás'  },
  nav_surveys:     { label: 'Felmérések',           route: (_, p) => `${p}/felmeres`,         action: 'Navigálás'  },
  nav_quotes:      { label: 'Ajánlatok',            route: (_, p) => `${p}/ajanlatok`,        action: 'Navigálás'  },
  nav_projects:    { label: 'Projektek',            route: (_, p) => `${p}/projektek`,        action: 'Navigálás'  },
  nav_clients:     { label: 'Ügyfelek',             route: (_, p) => `${p}/ugyfelek`,         action: 'Navigálás'  },
  nav_calendar:    { label: 'Naptár',               route: (_, p) => `${p}/naptar`,           action: 'Navigálás'  },
  nav_dashboard:   { label: 'Főoldal',              route: (_, p) => `${p}/dashboard`,        action: 'Navigálás'  },
};

// ─── Mic button with pulse animation ─────────────────────────────────────────
function MicButton({ recording, onPress, onRelease, disabled }) {
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {recording && (
        <>
          <div style={{ position: 'absolute', width: 100, height: 100, borderRadius: '50%', background: '#B91C1C', opacity: 0.15, animation: 'jarvis-pulse 1.4s ease-out infinite' }} />
          <div style={{ position: 'absolute', width: 80, height: 80, borderRadius: '50%', background: '#B91C1C', opacity: 0.2, animation: 'jarvis-pulse 1.4s ease-out infinite 0.3s' }} />
        </>
      )}
      <button
        onPointerDown={onPress}
        onPointerUp={onRelease}
        onPointerLeave={onRelease}
        disabled={disabled}
        aria-label={recording ? 'Felvétel leállítása' : 'Felvétel indítása'}
        style={{
          width: 72, height: 72, borderRadius: '50%', border: 0, cursor: disabled ? 'default' : 'pointer',
          background: recording ? '#B91C1C' : '#1A1A2E',
          boxShadow: recording
            ? '0 0 0 3px rgba(185,28,28,0.3), 0 8px 24px rgba(185,28,28,0.5)'
            : '0 4px 20px rgba(0,0,0,0.4)',
          transition: 'all 0.2s',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative', zIndex: 1,
        }}
      >
        {recording ? (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
            <rect x="6" y="6" width="12" height="12" rx="2" />
          </svg>
        ) : (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FCD34D" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/>
          </svg>
        )}
      </button>
    </div>
  );
}

// ─── Main sheet ───────────────────────────────────────────────────────────────
export default function JarvisSheet({ onClose }) {
  const router = useRouter();
  const { surveys = [], quotes = [], projects = [], isDemoMode } = useApp();
  const navPrefix = isDemoMode ? '/demo' : '';

  const [phase, setPhase]         = useState('idle');   // idle | recording | processing | result | error
  const [transcript, setTranscript] = useState('');
  const [result, setResult]       = useState(null);
  const [errorMsg, setErrorMsg]   = useState('');
  const [elapsed, setElapsed]     = useState(0);

  const mediaRef    = useRef(null);
  const chunksRef   = useRef([]);
  const timerRef    = useRef(null);
  const streamRef   = useRef(null);

  // Cleanup on unmount
  useEffect(() => () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
  }, []);

  const startRecording = async () => {
    if (phase === 'recording') return;
    setPhase('recording');
    setTranscript('');
    setResult(null);
    setErrorMsg('');
    setElapsed(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
        .find(t => MediaRecorder.isTypeSupported(t)) || '';

      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRef.current = mr;
      chunksRef.current = [];

      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => handleAudioReady(mimeType || 'audio/webm');
      mr.start(100);

      timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
    } catch (err) {
      setPhase('error');
      setErrorMsg('Mikrofon-hozzáférés megtagadva. Engedélyezd a böngészőben.');
    }
  };

  const stopRecording = () => {
    if (phase !== 'recording') return;
    clearInterval(timerRef.current);
    mediaRef.current?.stop();
    streamRef.current?.getTracks().forEach(t => t.stop());
    setPhase('processing');
  };

  // Stop on its own at the limit
  useEffect(() => {
    if (phase === 'recording' && elapsed >= MAX_AUDIO_SECONDS) stopRecording();
  }, [phase, elapsed]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAudioReady = async (mimeType) => {
    const blob = new Blob(chunksRef.current, { type: mimeType });
    if (blob.size < 1000) {
      setPhase('error');
      setErrorMsg('Túl rövid felvétel. Tartsd nyomva a gombot és beszélj.');
      return;
    }

    try {
      // 1. Transcribe
      const form = new FormData();
      form.append('audio', blob, 'recording.' + (mimeType.includes('mp4') ? 'mp4' : 'webm'));
      const tr = await apiFetch('/api/transcribe', { quiet: true, method: 'POST', body: form });
      if (!tr.ok) throw new Error((await tr.json().catch(() => ({}))).error || 'Átírás sikertelen');
      const { transcript: text } = await tr.json();
      setTranscript(text);

      // 2. Classify
      const cl = await apiFetch('/api/jarvis/classify', { quiet: true,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: text,
          surveys:  surveys.filter(d => !d.deleted_at).map(d => ({ id: d.id, title: d.title })).slice(0, 40),
          quotes:   quotes.filter(d => !d.deleted_at).map(d => ({ id: d.id, title: d.title })).slice(0, 40),
          projects: projects.filter(d => !d.deleted_at).map(d => ({ id: d.id, name: d.name })).slice(0, 40),
        }),
      });
      if (!cl.ok) throw new Error('Osztályozás sikertelen');
      const res = await cl.json();
      setResult(res);
      setPhase('result');
    } catch (err) {
      setPhase('error');
      setErrorMsg(err.message || 'Hiba történt. Próbáld újra.');
    }
  };

  const handleExecute = () => {
    if (!result) return;
    const meta = INTENT_META[result.intent];
    if (!meta) return;
    const route = meta.route(result.matched_id, navPrefix);
    onClose();
    router.push(route);
  };

  const reset = () => {
    setPhase('idle');
    setTranscript('');
    setResult(null);
    setErrorMsg('');
    setElapsed(0);
  };

  const fmtElapsed = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const meta = result ? INTENT_META[result.intent] : null;
  const isUnknown = result?.intent === 'unknown' || (!meta && result);

  return (
    <>
      <style>{`
        @keyframes jarvis-pulse {
          0%   { transform: scale(1);   opacity: 0.4; }
          100% { transform: scale(1.8); opacity: 0;   }
        }
        @keyframes jarvis-spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
      <Sheet isOpen onClose={onClose} maxHeight="85svh">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, paddingTop: 8, paddingBottom: 8 }}>

          {/* Header */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <IronManIcon size={48} />
            <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: '#0E1116' }}>
              JARVIS
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5F68' }}>
              {phase === 'idle'       && 'Tartsd nyomva a mikrofont és beszélj'}
              {phase === 'recording'  && `Hallgatlak… ${fmtElapsed(elapsed)}`}
              {phase === 'processing' && 'Feldolgozom…'}
              {phase === 'result'     && 'Megértettem'}
              {phase === 'error'      && 'Valami nem sikerült'}
            </span>
          </div>

          {/* Mic / spinner */}
          {(phase === 'idle' || phase === 'recording') && (
            <MicButton
              recording={phase === 'recording'}
              onPress={startRecording}
              onRelease={stopRecording}
              disabled={false}
            />
          )}

          {phase === 'processing' && (
            <div style={{ width: 72, height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" strokeWidth="2.5" strokeLinecap="round" style={{ animation: 'jarvis-spin 1s linear infinite' }} aria-hidden="true">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
              </svg>
            </div>
          )}

          {/* Transcript */}
          {transcript !== '' && (
            <div style={{ width: '100%', padding: '12px 16px', borderRadius: 16, background: '#F5F5F5', fontSize: 15, fontWeight: 500, color: '#0E1116', lineHeight: 1.5, fontStyle: 'italic' }}>
              &bdquo;{transcript}&rdquo;
            </div>
          )}

          {/* Result card */}
          {phase === 'result' && (
            isUnknown ? (
              <div style={{ width: '100%', padding: '14px 16px', borderRadius: 20, background: '#FFF7ED', border: '1px solid #FED7AA', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: '#92400E' }}>Nem értettem pontosan</span>
                <span style={{ fontSize: 13, fontWeight: 500, color: '#78350F' }}>
                  {result?.display_text || 'Próbáld meg pontosabban: pl. "Nyisd meg a Kovács ajánlatot" vagy "Új projekt"'}
                </span>
              </div>
            ) : (
              <div style={{ width: '100%', padding: '14px 16px', borderRadius: 20, background: '#F0FDF4', border: '1px solid #BBF7D0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16A34A', flexShrink: 0 }} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#15803D', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{meta.label}</span>
                </div>
                {result.matched_name && (
                  <span style={{ fontSize: 16, fontWeight: 700, color: '#0E1116' }}>{result.matched_name}</span>
                )}
                {result.display_text && (
                  <span style={{ fontSize: 13, fontWeight: 500, color: '#166534' }}>{result.display_text}</span>
                )}
              </div>
            )
          )}

          {/* Error message */}
          {phase === 'error' && errorMsg && (
            <div style={{ width: '100%', padding: '12px 16px', borderRadius: 16, background: '#FEF2F2', border: '1px solid #FECACA', fontSize: 14, fontWeight: 600, color: '#991B1B' }}>
              {errorMsg}
            </div>
          )}

          {/* Action buttons */}
          {phase === 'result' && !isUnknown && meta && (
            <button
              onClick={handleExecute}
              style={{ width: '100%', height: 60, border: 0, borderRadius: 30, background: '#1A1A2E', color: '#FCD34D', fontSize: 17, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
            >
              <IronManIcon size={22} color="#FCD34D" />
              {meta.action}
            </button>
          )}

          {(phase === 'result' || phase === 'error') && (
            <button
              onClick={reset}
              style={{ width: '100%', height: 56, border: 0, borderRadius: 30, background: '#EDEBE5', color: '#0E1116', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
            >
              Próbáld újra
            </button>
          )}

          {phase === 'idle' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%', opacity: 0.7 }}>
              {['Nyisd meg a Kovács ajánlatot', 'Új felmérés', 'Menj a projektekhez'].map(hint => (
                <div key={hint} style={{ padding: '8px 14px', borderRadius: 12, background: '#F5F5F5', fontSize: 13, fontWeight: 500, color: '#5A5F68', fontStyle: 'italic' }}>
                  &bdquo;{hint}&rdquo;
                </div>
              ))}
            </div>
          )}

        </div>
      </Sheet>
    </>
  );
}
