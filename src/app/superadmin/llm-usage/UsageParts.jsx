'use client';

import Modal from '@/components/Modal';
import { fmtTs, fmtTokens, PROVIDER_COLOR, SOURCE_COLOR } from './usageFormat';

export function Badge({ label, colors }) {
  return (
    <span style={{ display: 'inline-block', padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700, background: colors.bg, color: colors.color, whiteSpace: 'nowrap' }}>
      {label}
    </span>
  );
}

export function DetailModal({ row, onClose }) {
  if (!row) return null;
  const user = row.profile;
  const cost = row.cost_usd_micro ? (row.cost_usd_micro / 1_000_000).toFixed(6) : null;

  return (
    <Modal isOpen={true} onClose={onClose} title="LLM Call Details" maxWidth="860px">
      {/* Overview */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
        <Field label="User"        value={user ? `${user.display_name || '—'} (${user.email || '—'})` : row.user_id || '–'} />
        <Field label="Timestamp"   value={fmtTs(row.created_at)} />
        <Field label="Source"      value={<Badge label={row.source || 'whatsapp'} colors={SOURCE_COLOR[row.source] || SOURCE_COLOR.web} />} />
        <Field label="Call type"   value={row.call_type} mono />
        <Field label="Provider"    value={<Badge label={row.provider} colors={PROVIDER_COLOR[row.provider] || PROVIDER_COLOR.openai} />} />
        <Field label="Model"       value={row.model || '–'} mono />
        <Field label="Entity type" value={row.entity_type || '–'} mono />
        <Field label="Entity ID"   value={row.entity_id   || '–'} mono />
        <Field label="Session ID"  value={row.session_id  || '–'} mono />
        <Field label="Phone / WA"  value={row.phone_number || '–'} />
      </section>

      {/* Tokens & Cost */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem' }}>
        <Stat label="Tokens in"    value={fmtTokens(row.tokens_in)} />
        <Stat label="Tokens out"   value={fmtTokens(row.tokens_out)} />
        <Stat label="Total tokens" value={fmtTokens(row.tokens_total)} />
        <Stat label="Cost"         value={cost ? `$${cost}` : (row.audio_seconds ? `${Number(row.audio_seconds).toFixed(2)}s audio` : '–')} accent />
      </section>

      {/* Prompt */}
      {row.prompt_text && (
        <section style={{ marginBottom: '0.75rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>Prompt sent to AI</div>
          <pre style={{ background: '#F8F7F5', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem', fontSize: '0.78rem', lineHeight: 1.6, maxHeight: 300, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, fontFamily: 'monospace' }}>
            {row.prompt_text}
          </pre>
        </section>
      )}

      {/* Response */}
      {row.response_text && (
        <section>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>Response from AI</div>
          <pre style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 'var(--radius-md)', padding: '0.85rem', fontSize: '0.78rem', lineHeight: 1.6, maxHeight: 300, overflowY: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, fontFamily: 'monospace' }}>
            {row.response_text}
          </pre>
        </section>
      )}

      {!row.prompt_text && !row.response_text && (
        <p style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.875rem' }}>No prompt / response text recorded (WhatsApp call or pre-migration row).</p>
      )}
    </Modal>
  );
}

export function Field({ label, value, mono }) {
  return (
    <div>
      <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>{label}</div>
      <div style={{ fontSize: '0.875rem', fontWeight: 500, fontFamily: mono ? 'monospace' : undefined, color: 'var(--text-primary)', wordBreak: 'break-all' }}>{value || '–'}</div>
    </div>
  );
}

export function Stat({ label, value, accent }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: '1.1rem', fontWeight: 700, color: accent ? 'var(--accent)' : 'var(--text-primary)' }}>{value}</div>
      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>{label}</div>
    </div>
  );
}
