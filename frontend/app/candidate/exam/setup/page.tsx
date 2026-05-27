'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/app/AuthContext';
import {
  Camera, CameraOff, AlertCircle, ArrowRight, ShieldCheck,
  Loader, Play, CheckSquare, Square, Eye, Mic, Monitor, Lock
} from 'lucide-react';
import Webcam from 'react-webcam';

export default function ExamSetupPage() {
  const { token } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const examId = searchParams.get('examId');

  // consent → camera-check → ready
  const [uiPhase, setUiPhase] = useState<'consent' | 'camera-check' | 'ready'>('consent');
  const [consentChecked, setConsentChecked] = useState(false);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!examId) { router.push('/candidate/dashboard'); return; }
    const fetchExam = async () => {
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams/${examId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!res.ok) throw new Error('Failed to load exam details');
        const data = await res.json();
        setExamTitle(data.title);
      } catch { setError('Error loading exam information.'); }
      finally { setIsLoading(false); }
    };
    fetchExam();
  }, [examId, token, router]);

  // Only called after user has explicitly agreed to consent screen
  const requestCameraPermission = async () => {
    setError('');
    try {
      // Always calls getUserMedia — browser will prompt if state is 'prompt',
      // or silently grant if already allowed (that's fine — user already re-confirmed via consent)
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.getTracks().forEach(t => t.stop());
      setHasPermission(true);
      setUiPhase('ready');
    } catch {
      setHasPermission(false);
      setError(
        'Camera access was denied. Please click the 🔒 lock icon in your browser address bar, ' +
        'set Camera to "Allow", then reload.'
      );
    }
  };

  const handleStartExam = async () => {
    if (!hasPermission) { setError('Camera access is required to start.'); return; }
    setIsStarting(true);
    setError('');
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/sessions/start`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ examId }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to start exam session.');
      try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); }
      catch { /* fullscreen optional */ }
      router.push(`/candidate/exam/${data.id}`);
    } catch (err: any) {
      setError(err.message || 'Error starting session.');
      setIsStarting(false);
    }
  };

  if (isLoading) return (
    <div className="flex-grow flex justify-center items-center bg-background gap-3">
      <Loader className="w-6 h-6 text-primary animate-spin" />
      <span className="text-muted text-sm">Loading setup...</span>
    </div>
  );

  /* ─────────────────────────────────────────────
     PHASE 1 — Explicit Consent Screen
  ───────────────────────────────────────────── */
  if (uiPhase === 'consent') {
    return (
      <div className="flex-grow flex items-center justify-center bg-background px-4 py-12">
        <div className="w-full max-w-lg">
          <div className="bg-card border border-card-border rounded-2xl overflow-hidden shadow-xl">
            {/* Header */}
            <div className="px-6 pt-6 pb-5 border-b border-card-border">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 mb-3">
                <ShieldCheck className="w-3 h-3" /> Proctoring Consent
              </span>
              <h1 className="text-xl font-black text-foreground">{examTitle || 'Proctored Exam'}</h1>
              <p className="text-muted text-sm mt-1">
                Before proceeding, you must review and accept the following monitoring terms.
              </p>
            </div>

            {/* What will be monitored */}
            <div className="px-6 py-5 space-y-3">
              {[
                { icon: Camera, label: 'Webcam video', desc: 'Your front-facing camera will stream live throughout the exam.' },
                { icon: Eye,    label: 'Face & gaze',  desc: 'AI will track face position, gaze direction, and detect multiple people.' },
                { icon: Monitor,label: 'Screen focus', desc: 'Tab switches and window blur events are logged as violations.' },
                { icon: Lock,   label: 'Fullscreen',   desc: 'Fullscreen mode is enforced. Exiting will trigger a flag.' },
              ].map(({ icon: Icon, label, desc }) => (
                <div key={label} className="flex items-start gap-3 text-sm">
                  <div className="mt-0.5 w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <div>
                    <span className="font-bold text-foreground">{label}:</span>{' '}
                    <span className="text-muted">{desc}</span>
                  </div>
                </div>
              ))}

              <div className="mt-1 p-3 rounded-xl bg-amber-500/8 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs leading-relaxed">
                Captured frames are processed transiently for integrity checks only and are never stored or shared with any third party.
              </div>
            </div>

            {/* Consent checkbox */}
            <div className="px-6 pb-5">
              <button
                type="button"
                onClick={() => setConsentChecked(v => !v)}
                className="flex items-start gap-3 text-sm text-foreground cursor-pointer w-full text-left group"
              >
                <div className={`mt-0.5 shrink-0 transition-colors ${consentChecked ? 'text-primary' : 'text-muted'}`}>
                  {consentChecked
                    ? <CheckSquare className="w-5 h-5" />
                    : <Square className="w-5 h-5" />
                  }
                </div>
                <span className="leading-relaxed">
                  I understand and agree that my webcam, screen activity, and environment will be monitored during this exam for academic integrity purposes.
                </span>
              </button>
            </div>

            {/* Action */}
            <div className="px-6 pb-6">
              <button
                disabled={!consentChecked}
                onClick={() => setUiPhase('camera-check')}
                className="w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-primary/20 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Continue to Camera Check <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ─────────────────────────────────────────────
     PHASE 2 — Camera Permission Request
  ───────────────────────────────────────────── */
  if (uiPhase === 'camera-check') {
    return (
      <div className="flex-grow flex items-center justify-center bg-background px-4 py-12">
        <div className="w-full max-w-sm text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto">
            <Camera className="w-8 h-8 text-primary" />
          </div>
          <div>
            <h2 className="text-xl font-black text-foreground">Grant Camera Access</h2>
            <p className="text-muted text-sm mt-2 leading-relaxed">
              Click the button below. Your browser will show a permission dialog — select <strong className="text-foreground">Allow</strong> to continue.
            </p>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs text-left flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            onClick={requestCameraPermission}
            className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-primary/20 active:scale-[0.98] cursor-pointer"
          >
            <Camera className="w-4 h-4" /> Allow Camera Access
          </button>

          <button
            onClick={() => setUiPhase('consent')}
            className="text-xs text-muted hover:text-foreground transition-colors cursor-pointer"
          >
            ← Back to consent
          </button>
        </div>
      </div>
    );
  }

  /* ─────────────────────────────────────────────
     PHASE 3 — Camera verified, ready to start
  ───────────────────────────────────────────── */
  return (
    <div className="flex-grow max-w-4xl mx-auto w-full px-6 py-12 flex flex-col md:flex-row gap-8 items-center md:items-stretch">
      {/* Instructions & Controls */}
      <div className="flex-1 flex flex-col justify-between space-y-6">
        <div className="space-y-4">
          <div>
            <span className="text-xs bg-indigo-500/10 text-primary px-2.5 py-0.5 rounded-full font-bold border border-primary/20">
              Exam System Check
            </span>
            <h2 className="text-3xl font-black text-foreground mt-2">{examTitle}</h2>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" /> {error}
            </div>
          )}

          <div className="bg-card border border-card-border rounded-xl p-5 space-y-4">
            <h3 className="font-black text-sm text-foreground uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" /> Proctoring Integrity Rules
            </h3>
            <ul className="text-sm text-muted space-y-2.5 list-disc pl-4 leading-relaxed">
              <li><strong className="text-foreground">Webcam stream:</strong> Your camera must stay on. AI detects phones, objects, and multiple faces.</li>
              <li><strong className="text-foreground">Tab Lockdown:</strong> Navigating away flags a warning. Too many warnings trigger auto-submission.</li>
              <li><strong className="text-foreground">Fullscreen:</strong> Mandatory. Exiting triggers a violation log.</li>
              <li><strong className="text-foreground">Environment:</strong> Well-lit, quiet room. No other people in frame.</li>
            </ul>
          </div>

          <div className="flex items-center gap-2 text-sm text-emerald-500 font-bold">
            <ShieldCheck className="w-4 h-4" /> Camera verified — you&apos;re ready to begin
          </div>
        </div>

        <button
          onClick={handleStartExam}
          disabled={isStarting}
          className="w-full h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-primary/20 active:scale-[0.98] cursor-pointer disabled:opacity-50"
        >
          {isStarting
            ? <><Loader className="w-4 h-4 animate-spin" /> Initiating Secure Session...</>
            : <><Play className="w-4 h-4" /> Enter Fullscreen &amp; Start Exam</>
          }
        </button>
      </div>

      {/* Webcam preview */}
      <div className="w-full md:w-80 flex flex-col justify-center items-center">
        <div className="w-full aspect-[4/3] rounded-2xl border-2 border-primary/30 bg-card overflow-hidden relative">
          <Webcam
            audio={false}
            screenshotFormat="image/jpeg"
            screenshotQuality={0.7}
            className="w-full h-full object-cover"
            videoConstraints={{ width: 480, height: 360, facingMode: 'user' }}
          />
          <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/60 backdrop-blur-sm px-2 py-1 rounded-full">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-bold text-white">Live</span>
          </div>
        </div>
        <p className="text-xs text-muted mt-2 text-center">Ensure your face is clearly visible</p>
      </div>
    </div>
  );
}
