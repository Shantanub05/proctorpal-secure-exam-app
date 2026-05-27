'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../AuthContext';
import Link from 'next/link';
import { Plus, BookOpen, Clock, Calendar, MessageSquare, Monitor, Copy, Check, Loader } from 'lucide-react';

interface Exam {
  id: string;
  title: string;
  description: string | null;
  duration: number;
  createdAt: string;
  _count: {
    questions: number;
  };
}

export default function ExamsListPage() {
  const { token } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const fetchExams = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('Failed to fetch exams');
        const data = await response.json();
        setExams(data);
      } catch (e) {
        console.error('Error fetching exams', e);
      } finally {
        setIsLoading(false);
      }
    };

    if (token) fetchExams();
  }, [token]);

  const copyLink = (examId: string) => {
    const link = `${window.location.origin}/candidate/exam/setup?examId=${examId}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopiedId(examId);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <Loader className="w-6 h-6 text-primary animate-spin" />
        <span className="text-muted text-sm ml-2">Loading exams...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-card-border pb-5">
        <div>
          <h2 className="text-2xl font-black text-foreground">Exams Dashboard</h2>
          <p className="text-muted text-sm mt-1">Manage, create, and monitor exam sessions</p>
        </div>
        <Link
          href="/educator/create-exam"
          className="h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center gap-1.5 transition-all shadow-lg shadow-primary/20 active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create New Exam
        </Link>
      </div>

      {exams.length === 0 ? (
        <div className="bg-card border border-card-border rounded-2xl p-12 text-center flex flex-col items-center max-w-lg mx-auto mt-8">
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-primary mb-4">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-black text-foreground">No exams created yet</h3>
          <p className="text-muted text-sm mt-2 max-w-sm">
            Create your first proctored exam to invite candidates. Monitor their sessions in real-time.
          </p>
          <Link
            href="/educator/create-exam"
            className="mt-6 h-10 px-5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Exam
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {exams.map(exam => (
            <div key={exam.id} className="bg-card border border-card-border glow-primary rounded-2xl p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div className="space-y-2.5 min-w-0 flex-1">
                <h4 className="text-lg font-black text-foreground truncate">{exam.title}</h4>
                {exam.description && (
                  <p className="text-muted text-sm line-clamp-2 max-w-2xl">{exam.description}</p>
                )}
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted font-medium">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {exam.duration} Minutes
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {exam._count?.questions || 0} Questions
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Created {new Date(exam.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                <button
                  onClick={() => copyLink(exam.id)}
                  className="flex-1 md:flex-initial h-10 px-4 rounded-xl bg-background border border-card-border hover:border-primary/40 text-foreground font-medium text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  title="Copy Student Invite Link"
                >
                  {copiedId === exam.id ? (
                    <><Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!</>
                  ) : (
                    <><Copy className="w-3.5 h-3.5" /> Invite Link</>
                  )}
                </button>
                <Link
                  href={`/educator/proctor/${exam.id}`}
                  className="flex-1 md:flex-initial h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-primary/20 active:scale-95 cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Monitor Live
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
