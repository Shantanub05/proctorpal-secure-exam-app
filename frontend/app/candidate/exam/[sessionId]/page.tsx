'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/app/AuthContext';
import { AlertCircle, Clock, ArrowLeft, ArrowRight, Save, Eye, Camera, ShieldAlert, Award } from 'lucide-react';
import Webcam from 'react-webcam';
import { io } from 'socket.io-client';

interface Question {
  id: string;
  questionText: string;
  options: string[];
}

interface ExamSessionData {
  id: string;
  examId: string;
  startedAt: string;
  submittedAt: string | null;
  isDisqualified: boolean;
  disqualifyReason: string | null;
  exam: {
    title: string;
    duration: number;
  };
  answers: {
    questionId: string;
    selectedOption: number;
  }[];
}

export default function CandidateExamPage() {
  const { token } = useAuth();
  const params = useParams();
  const router = useRouter();
  const sessionId = params.sessionId as string;

  const [session, setSession] = useState<ExamSessionData | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [activeQIndex, setActiveQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [qId: string]: number }>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState('');

  const webcamRef = useRef<Webcam>(null);
  const socketRef = useRef<any>(null);
  const handleAutoSubmitRef = useRef<any>(null);

  // 1. Fetch Exam Session status & Questions
  useEffect(() => {
    const fetchSession = async () => {
      try {
        // Fetch session status (which includes basic details and answers)
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/sessions/${sessionId}/status`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) {
          throw new Error('Failed to load exam session');
        }
        const sessionData: ExamSessionData = await response.json();
        
        if (sessionData.submittedAt) {
          setIsSubmitted(true);
          setSession(sessionData);
          return;
        }

        if (sessionData.isDisqualified) {
          router.push('/candidate/exam/disqualified');
          return;
        }

        // Fetch exam questions
        const examResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams/${sessionData.examId}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!examResponse.ok) {
          throw new Error('Failed to load exam questions');
        }
        const examData = await examResponse.json();

        setSession(sessionData);
        setQuestions(examData.questions);

        // Pre-populate saved answers
        const saved: { [qId: string]: number } = {};
        sessionData.answers.forEach((ans) => {
          saved[ans.questionId] = ans.selectedOption;
        });
        setSelectedAnswers(saved);

        // Calculate time left (Seconds)
        const start = new Date(sessionData.startedAt).getTime();
        const durationMs = sessionData.exam.duration * 60 * 1000;
        const now = Date.now();
        const elapsed = now - start;
        const remaining = Math.max(0, Math.floor((durationMs - elapsed) / 1000));
        
        setTimeLeft(remaining);
      } catch (err: any) {
        setError(err.message || 'Error loading examination.');
      }
    };

    if (token && sessionId) {
      fetchSession();
    }
  }, [token, sessionId, router]);

  // Keep auto submit ref updated
  useEffect(() => {
    handleAutoSubmitRef.current = handleAutoSubmit;
  }, [isSubmitting]);

  // 1b. Real-Time WebSockets Integration
  useEffect(() => {
    if (!token || !sessionId || isSubmitted || isSubmitting) return;

    const socketUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const socket = io(socketUrl, {
      auth: {
        token: token,
      },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Candidate connected to websocket server');
      socket.emit('joinSession', { sessionId });
    });

    socket.on('disqualified', (data: { reason: string }) => {
      console.warn('Disqualified via websocket:', data.reason);
      if (handleAutoSubmitRef.current) {
        handleAutoSubmitRef.current(`Disqualified: ${data.reason}`);
      }
      router.push('/candidate/exam/disqualified');
    });

    socket.on('connect_error', (err) => {
      console.warn('Socket connection error:', err);
    });

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [token, sessionId, isSubmitted, isSubmitting, router]);

  // 1c. Background Webcam Frame Upload Loop (every 6 seconds)
  useEffect(() => {
    if (!token || !sessionId || !session || isSubmitted || isSubmitting) return;

    const interval = setInterval(async () => {
      if (!webcamRef.current) return;

      try {
        const imageSrc = webcamRef.current.getScreenshot();
        if (!imageSrc) return;

        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/proctor/frame`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            sessionId,
            image: imageSrc,
          }),
        });

        if (response.ok) {
          const result = await response.json();
          if (result.status === 'INACTIVE') {
            router.push('/candidate/exam/disqualified');
          }
        }
      } catch (err) {
        console.warn('Background proctor frame upload error:', err);
      }
    }, 6000);

    return () => clearInterval(interval);
  }, [token, sessionId, session, isSubmitted, isSubmitting, router]);

  // 2. Countdown Timer Loop
  useEffect(() => {
    if (timeLeft === null || isSubmitted || isSubmitting) return;

    if (timeLeft <= 0) {
      handleAutoSubmit();
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, isSubmitted, isSubmitting]);

  // 3. Security Listeners (Fullscreen, Tab switches, copy-paste blocks)
  useEffect(() => {
    if (isSubmitted || isSubmitting) return;

    // Fullscreen checker
    const handleFullscreenChange = () => {
      if (document.fullscreenElement === null) {
        setIsFullscreen(false);
        triggerSecurityWarning('Fullscreen Exit detected! You must remain in fullscreen mode during the exam.');
      } else {
        setIsFullscreen(true);
      }
    };

    // Tab switch checker (window blur)
    const handleWindowBlur = () => {
      triggerSecurityWarning('Tab switch detected! Navigating away from the exam tab is strictly prohibited.');
    };

    // Prevent right click
    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    // Prevent copy/paste
    const handleCopyPaste = (e: ClipboardEvent) => e.preventDefault();

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);
    document.addEventListener('cut', handleCopyPaste);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
      document.removeEventListener('cut', handleCopyPaste);
    };
  }, [isSubmitted, isSubmitting, tabWarnings]);

  // 4. Handle Security Warning
  const triggerSecurityWarning = (msg: string) => {
    setTabWarnings((prev) => {
      const nextWarnings = prev + 1;
      // Auto submit if warnings exceed 5
      if (nextWarnings > 5) {
        handleAutoSubmit('Disqualified: Exceeded maximum allowed window violation warnings.');
      }
      return nextWarnings;
    });

    setWarningMessage(msg);
    setShowWarningModal(true);
  };

  const requestFullscreen = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch (e) {
      console.warn('Could not re-enter fullscreen', e);
    }
  };

  // 5. Select & Auto-Save Answer
  const handleSelectOption = async (questionId: string, optionIndex: number) => {
    if (isSubmitted || isSubmitting) return;

    // Optimistically update state
    const newAnswers = { ...selectedAnswers, [questionId]: optionIndex };
    setSelectedAnswers(newAnswers);

    try {
      // Sync answer to backend in the background
      await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/sessions/${sessionId}/answers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          questionId,
          selectedOption: optionIndex,
        }),
      });
    } catch (e) {
      console.error('Failed to auto-save answer', e);
    }
  };

  // 6. Submit Exam
  const handleManualSubmit = async () => {
    if (isSubmitting) return;
    const confirm = window.confirm('Are you sure you want to submit your exam?');
    if (!confirm) return;

    await submitExam();
  };

  const handleAutoSubmit = async (reason?: string) => {
    if (isSubmitting) return;
    console.warn('Auto submitting exam...', reason);
    await submitExam();
  };

  const submitExam = async () => {
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/sessions/${sessionId}/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to submit exam session');
      }

      setIsSubmitted(true);
      
      // Exit fullscreen
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(err => console.warn(err));
      }
    } catch (err: any) {
      setError(err.message || 'Error submitting exam.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Format timer displays
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // 7. Success Submission Screen
  if (isSubmitted) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center px-6 bg-neutral-950 text-center">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-emerald-600/10 blur-[100px] pointer-events-none" />
        <div className="glass max-w-md w-full p-8 rounded-2xl border border-white/5 space-y-6 z-10">
          <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mx-auto">
            <Award className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-neutral-100">Exam Submitted</h2>
            <p className="text-neutral-400 text-sm">
              Your exam responses have been successfully submitted and saved.
            </p>
          </div>
          <button
            onClick={() => router.push('/candidate/dashboard')}
            className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition-all cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const activeQuestion = questions[activeQIndex];
  const isLastQuestion = activeQIndex === questions.length - 1;

  return (
    <div className="flex-1 flex flex-col md:flex-row max-w-7xl mx-auto w-full px-6 py-8 gap-8 items-stretch select-none">
      {/* Questions Column */}
      <div className="flex-1 flex flex-col justify-between space-y-6 min-w-0">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex justify-between items-center border-b border-white/5 pb-4">
            <div>
              <h2 className="text-xl font-bold text-neutral-100 truncate">{session?.exam.title}</h2>
              <span className="text-xs text-neutral-400">
                Question {activeQIndex + 1} of {questions.length}
              </span>
            </div>
            {timeLeft !== null && (
              <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-sm font-semibold ${
                timeLeft < 300 
                  ? 'bg-red-500/10 border-red-500/20 text-red-400 animate-pulse'
                  : 'bg-white/5 border-white/5 text-neutral-300'
              }`}>
                <Clock className="w-4 h-4" />
                <span>{formatTime(timeLeft)}</span>
              </div>
            )}
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              {error}
            </div>
          )}

          {/* Active Question Display */}
          {activeQuestion && (
            <div className="space-y-6">
              <h3 className="text-lg font-medium text-neutral-100 leading-relaxed">
                {activeQuestion.questionText}
              </h3>

              <div className="space-y-3">
                {activeQuestion.options.map((option, optIdx) => (
                  <button
                    key={optIdx}
                    onClick={() => handleSelectOption(activeQuestion.id, optIdx)}
                    className={`w-full p-4 rounded-xl border text-left text-sm font-medium transition-all flex items-center gap-3 cursor-pointer ${
                      selectedAnswers[activeQuestion.id] === optIdx
                        ? 'bg-indigo-600/15 border-indigo-500 text-indigo-300 shadow-md shadow-indigo-500/5'
                        : 'bg-neutral-900/40 border-white/5 text-neutral-400 hover:border-white/10 hover:text-neutral-300'
                    }`}
                  >
                    <span className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 text-xs ${
                      selectedAnswers[activeQuestion.id] === optIdx
                        ? 'border-indigo-500 text-indigo-400 font-bold bg-indigo-500/10'
                        : 'border-neutral-700 text-neutral-500'
                    }`}>
                      {String.fromCharCode(65 + optIdx)}
                    </span>
                    <span>{option}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="flex justify-between items-center border-t border-white/5 pt-6 gap-4">
          <button
            disabled={activeQIndex === 0}
            onClick={() => setActiveQIndex((p) => p - 1)}
            className="h-10 px-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 disabled:opacity-30 disabled:cursor-not-allowed font-medium text-sm flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous
          </button>

          {isLastQuestion ? (
            <button
              onClick={handleManualSubmit}
              disabled={isSubmitting}
              className="h-10 px-6 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-medium text-sm flex items-center gap-1.5 shadow-md shadow-indigo-500/10 active:scale-95 transition-all cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Submit Exam
            </button>
          ) : (
            <button
              onClick={() => setActiveQIndex((p) => p + 1)}
              className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sidebar proctoring & webcam details column */}
      <div className="w-full md:w-80 flex flex-col gap-6 shrink-0">
        {/* Webcam feed box */}
        <div className="glass rounded-2xl overflow-hidden border border-white/5 relative aspect-[4/3] flex flex-col justify-end">
          <Webcam
            ref={webcamRef}
            audio={false}
            screenshotFormat="image/jpeg"
            screenshotQuality={0.7}
            className="w-full h-full object-cover absolute inset-0"
            videoConstraints={{ width: 480, height: 360, facingMode: 'user' }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-start justify-between p-4 pointer-events-none">
            <span className="text-[10px] uppercase font-bold tracking-wider bg-red-600 text-white px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse border border-red-500/20">
              <Camera className="w-3 h-3" />
              Recording
            </span>
            <span className="text-[10px] uppercase font-bold tracking-wider bg-white/10 text-neutral-300 px-2 py-0.5 rounded-full border border-white/5">
              <Eye className="w-3 h-3 inline mr-1" />
              AI Live
            </span>
          </div>
        </div>

        {/* Security / Tally panel */}
        <div className="glass rounded-2xl p-5 border border-white/5 space-y-4">
          <h3 className="font-bold text-xs uppercase text-neutral-400 tracking-wider flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-indigo-400" />
            Integrity Panel
          </h3>

          <div className="space-y-3">
            <div className="flex justify-between items-center text-sm">
              <span className="text-neutral-400">Violation Warnings:</span>
              <span className={`font-bold px-2.5 py-0.5 rounded-lg border text-xs ${
                tabWarnings > 3
                  ? 'bg-red-500/10 border-red-500/20 text-red-400 animate-pulse'
                  : 'bg-white/5 border-white/5 text-neutral-300'
              }`}>
                {tabWarnings} / 5
              </span>
            </div>

            <div className="flex justify-between items-center text-sm">
              <span className="text-neutral-400">Screen Status:</span>
              <span className={`font-semibold text-xs flex items-center gap-1 ${
                isFullscreen ? 'text-emerald-400' : 'text-red-400'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  isFullscreen ? 'bg-emerald-400 animate-pulse' : 'bg-red-400 animate-pulse'
                }`} />
                {isFullscreen ? 'Fullscreen' : 'Windowed'}
              </span>
            </div>
          </div>
        </div>

        {/* Question bubbles indicator */}
        <div className="glass rounded-2xl p-5 border border-white/5 space-y-3">
          <h3 className="font-bold text-xs uppercase text-neutral-400 tracking-wider">
            Exam Overview
          </h3>
          <div className="flex flex-wrap gap-2.5">
            {questions.map((q, idx) => (
              <button
                key={q.id}
                onClick={() => setActiveQIndex(idx)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-semibold border transition-all cursor-pointer ${
                  activeQIndex === idx
                    ? 'bg-indigo-600 border-indigo-500 text-white font-bold'
                    : selectedAnswers[q.id] !== undefined
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 font-medium'
                      : 'bg-neutral-900/40 border-white/5 text-neutral-500 hover:border-white/10 hover:text-neutral-300'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Integrity Violation Modal Dialog */}
      {showWarningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/80 backdrop-blur-sm">
          <div className="glass max-w-md w-full p-6 rounded-2xl border border-red-500/20 text-center space-y-5 animate-scale-up">
            <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mx-auto">
              <ShieldAlert className="w-6 h-6 animate-bounce" />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-bold text-neutral-100">Security Alert</h3>
              <p className="text-neutral-400 text-xs leading-relaxed">{warningMessage}</p>
              <p className="text-red-400/80 text-[11px] font-medium bg-red-500/5 py-1 px-3 rounded-lg border border-red-500/10 max-w-xs mx-auto">
                Current Warnings: {tabWarnings} of 5. Exceeding 5 will automatically disqualify you.
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              {!isFullscreen && (
                <button
                  onClick={requestFullscreen}
                  className="w-full h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white font-medium text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-red-500/10"
                >
                  Re-enter Fullscreen
                </button>
              )}
              <button
                onClick={() => setShowWarningModal(false)}
                disabled={!isFullscreen}
                className="w-full h-10 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 hover:text-white font-medium text-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                I Understand and Promise to Comply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
