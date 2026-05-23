'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/app/AuthContext';
import { 
  ShieldAlert, 
  User, 
  Clock, 
  ArrowLeft, 
  Check, 
  X, 
  Monitor, 
  ShieldCheck, 
  Loader, 
  AlertTriangle, 
  Eye, 
  Flame, 
  Ban
} from 'lucide-react';
import { io } from 'socket.io-client';

interface Candidate {
  id: string;
  fullName: string;
  email: string;
}

interface ViolationLog {
  id: string;
  sessionId: string;
  timestamp: string;
  reason: string;
  imageUrl: string;
  details?: any;
  session?: {
    id: string;
    candidate: {
      fullName: string;
      email: string;
    };
  };
}

interface ExamSession {
  id: string;
  candidateId: string;
  startedAt: string;
  submittedAt: string | null;
  isDisqualified: boolean;
  disqualifyReason: string | null;
  candidate: Candidate;
  violationLogs: ViolationLog[];
}

interface ExamData {
  id: string;
  title: string;
  duration: number;
}

export default function ProctorMonitorPage() {
  const { token } = useAuth();
  const params = useParams();
  const router = useRouter();
  const examId = params.examId as string;

  const [exam, setExam] = useState<ExamData | null>(null);
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [violations, setViolations] = useState<ViolationLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  
  // Disqualification Modal State
  const [disqualifyTarget, setDisqualifyTarget] = useState<ExamSession | null>(null);
  const [disqualifyReason, setDisqualifyReason] = useState('');
  const [isSubmittingDisqualify, setIsSubmittingDisqualify] = useState(false);
  const [modalError, setModalError] = useState('');

  // Image Preview Modal State
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const socketRef = useRef<any>(null);

  // 1. Fetch initial exam details & active sessions
  useEffect(() => {
    const fetchData = async () => {
      try {
        setError('');
        // Fetch exam info
        const examRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams/${examId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!examRes.ok) throw new Error('Failed to fetch exam details');
        const examData = await examRes.json();
        setExam(examData);

        // Fetch exam sessions (including historical violation logs)
        const sessionsRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams/${examId}/sessions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!sessionsRes.ok) throw new Error('Failed to fetch candidate sessions');
        const sessionsData: ExamSession[] = await sessionsRes.json();
        setSessions(sessionsData);

        // Extract historical violations
        const historicalViolations: ViolationLog[] = [];
        sessionsData.forEach((s) => {
          s.violationLogs.forEach((v) => {
            historicalViolations.push({
              ...v,
              session: {
                id: s.id,
                candidate: {
                  fullName: s.candidate.fullName,
                  email: s.candidate.email,
                },
              },
            });
          });
        });

        // Sort by timestamp descending
        historicalViolations.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setViolations(historicalViolations);

      } catch (err: any) {
        setError(err.message || 'Error loading monitor data.');
      } finally {
        setIsLoading(false);
      }
    };

    if (token && examId) {
      fetchData();
    }
  }, [token, examId]);

  // 2. Setup WebSockets connection
  useEffect(() => {
    if (!token || !examId || isLoading) return;

    const socketUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const socket = io(socketUrl, {
      auth: { token },
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketStatus('connected');
      console.log('Educator socket connected');
      socket.emit('joinExam', { examId });
    });

    socket.on('disconnect', () => {
      setSocketStatus('disconnected');
    });

    socket.on('connect_error', (err) => {
      console.warn('Educator socket connection error:', err);
      setSocketStatus('disconnected');
    });

    // Real-time violation alerts
    socket.on('violation', (log: ViolationLog) => {
      console.log('Real-time violation received:', log);
      // Prepend to violations feed
      setViolations((prev) => [log, ...prev]);

      // Update specific candidate session's violation log
      setSessions((prevSessions) => 
        prevSessions.map((session) => {
          if (session.id === log.sessionId) {
            return {
              ...session,
              violationLogs: [log, ...session.violationLogs],
            };
          }
          return session;
        })
      );
    });

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [token, examId, isLoading]);

  // 3. Handle candidate disqualification
  const submitDisqualification = async () => {
    if (!disqualifyTarget || !disqualifyReason.trim()) return;

    setIsSubmittingDisqualify(true);
    setModalError('');

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/proctor/disqualify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: disqualifyTarget.id,
          reason: disqualifyReason.trim(),
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to disqualify candidate. Please try again.');
      }

      // Update candidate state locally
      setSessions((prev) => 
        prev.map((s) => s.id === disqualifyTarget.id ? { ...s, isDisqualified: true, disqualifyReason } : s)
      );

      // Close modal
      setDisqualifyTarget(null);
      setDisqualifyReason('');
    } catch (err: any) {
      setModalError(err.message || 'Error occurred during disqualification');
    } finally {
      setIsSubmittingDisqualify(false);
    }
  };

  const getSessionStatus = (session: ExamSession) => {
    if (session.isDisqualified) return 'Disqualified';
    if (session.submittedAt) return 'Submitted';
    return 'Active';
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-24 min-h-[50vh]">
        <Loader className="w-8 h-8 text-indigo-500 animate-spin" />
        <span className="text-neutral-400 text-sm ml-3">Initializing Live Proctor Feed...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 max-w-xl mx-auto space-y-4">
        <div className="flex items-center gap-3">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <h3 className="font-bold text-lg">Error Loading Monitor</h3>
        </div>
        <p className="text-sm">{error}</p>
        <button
          onClick={() => router.push('/educator/exams')}
          className="h-10 px-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 font-medium text-xs flex items-center gap-1.5 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/5 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/educator/exams')}
              className="p-1.5 rounded-lg bg-white/5 border border-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h2 className="text-2xl font-bold text-neutral-100">{exam?.title}</h2>
          </div>
          <p className="text-neutral-400 text-sm ml-10">
            Proctoring Console • Duration: {exam?.duration} min
          </p>
        </div>

        {/* Socket Status Badge */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-neutral-400">Stream Connection:</span>
          <span className={`text-xs font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
            socketStatus === 'connected'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
              : socketStatus === 'connecting'
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-400 animate-pulse'
                : 'bg-red-500/10 border-red-500/20 text-red-400 animate-pulse'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              socketStatus === 'connected' 
                ? 'bg-emerald-400 animate-pulse' 
                : socketStatus === 'connecting'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-red-400 animate-pulse'
            }`} />
            {socketStatus === 'connected' ? 'Live connected' : socketStatus === 'connecting' ? 'Reconnecting...' : 'Disconnected'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
        {/* Left 2 Columns: Real-Time Violation Log Feed */}
        <div className="xl:col-span-2 space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold text-neutral-100 flex items-center gap-2">
              <Flame className="w-5 h-5 text-indigo-400" />
              Live Violation Feed
            </h3>
            <span className="text-xs text-neutral-400">
              Total Flagged Frames: {violations.length}
            </span>
          </div>

          {violations.length === 0 ? (
            <div className="glass rounded-2xl p-16 text-center border border-white/5 flex flex-col items-center">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4">
                <ShieldCheck className="w-6 h-6 animate-pulse" />
              </div>
              <h4 className="text-base font-semibold text-neutral-200">No violations detected</h4>
              <p className="text-neutral-400 text-xs mt-2 max-w-sm">
                Candidates are behaving correctly. Real-time flags and frame logs will appear here instantly if detected.
              </p>
            </div>
          ) : (
            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2 custom-scrollbar">
              {violations.map((violation) => (
                <div 
                  key={violation.id} 
                  className="glass glow-primary rounded-2xl border border-white/5 p-5 flex flex-col sm:flex-row gap-5 items-start"
                >
                  {/* Flagged Snapshot */}
                  <div 
                    onClick={() => setPreviewImage(violation.imageUrl)}
                    className="w-full sm:w-44 aspect-video sm:aspect-square bg-neutral-900 rounded-xl overflow-hidden border border-white/5 shrink-0 relative cursor-zoom-in group"
                  >
                    <img 
                      src={violation.imageUrl} 
                      alt="Flagged frame snapshot" 
                      className="w-full h-full object-cover transition-transform group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://via.placeholder.com/150?text=No+Preview';
                      }}
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Eye className="w-5 h-5 text-white" />
                    </div>
                  </div>

                  {/* Violation details */}
                  <div className="flex-1 space-y-3 min-w-0">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <h4 className="font-bold text-neutral-100 truncate text-sm sm:text-base">
                          {violation.session?.candidate.fullName}
                        </h4>
                        <p className="text-neutral-400 text-xs truncate">
                          {violation.session?.candidate.email}
                        </p>
                      </div>

                      <span className="text-[10px] text-neutral-500 font-semibold shrink-0">
                        {new Date(violation.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {violation.reason.split('; ').map((reason, idx) => (
                        <span 
                          key={idx} 
                          className="text-[11px] font-bold bg-red-500/10 border border-red-500/20 text-red-400 px-2.5 py-0.5 rounded-lg flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          {reason}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2 flex items-center justify-between border-t border-white/5">
                      <span className="text-[11px] text-neutral-500">
                        Session ID: <code className="text-neutral-400 text-[10px] bg-neutral-900 px-1 py-0.5 rounded">{violation.sessionId.substring(0, 8)}...</code>
                      </span>

                      {/* Disqualify Button */}
                      {sessions.find((s) => s.id === violation.sessionId)?.isDisqualified ? (
                        <span className="text-xs text-red-400 font-bold flex items-center gap-1">
                          <Ban className="w-3.5 h-3.5" /> Disqualified
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            const parentSession = sessions.find((s) => s.id === violation.sessionId);
                            if (parentSession) {
                              setDisqualifyTarget(parentSession);
                              setDisqualifyReason('Repeated AI-flagged integrity violations.');
                            }
                          }}
                          className="h-8 px-3 rounded-lg bg-red-600/10 border border-red-500/20 hover:bg-red-600 hover:text-white hover:border-red-600 text-red-400 font-semibold text-xs transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" /> Disqualify Candidate
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Candidates List & Warning Tallies */}
        <div className="space-y-6">
          <h3 className="text-lg font-bold text-neutral-100 flex items-center gap-2">
            <User className="w-5 h-5 text-indigo-400" />
            Active Candidates
          </h3>

          <div className="glass rounded-2xl border border-white/5 divide-y divide-white/5 max-h-[80vh] overflow-y-auto pr-1 custom-scrollbar">
            {sessions.length === 0 ? (
              <div className="p-6 text-center text-neutral-500 text-xs">
                No active exam sessions yet.
              </div>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="p-4 space-y-3">
                  <div className="flex justify-between items-start gap-4">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-neutral-200 truncate">{s.candidate.fullName}</h4>
                      <p className="text-[11px] text-neutral-400 truncate">{s.candidate.email}</p>
                    </div>

                    {/* Status Badge */}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      s.isDisqualified
                        ? 'bg-red-500/10 border-red-500/20 text-red-400'
                        : s.submittedAt
                          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                          : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400 animate-pulse'
                    }`}>
                      {getSessionStatus(s)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-neutral-400">
                    <span>Warnings:</span>
                    <span className={`font-bold px-2 py-0.5 rounded-md border ${
                      s.violationLogs.length >= 4
                        ? 'bg-red-500/10 border-red-500/20 text-red-400 animate-bounce'
                        : s.violationLogs.length > 0
                          ? 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                          : 'bg-white/5 border-white/5 text-neutral-400'
                    }`}>
                      {s.violationLogs.length}
                    </span>
                  </div>

                  {/* Disqualify direct button if not disqualified */}
                  {!s.isDisqualified && !s.submittedAt && (
                    <button
                      onClick={() => {
                        setDisqualifyTarget(s);
                        setDisqualifyReason('Manual educator disqualification.');
                      }}
                      className="w-full h-8 rounded-lg bg-neutral-900 border border-white/5 hover:border-red-500/30 hover:bg-red-500/5 text-[11px] font-semibold text-neutral-400 hover:text-red-400 transition-all flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" /> Disqualify
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Disqualify Confirmation Modal Dialog */}
      {disqualifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="glass max-w-md w-full p-6 rounded-2xl border border-red-500/30 space-y-5 animate-scale-up">
            <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mx-auto">
              <Ban className="w-6 h-6 animate-pulse" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-lg font-bold text-neutral-100">Disqualify Candidate?</h3>
              <p className="text-neutral-400 text-xs max-w-xs mx-auto">
                Are you sure you want to disqualify <span className="text-neutral-200 font-bold">{disqualifyTarget.candidate.fullName}</span>? This will instantly kick them out of the exam.
              </p>
            </div>

            {modalError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[11px]">
                {modalError}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
                Disqualification Reason
              </label>
              <textarea
                value={disqualifyReason}
                onChange={(e) => setDisqualifyReason(e.target.value)}
                placeholder="Specify the cheating behavior or reason..."
                className="w-full min-h-[70px] p-3 text-xs bg-neutral-900/60 border border-white/5 rounded-xl text-neutral-200 focus:outline-none focus:border-indigo-500 placeholder-neutral-500"
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setDisqualifyTarget(null);
                  setDisqualifyReason('');
                  setModalError('');
                }}
                disabled={isSubmittingDisqualify}
                className="flex-1 h-10 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 font-medium text-xs transition-all cursor-pointer disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                onClick={submitDisqualification}
                disabled={isSubmittingDisqualify || !disqualifyReason.trim()}
                className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-red-600/40 text-white font-medium text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                {isSubmittingDisqualify ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Ban className="w-4 h-4" /> Disqualify
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Image Preview Lightbox */}
      {previewImage && (
        <div 
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm cursor-zoom-out animate-fade-in"
        >
          <div className="max-w-3xl w-full max-h-[85vh] overflow-hidden rounded-2xl border border-white/10 flex items-center justify-center bg-neutral-950 relative">
            <img 
              src={previewImage} 
              alt="High-res proctor violation screen capture" 
              className="w-full h-auto object-contain max-h-[85vh]"
            />
            <button 
              onClick={() => setPreviewImage(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-black/60 border border-white/10 text-neutral-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
