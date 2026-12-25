import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Loader2,
  Mic,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { API_BASE_URL, apiPost } from '../../services/apiClient';

export interface CustomDramaSettingsDto {
  geminiConfigured: boolean;
  geminiKeyMasked: string | null;
  geminiModel: string;
  groqConfigured: boolean;
  groqKeyMasked: string | null;
  groqModel: string;
  azureSpeechConfigured: boolean;
  azureSpeechKeyMasked: string | null;
  azureSpeechRegion: string;
  asrMode: 'gemini-audio' | 'local-faster-whisper' | 'cloud-groq';
  allowCloudUpload: boolean;
  defaultVoice: 'auto-gender' | 'km-KH-PisethNeural' | 'km-KH-SreymomNeural';
  ttsRatePercent: number;
  ttsPitchHz: number;
  backingMode: 'sfx_vocal_cut' | 'soft_bgm' | 'muted';
  backingVolumePct: number;
  renderStyle: 'clean' | 'cinematic' | 'vivid' | 'warm_drama' | 'cool_noir';
  chineseRemoveMode: 'off' | 'blur' | 'delogo' | 'crop' | 'bar';
  chineseRemoveBottomPct: number;
  chineseRemoveTopPct: number;
  defaultResolution: '720p' | '1080p' | '4k';
  encoderChoice: 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf';
}

interface AiSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (settings: CustomDramaSettingsDto) => void;
}

type SettingsTab = 'keys' | 'asr' | 'voice' | 'video';

const GEMINI_MODEL_PRESETS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
];

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  open,
  onClose,
  onSaved,
}) => {
  const [tab, setTab] = useState<SettingsTab>('keys');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('');

  const [serverState, setServerState] = useState<CustomDramaSettingsDto | null>(null);

  // Secret inputs (always blank until user types a new key)
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [geminiModel, setGeminiModel] = useState('gemini-3.5-flash-lite');

  const [groqApiKey, setGroqApiKey] = useState('');
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [groqModel, setGroqModel] = useState('whisper-large-v3-turbo');

  const [azureKey, setAzureKey] = useState('');
  const [showAzureKey, setShowAzureKey] = useState(false);
  const [azureRegion, setAzureRegion] = useState('southeastasia');

  // Custom workflow preferences
  const [asrMode, setAsrMode] = useState<'gemini-audio' | 'local-faster-whisper' | 'cloud-groq'>('gemini-audio');
  const [allowCloudUpload, setAllowCloudUpload] = useState(true);
  const [defaultVoice, setDefaultVoice] = useState<'auto-gender' | 'km-KH-PisethNeural' | 'km-KH-SreymomNeural'>('auto-gender');
  const [ttsRatePercent, setTtsRatePercent] = useState(0);
  const [ttsPitchHz, setTtsPitchHz] = useState(0);
  const [backingMode, setBackingMode] = useState<'sfx_vocal_cut' | 'soft_bgm' | 'muted'>('sfx_vocal_cut');
  const [backingVolumePct, setBackingVolumePct] = useState(35);
  const [renderStyle, setRenderStyle] = useState<'clean' | 'cinematic' | 'vivid' | 'warm_drama' | 'cool_noir'>('clean');
  const [chineseRemoveMode, setChineseRemoveMode] = useState<'off' | 'blur' | 'delogo' | 'crop' | 'bar'>('off');
  const [chineseRemoveBottomPct, setChineseRemoveBottomPct] = useState(16);
  const [chineseRemoveTopPct, setChineseRemoveTopPct] = useState(0);
  const [defaultResolution, setDefaultResolution] = useState<'720p' | '1080p' | '4k'>('720p');
  const [encoderChoice, setEncoderChoice] = useState<'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf'>('libx264');

  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [isTestingAll, setIsTestingAll] = useState(false);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; text: string }>>({});
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    const loadSettings = async () => {
      setLoading(true);
      setErrorMsg('');
      setStatusMsg('');
      try {
        const res = await fetch(`${API_BASE_URL}/api/drama/settings`);
        const json = (await res.json()) as { data?: CustomDramaSettingsDto };
        if (mounted && json.data) {
          const d = json.data;
          setServerState(d);
          setGeminiModel(d.geminiModel);
          setGroqModel(d.groqModel);
          setAzureRegion(d.azureSpeechRegion);
          setAsrMode(d.asrMode);
          setAllowCloudUpload(d.allowCloudUpload);
          setDefaultVoice(d.defaultVoice);
          setTtsRatePercent(d.ttsRatePercent);
          setTtsPitchHz(d.ttsPitchHz);
          setBackingMode(d.backingMode);
          setBackingVolumePct(d.backingVolumePct);
          setRenderStyle(d.renderStyle);
          setChineseRemoveMode(d.chineseRemoveMode);
          setChineseRemoveBottomPct(d.chineseRemoveBottomPct);
          setChineseRemoveTopPct(d.chineseRemoveTopPct);
          setDefaultResolution(d.defaultResolution);
          setEncoderChoice(d.encoderChoice);
          setGeminiApiKey('');
          setGroqApiKey('');
          setAzureKey('');
        }
      } catch {
        if (mounted) setErrorMsg('Could not load backend settings.');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void loadSettings();
    return () => {
      mounted = false;
    };
  }, [open]);

  if (!open) return null;

  const handleTestProvider = async (provider: 'gemini' | 'groq' | 'azure' | 'edge-tts') => {
    setTestingProvider(provider);
    setErrorMsg('');
    try {
      const res = await apiPost<{
        data: { ok: boolean; provider: string; model: string; latencyMs: number; message: string };
      }>('/api/drama/test-provider', {
        provider,
        ...(provider === 'gemini' && geminiApiKey.trim() ? { apiKey: geminiApiKey.trim() } : {}),
        ...(provider === 'gemini' ? { model: geminiModel.trim() } : {}),
        ...(provider === 'groq' && groqApiKey.trim() ? { apiKey: groqApiKey.trim() } : {}),
        ...(provider === 'groq' ? { model: groqModel.trim() } : {}),
        ...(provider === 'azure' && azureKey.trim() ? { apiKey: azureKey.trim() } : {}),
        ...(provider === 'azure' ? { region: azureRegion.trim() } : {}),
      });
      setTestResults((prev) => ({
        ...prev,
        [provider]: { ok: true, text: res.data?.message || 'Connected!' },
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          text: err instanceof Error ? err.message : 'Connection failed.',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const handleTestAllProviders = async () => {
    setIsTestingAll(true);
    const list: Array<'gemini' | 'groq' | 'azure' | 'edge-tts'> = ['gemini', 'edge-tts'];
    if (serverState?.groqConfigured || groqApiKey.trim()) list.push('groq');
    if (serverState?.azureSpeechConfigured || azureKey.trim()) list.push('azure');
    await Promise.all(list.map((p) => handleTestProvider(p)));
    setIsTestingAll(false);
  };

  const handlePreviewKhmerVoice = async () => {
    setIsPreviewingVoice(true);
    setErrorMsg('');
    try {
      const voiceToTest =
        defaultVoice === 'km-KH-SreymomNeural' ? 'km-KH-SreymomNeural' : 'km-KH-PisethNeural';
      const rateStr = `${ttsRatePercent >= 0 ? '+' : ''}${ttsRatePercent}%`;
      const pitchStr = `${ttsPitchHz >= 0 ? '+' : ''}${ttsPitchHz}Hz`;
      const res = await apiPost<{ data: { audioUrl: string } }>('/api/drama/tts', {
        text: 'សួស្ដី អ្នកទាំងអស់គ្នា នេះជាការសាកល្បងសំឡេងខ្មែរសម្រាប់ការសម្រាយរឿង និងបញ្ចូលសំឡេង។',
        voice: voiceToTest,
        rate: rateStr,
        pitch: pitchStr,
      });
      if (res.data?.audioUrl && previewAudioRef.current) {
        previewAudioRef.current.src = `${API_BASE_URL}${res.data.audioUrl}`;
        void previewAudioRef.current.play().catch(() => {});
        setStatusMsg(
          `Playing ${voiceToTest.includes('Sreymom') ? '♀ Sreymom' : '♂ Piseth'} (${rateStr} · ${pitchStr})`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Voice preview failed.');
    } finally {
      setIsPreviewingVoice(false);
    }
  };

  const handleClearKey = async (which: 'clearGeminiKey' | 'clearGroqKey' | 'clearAzureKey') => {
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await apiPost<{ data: CustomDramaSettingsDto }>('/api/drama/settings', {
        [which]: true,
      });
      if (res.data) {
        setServerState(res.data);
        onSaved(res.data);
        setStatusMsg('API key removed from backend/.env.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear API key.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiPost<{ data: CustomDramaSettingsDto }>('/api/drama/settings', {
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        geminiModel: geminiModel.trim() || 'gemini-3.5-flash-lite',
        ...(groqApiKey.trim() ? { groqApiKey: groqApiKey.trim() } : {}),
        groqModel: groqModel.trim() || 'whisper-large-v3-turbo',
        ...(azureKey.trim() ? { azureSpeechKey: azureKey.trim() } : {}),
        azureSpeechRegion: azureRegion.trim() || 'southeastasia',
        asrMode,
        allowCloudUpload,
        defaultVoice,
        ttsRatePercent,
        ttsPitchHz,
        backingMode,
        backingVolumePct,
        renderStyle,
        chineseRemoveMode,
        chineseRemoveBottomPct,
        chineseRemoveTopPct,
        defaultResolution,
        encoderChoice,
      });
      if (res.data) {
        setServerState(res.data);
        setGeminiApiKey('');
        setGroqApiKey('');
        setAzureKey('');
        setStatusMsg('All custom AI & Studio settings saved!');
        onSaved(res.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setGeminiModel('gemini-3.5-flash-lite');
    setGroqModel('whisper-large-v3-turbo');
    setAsrMode('gemini-audio');
    setAllowCloudUpload(true);
    setDefaultVoice('auto-gender');
    setTtsRatePercent(0);
    setTtsPitchHz(0);
    setBackingMode('sfx_vocal_cut');
    setBackingVolumePct(35);
    setRenderStyle('clean');
    setChineseRemoveMode('off');
    setChineseRemoveBottomPct(16);
    setChineseRemoveTopPct(0);
    setDefaultResolution('720p');
    setEncoderChoice('libx264');
    setStatusMsg('Defaults restored (click Save Settings to apply).');
  };

  const fieldBoxStyle: React.CSSProperties = {
    padding: 12,
    borderRadius: 10,
    background: '#0B101C',
    border: '1px solid rgba(255,255,255,0.08)',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    height: 34,
    borderRadius: 7,
    background: '#0C0E12',
    border: '1px solid rgba(255,255,255,0.12)',
    color: '#F3F4F6',
    padding: '0 10px',
    fontSize: 12,
    fontFamily: 'var(--mono)',
    outline: 'none',
  };

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 120 }}
      onClick={onClose}
    >
      <div
        className="modal-card sd-settings-modal"
        style={{
          width: 660,
          maxWidth: '95vw',
          maxHeight: '90vh',
          padding: 0,
          gap: 0,
          background: '#0D1320',
          border: '1px solid rgba(154,242,193,0.18)',
          borderRadius: 14,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <audio ref={previewAudioRef} hidden />
        {/* Modal Header */}
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#090E19',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <span className="sd-brand-mark" style={{ width: 24, height: 24, fontSize: 12 }}>
              <Sparkles size={13} />
            </span>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14.5, color: '#F3F4F6' }}>
                AI Settings &amp; Custom Configuration
              </div>
              <div style={{ fontSize: 11, color: '#9CA3AF' }}>
                API Keys, Models, Speech Recognition, Khmer Voices &amp; Render Defaults
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Clean 4-Tab Bar */}
        <div
          className="sd-settings-tabs"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '0 14px',
            background: '#090E19',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          {([
            { id: 'keys', label: 'API Keys', icon: <KeyRound size={12} /> },
            { id: 'asr', label: 'Speech & AI', icon: <Cpu size={12} /> },
            { id: 'voice', label: 'Voice & Audio', icon: <Volume2 size={12} /> },
            { id: 'video', label: 'Video & Export', icon: <Film size={12} /> },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              className={`sd-tab-btn${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {loading ? (
            <div style={{ padding: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#9CA3AF' }}>
              <Loader2 size={16} className="spin" color="#9AF2C1" /> Loading settings…
            </div>
          ) : (
            <>
              {/* TAB 1: API KEYS & MODELS */}
              {tab === 'keys' && (
                <>
                  {/* Live Provider Health Bar + 1-Click Test All */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '8px 12px',
                      borderRadius: 9,
                      background: 'rgba(154, 242, 193, 0.06)',
                      border: '1px solid rgba(154, 242, 193, 0.2)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', fontSize: 10.5, fontFamily: 'var(--mono)' }}>
                      <span style={{ color: serverState?.geminiConfigured ? '#9AF2C1' : '#FCD34D', fontWeight: 700 }}>
                        ● Gemini {serverState?.geminiConfigured ? 'Ready' : 'Off'}
                      </span>
                      <span style={{ color: '#475569' }}>|</span>
                      <span style={{ color: serverState?.groqConfigured ? '#9AF2C1' : '#94A3B8' }}>
                        ● Groq {serverState?.groqConfigured ? 'Ready' : 'Opt'}
                      </span>
                      <span style={{ color: '#475569' }}>|</span>
                      <span style={{ color: '#9AF2C1' }}>● Edge-TTS Ready</span>
                    </div>
                    <button
                      type="button"
                      className="sd-action-btn"
                      style={{ height: 25, fontSize: 10.5 }}
                      disabled={isTestingAll}
                      onClick={() => void handleTestAllProviders()}
                    >
                      {isTestingAll ? <Loader2 size={11} className="spin" /> : <RefreshCw size={11} color="#9AF2C1" />}
                      Test All
                    </button>
                  </div>

                  {/* Google Gemini API Key */}
                  <div style={fieldBoxStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                          Google Gemini API Key (Translation · ASR · Recap · Vision)
                        </span>
                        <a
                          href="https://aistudio.google.com/apikey"
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 10.5, color: '#9AF2C1', display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}
                        >
                          Get Key <ExternalLink size={10} />
                        </a>
                      </div>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontFamily: 'var(--mono)',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 5,
                          background: serverState?.geminiConfigured
                            ? 'rgba(154,242,193,0.14)'
                            : 'rgba(245,158,11,0.14)',
                          color: serverState?.geminiConfigured ? '#8DE9B8' : '#FCD34D',
                        }}
                      >
                        {serverState?.geminiConfigured
                          ? `Saved (${serverState.geminiKeyMasked})`
                          : 'Not Set'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <div style={{ position: 'relative', flex: 1 }}>
                        <input
                          type={showGeminiKey ? 'text' : 'password'}
                          value={geminiApiKey}
                          onChange={(e) => setGeminiApiKey(e.target.value)}
                          placeholder={
                            serverState?.geminiConfigured
                              ? 'Enter new Gemini API key to replace saved key…'
                              : 'Paste Gemini API key (from Google AI Studio)…'
                          }
                          style={{ ...inputStyle, paddingRight: 34 }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowGeminiKey((v) => !v)}
                          style={{
                            position: 'absolute',
                            right: 6,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'transparent',
                            border: 'none',
                            color: '#9CA3AF',
                            cursor: 'pointer',
                          }}
                          title={showGeminiKey ? 'Hide key' : 'Show key'}
                        >
                          {showGeminiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="sd-action-btn"
                        style={{ height: 34 }}
                        disabled={testingProvider === 'gemini'}
                        onClick={() => void handleTestProvider('gemini')}
                      >
                        {testingProvider === 'gemini' ? <Loader2 size={12} className="spin" /> : <CheckCircle2 size={12} color="#9AF2C1" />}
                        Test
                      </button>
                      {serverState?.geminiConfigured && (
                        <button
                          type="button"
                          className="sd-action-btn"
                          style={{ height: 34, color: '#FCA5A5' }}
                          disabled={saving}
                          onClick={() => void handleClearKey('clearGeminiKey')}
                          title="Remove saved Gemini key"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>

                    {testResults.gemini && (
                      <div
                        style={{
                          fontSize: 11,
                          color: testResults.gemini.ok ? '#8DE9B8' : '#FCA5A5',
                          fontFamily: 'var(--mono)',
                        }}
                      >
                        {testResults.gemini.ok ? '✓ ' : '✗ '}
                        {testResults.gemini.text}
                      </div>
                    )}

                    {/* Custom Gemini Model */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 2 }}>
                      <span style={{ fontSize: 11, color: '#9CA3AF' }}>Gemini Model (select preset or type custom ID)</span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {GEMINI_MODEL_PRESETS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={`sd-pill-toggle${geminiModel === m ? ' active' : ''}`}
                            onClick={() => setGeminiModel(m)}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={geminiModel}
                        onChange={(e) => setGeminiModel(e.target.value)}
                        placeholder="Custom Gemini model ID"
                        style={{ ...inputStyle, height: 30, fontSize: 11.5 }}
                      />
                    </div>
                  </div>

                  {/* Groq Whisper API Key */}
                  <div style={fieldBoxStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                          Groq Whisper API Key (Optional Fast Cloud Chinese ASR)
                        </span>
                        <a
                          href="https://console.groq.com/keys"
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 10.5, color: '#9AF2C1', display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}
                        >
                          Get Key <ExternalLink size={10} />
                        </a>
                      </div>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontFamily: 'var(--mono)',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 5,
                          background: serverState?.groqConfigured
                            ? 'rgba(154,242,193,0.14)'
                            : 'rgba(255,255,255,0.06)',
                          color: serverState?.groqConfigured ? '#8DE9B8' : '#9CA3AF',
                        }}
                      >
                        {serverState?.groqConfigured
                          ? `Saved (${serverState.groqKeyMasked})`
                          : 'Optional'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <div style={{ position: 'relative', flex: 1 }}>
                        <input
                          type={showGroqKey ? 'text' : 'password'}
                          value={groqApiKey}
                          onChange={(e) => setGroqApiKey(e.target.value)}
                          placeholder="Paste Groq API key (gsk_…)…"
                          style={{ ...inputStyle, paddingRight: 34 }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowGroqKey((v) => !v)}
                          style={{
                            position: 'absolute',
                            right: 6,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'transparent',
                            border: 'none',
                            color: '#9CA3AF',
                            cursor: 'pointer',
                          }}
                        >
                          {showGroqKey ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="sd-action-btn"
                        style={{ height: 34 }}
                        disabled={testingProvider === 'groq'}
                        onClick={() => void handleTestProvider('groq')}
                      >
                        {testingProvider === 'groq' ? <Loader2 size={12} className="spin" /> : <CheckCircle2 size={12} color="#9AF2C1" />}
                        Test
                      </button>
                      {serverState?.groqConfigured && (
                        <button
                          type="button"
                          className="sd-action-btn"
                          style={{ height: 34, color: '#FCA5A5' }}
                          disabled={saving}
                          onClick={() => void handleClearKey('clearGroqKey')}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>

                    {testResults.groq && (
                      <div
                        style={{
                          fontSize: 11,
                          color: testResults.groq.ok ? '#8DE9B8' : '#FCA5A5',
                          fontFamily: 'var(--mono)',
                        }}
                      >
                        {testResults.groq.ok ? '✓ ' : '✗ '}
                        {testResults.groq.text}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['whisper-large-v3-turbo', 'whisper-large-v3'] as const).map((gm) => (
                        <button
                          key={gm}
                          type="button"
                          className={`sd-pill-toggle${groqModel === gm ? ' active' : ''}`}
                          onClick={() => setGroqModel(gm)}
                        >
                          {gm}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Azure Speech Key (Optional Official Khmer TTS) */}
                  <div style={fieldBoxStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                        Azure Speech Key (Optional Official Khmer Neural TTS)
                      </div>
                      <span style={{ fontSize: 10.5, fontFamily: 'var(--mono)', color: serverState?.azureSpeechConfigured ? '#8DE9B8' : '#9CA3AF' }}>
                        {serverState?.azureSpeechConfigured ? `Saved (${serverState.azureSpeechKeyMasked})` : 'Optional (Edge-TTS active)'}
                      </span>
                    </div>
                    <div className="sd-azure-row" style={{ display: 'grid', gridTemplateColumns: '1fr 125px auto auto', gap: 6 }}>
                      <div style={{ position: 'relative' }}>
                        <input
                          type={showAzureKey ? 'text' : 'password'}
                          value={azureKey}
                          onChange={(e) => setAzureKey(e.target.value)}
                          placeholder="Azure Speech subscription key…"
                          style={{ ...inputStyle, paddingRight: 32 }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAzureKey((v) => !v)}
                          style={{
                            position: 'absolute',
                            right: 6,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'transparent',
                            border: 'none',
                            color: '#9CA3AF',
                            cursor: 'pointer',
                          }}
                        >
                          {showAzureKey ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={azureRegion}
                        onChange={(e) => setAzureRegion(e.target.value)}
                        placeholder="southeastasia"
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        className="sd-action-btn"
                        style={{ height: 34 }}
                        disabled={testingProvider === 'azure'}
                        onClick={() => void handleTestProvider('azure')}
                      >
                        {testingProvider === 'azure' ? <Loader2 size={12} className="spin" /> : <CheckCircle2 size={12} color="#9AF2C1" />}
                        Test
                      </button>
                      {serverState?.azureSpeechConfigured && (
                        <button
                          type="button"
                          className="sd-action-btn"
                          style={{ height: 34, color: '#FCA5A5' }}
                          disabled={saving}
                          onClick={() => void handleClearKey('clearAzureKey')}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                    {testResults.azure && (
                      <div
                        style={{
                          fontSize: 11,
                          color: testResults.azure.ok ? '#8DE9B8' : '#FCA5A5',
                          fontFamily: 'var(--mono)',
                        }}
                      >
                        {testResults.azure.ok ? '✓ ' : '✗ '}
                        {testResults.azure.text}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: '#9CA3AF' }}>
                    <ShieldCheck size={14} color="#9AF2C1" />
                    API keys are stored securely in local gitignored <code style={{ color: '#D1D5DB' }}>backend/.env</code> — never bundled in frontend code or logged.
                  </div>
                </>
              )}

              {/* TAB 2: SPEECH & AI */}
              {tab === 'asr' && (
                <>
                  <div style={fieldBoxStyle}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                      Chinese Speech Recognition (ASR) Provider
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6 }}>
                      {([
                        {
                          id: 'gemini-audio',
                          title: 'Gemini Multimodal Audio ASR (Recommended)',
                          desc: 'Highest accuracy for Mandarin & Khmer dialogue with native punctuation & zero gibberish.',
                        },
                        {
                          id: 'local-faster-whisper',
                          title: 'Local Faster-Whisper (100% Offline)',
                          desc: 'Runs locally on your PC CPU/GPU — no audio uploaded to cloud.',
                        },
                        {
                          id: 'cloud-groq',
                          title: 'Groq Whisper Cloud (whisper-large-v3-turbo)',
                          desc: 'Ultra-fast cloud Whisper transcription (requires Groq API key in API Keys tab).',
                        },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAsrMode(opt.id)}
                          style={{
                            textAlign: 'left',
                            padding: '10px 12px',
                            borderRadius: 8,
                            background: asrMode === opt.id ? 'rgba(154,242,193,0.12)' : '#0C0E12',
                            border: asrMode === opt.id
                              ? '1px solid rgba(154,242,193,0.5)'
                              : '1px solid rgba(255,255,255,0.08)',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: 12, fontWeight: 700, color: asrMode === opt.id ? '#8DE9B8' : '#E5E7EB' }}>
                            {opt.title}
                          </div>
                          <div style={{ fontSize: 11, color: '#9CA3AF', marginTop: 2 }}>{opt.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={fieldBoxStyle}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontSize: 12, color: '#E5E7EB' }}>
                      <input
                        type="checkbox"
                        checked={allowCloudUpload}
                        onChange={(e) => setAllowCloudUpload(e.target.checked)}
                      />
                      Allow uploading extracted audio &amp; keyframes to configured cloud AI (Gemini / Groq)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                      <span style={{ fontSize: 11.5, color: '#9CA3AF' }}>Verify Edge-TTS Khmer Engine</span>
                      <button
                        type="button"
                        className="sd-action-btn"
                        disabled={testingProvider === 'edge-tts'}
                        onClick={() => void handleTestProvider('edge-tts')}
                      >
                        {testingProvider === 'edge-tts' ? <Loader2 size={12} className="spin" /> : <Mic size={12} color="#9AF2C1" />}
                        Test Edge-TTS
                      </button>
                    </div>
                    {testResults['edge-tts'] && (
                      <div style={{ fontSize: 11, fontFamily: 'var(--mono)', color: testResults['edge-tts'].ok ? '#8DE9B8' : '#FCA5A5' }}>
                        {testResults['edge-tts'].ok ? '✓ ' : '✗ '}
                        {testResults['edge-tts'].text}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 3: VOICE & AUDIO */}
              {tab === 'voice' && (
                <>
                  <div style={fieldBoxStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>Default Khmer Voice</div>
                      <button
                        type="button"
                        className="sd-action-btn"
                        style={{ height: 25, fontSize: 10.5 }}
                        disabled={isPreviewingVoice}
                        onClick={() => void handlePreviewKhmerVoice()}
                      >
                        {isPreviewingVoice ? <Loader2 size={11} className="spin" /> : <Play size={11} color="#9AF2C1" />}
                        Preview Voice
                      </button>
                    </div>
                    <div className="sd-settings-grid-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                      {([
                        { id: 'auto-gender', name: 'Auto ♂ / ♀', desc: 'Scene + Audio Male/Female' },
                        { id: 'km-KH-PisethNeural', name: '♂ Piseth', desc: 'Male · Natural Narrator' },
                        { id: 'km-KH-SreymomNeural', name: '♀ Sreymom', desc: 'Female · Soft Clear' },
                      ] as const).map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setDefaultVoice(v.id)}
                          style={{
                            textAlign: 'left',
                            padding: '10px 11px',
                            borderRadius: 8,
                            background: defaultVoice === v.id ? 'rgba(154,242,193,0.12)' : '#0C0E12',
                            border: defaultVoice === v.id
                              ? '1px solid rgba(154,242,193,0.5)'
                              : '1px solid rgba(255,255,255,0.08)',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: 12, fontWeight: 700, color: defaultVoice === v.id ? '#8DE9B8' : '#F3F4F6' }}>
                            {v.name}
                          </div>
                          <div style={{ fontSize: 10, color: '#9CA3AF', marginTop: 2 }}>{v.desc}</div>
                        </button>
                      ))}
                    </div>

                    <div className="sd-settings-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 4 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#9CA3AF', marginBottom: 4 }}>
                          <span>Voice Speed</span>
                          <span style={{ fontFamily: 'var(--mono)', color: '#8DE9B8' }}>
                            {ttsRatePercent >= 0 ? `+${ttsRatePercent}%` : `${ttsRatePercent}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          className="sd-range"
                          min={-20}
                          max={25}
                          value={ttsRatePercent}
                          onChange={(e) => setTtsRatePercent(Number(e.target.value))}
                        />
                      </div>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#9CA3AF', marginBottom: 4 }}>
                          <span>Voice Pitch</span>
                          <span style={{ fontFamily: 'var(--mono)', color: '#8DE9B8' }}>
                            {ttsPitchHz >= 0 ? `+${ttsPitchHz}Hz` : `${ttsPitchHz}Hz`}
                          </span>
                        </div>
                        <input
                          type="range"
                          className="sd-range"
                          min={-10}
                          max={10}
                          value={ttsPitchHz}
                          onChange={(e) => setTtsPitchHz(Number(e.target.value))}
                        />
                      </div>
                    </div>
                  </div>

                  <div style={fieldBoxStyle}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                      Backing Track &amp; Sound Effects Mix
                    </div>
                    <div className="sd-settings-grid-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                      {([
                        { id: 'sfx_vocal_cut', label: 'SFX + BGM (Vocal Cut)' },
                        { id: 'soft_bgm', label: 'Soft Original' },
                        { id: 'muted', label: 'Muted (0%)' },
                      ] as const).map((bm) => (
                        <button
                          key={bm.id}
                          type="button"
                          className={`sd-pill-toggle${backingMode === bm.id ? ' active' : ''}`}
                          style={{ height: 30, justifyContent: 'center' }}
                          onClick={() => {
                            setBackingMode(bm.id);
                            if (bm.id === 'muted') setBackingVolumePct(0);
                            else if (backingVolumePct === 0) setBackingVolumePct(35);
                          }}
                        >
                          {bm.label}
                        </button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 11.5, color: '#9CA3AF' }}>Default Backing Level</span>
                      <input
                        type="range"
                        className="sd-range"
                        min={0}
                        max={100}
                        value={backingMode === 'muted' ? 0 : backingVolumePct}
                        onChange={(e) => setBackingVolumePct(Number(e.target.value))}
                        style={{ flex: 1 }}
                      />
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: '#8DE9B8', width: 34, textAlign: 'right' }}>
                        {backingMode === 'muted' ? 0 : backingVolumePct}%
                      </span>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 4: VIDEO & EXPORT */}
              {tab === 'video' && (
                <>
                  <div style={fieldBoxStyle}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                      Default Render Visual Style (FFmpeg Color Grade)
                    </div>
                    <div className="sd-settings-grid-5" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
                      {([
                        { id: 'clean', label: 'Clean' },
                        { id: 'cinematic', label: 'Cinematic' },
                        { id: 'vivid', label: 'Vivid' },
                        { id: 'warm_drama', label: 'Warm' },
                        { id: 'cool_noir', label: 'Noir' },
                      ] as const).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          className={`sd-pill-toggle${renderStyle === st.id ? ' active' : ''}`}
                          style={{ height: 30, justifyContent: 'center' }}
                          onClick={() => setRenderStyle(st.id)}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={fieldBoxStyle}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#F3F4F6' }}>
                      Chinese Hardcoded Text / Subtitle Removal
                    </div>
                    <div className="sd-settings-grid-5" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
                      {(['off', 'blur', 'delogo', 'crop', 'bar'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`sd-pill-toggle${chineseRemoveMode === m ? ' active' : ''}`}
                          style={{ height: 28, justifyContent: 'center', textTransform: 'capitalize' }}
                          onClick={() => setChineseRemoveMode(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    {chineseRemoveMode !== 'off' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#9CA3AF', marginBottom: 4 }}>
                            <span>Bottom Area</span>
                            <span style={{ fontFamily: 'var(--mono)', color: '#8DE9B8' }}>{chineseRemoveBottomPct}%</span>
                          </div>
                          <input
                            type="range"
                            className="sd-range"
                            min={0}
                            max={35}
                            value={chineseRemoveBottomPct}
                            onChange={(e) => setChineseRemoveBottomPct(Number(e.target.value))}
                          />
                        </div>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#9CA3AF', marginBottom: 4 }}>
                            <span>Top Title Area</span>
                            <span style={{ fontFamily: 'var(--mono)', color: '#8DE9B8' }}>{chineseRemoveTopPct}%</span>
                          </div>
                          <input
                            type="range"
                            className="sd-range"
                            min={0}
                            max={30}
                            value={chineseRemoveTopPct}
                            onChange={(e) => setChineseRemoveTopPct(Number(e.target.value))}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={fieldBoxStyle}>
                    <div className="sd-settings-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#E5E7EB', marginBottom: 6 }}>
                          Default Export Resolution
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {(['720p', '1080p', '4k'] as const).map((r) => (
                            <button
                              key={r}
                              type="button"
                              className={`sd-pill-toggle${defaultResolution === r ? ' active' : ''}`}
                              style={{ flex: 1, height: 28, justifyContent: 'center', textTransform: 'uppercase' }}
                              onClick={() => setDefaultResolution(r)}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#E5E7EB', marginBottom: 6 }}>
                          Video Encoder
                        </div>
                        <select
                          value={encoderChoice}
                          onChange={(e) => setEncoderChoice(e.target.value as typeof encoderChoice)}
                          style={{ ...inputStyle, height: 28, fontSize: 11.5 }}
                        >
                          <option value="libx264">libx264 (CPU Universal)</option>
                          <option value="h264_nvenc">NVENC (NVIDIA GPU)</option>
                          <option value="h264_qsv">QSV (Intel QuickSync)</option>
                          <option value="h264_amf">AMF (AMD GPU)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {errorMsg && (
                <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.35)', color: '#FCA5A5', fontSize: 11.5 }}>
                  {errorMsg}
                </div>
              )}
              {statusMsg && (
                <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(154,242,193,0.12)', border: '1px solid rgba(154,242,193,0.35)', color: '#8DE9B8', fontSize: 11.5 }}>
                  ✓ {statusMsg}
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid rgba(255,255,255,0.07)',
            background: '#090E19',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button type="button" className="sd-action-btn" onClick={handleResetDefaults}>
            Reset Defaults
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="sd-top-btn" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="sd-lime-btn"
              disabled={saving}
              onClick={() => void handleSaveAll()}
            >
              {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
