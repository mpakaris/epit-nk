-- Upgrade ElevenLabs transcription to Scribe v3 ($0.20/hour, 27% fewer errors vs v2)
-- $0.20 / 3600 seconds = $0.000055555... per second

INSERT INTO public.wa_ai_rates (provider, model, metric, cost_usd, notes)
VALUES ('elevenlabs', 'scribe_v3', 'audio_seconds', 0.0000555556, '$0.20 / hour (Scribe v3)')
ON CONFLICT (provider, model, metric) DO UPDATE
  SET cost_usd = 0.0000555556, notes = '$0.20 / hour (Scribe v3)', updated_at = NOW();

-- Also correct scribe_v2 to its actual price ($0.20/hour, was set to $0.22)
UPDATE public.wa_ai_rates
SET cost_usd = 0.0000555556, notes = '$0.20 / hour (Scribe v2)'
WHERE provider = 'elevenlabs' AND model = 'scribe_v2' AND metric = 'audio_seconds';
