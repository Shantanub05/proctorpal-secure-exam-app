'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../AuthContext';
import { BookOpen, AlertCircle, ArrowRight, Loader, Clock, HelpCircle } from 'lucide-react';

interface ExamDetails {
  id: string;
  title: string;
  description: string | null;
  duration: number;
  _count?: {
    questions: number;
  };
}

export default function CandidateDashboard() {
  const { token } = useAuth();
  const router = useRouter();

  const [examId, setExamId] = useState('');
  const [exam, setExam] = useState<ExamDetails | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleVerifyExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setExam(null);

    if (!examId.trim()) {
      setError('Please enter a valid Exam ID.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams/${examId.trim()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Exam not found. Check the ID and try again.');
      setExam(data);
    } catch (err: any) {
      setError(err.message || 'Connection error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleProceed = () => {
    if (exam) router.push(`/candidate/exam/setup?examId=${exam.id}`);
  };

  return (
    <div className="flex-1 max-w-4xl mx-auto w-full px-6 py-12 flex flex-col justify-center items-center">
      <div className="w-full max-w-md space-y-6">
        <div>
          <h2 className="text-2xl font-black text-foreground">Candidate Dashboard</h2>
          <p className="text-muted text-sm mt-1">Enter your exam code to start your proctored session</p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            {error}
          </div>
        )}

        {!exam && (
          <form onSubmit={handleVerifyExam} className="bg-card border border-card-border rounded-2xl p-6 space-y-4 shadow-sm">
            <div>
              <label className="block text-xs font-bold text-muted mb-1.5 uppercase tracking-wider">Exam Code / ID</label>
              <input
                type="text"
                required
                value={examId}
                onChange={e => setExamId(e.target.value)}
                placeholder="e.g. 8f6d7c8b-5a6b..."
                className="w-full px-4 py-2.5 bg-background border border-card-border rounded-xl text-foreground placeholder-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-lg shadow-primary/20"
            >
              {isLoading ? (
                <><Loader className="w-4 h-4 animate-spin" /> Verifying Exam...</>
              ) : (
                <>Verify Exam Code <ArrowRight className="w-4 h-4" /></>
              )}
            </button>
          </form>
        )}

        {exam && (
          <div className="bg-card border border-card-border glow-primary rounded-2xl p-6 space-y-5 shadow-sm">
            <div className="border-b border-card-border pb-4">
              <span className="text-xs bg-indigo-500/10 text-primary px-2.5 py-0.5 rounded-full font-bold border border-primary/20">
                Exam Verified
              </span>
              <h3 className="text-xl font-black text-foreground mt-2">{exam.title}</h3>
              {exam.description && <p className="text-muted text-sm mt-2 leading-relaxed">{exam.description}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm font-medium text-foreground">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-background border border-card-border">
                <Clock className="w-4 h-4 text-primary" />
                <span>{exam.duration} Minutes</span>
              </div>
              <div className="flex items-center gap-2 p-3 rounded-xl bg-background border border-card-border">
                <HelpCircle className="w-4 h-4 text-primary" />
                <span>Multiple Choice</span>
              </div>
            </div>

            <div className="pt-2 flex gap-3">
              <button
                onClick={() => setExam(null)}
                className="flex-1 h-11 rounded-xl bg-background border border-card-border hover:border-primary/40 text-foreground font-medium text-sm transition-all cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={handleProceed}
                className="flex-1 h-11 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-1.5 transition-all shadow-md shadow-primary/20 active:scale-95 cursor-pointer"
              >
                Proceed to Setup
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
