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
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) {
          throw new Error('Failed to fetch exams');
        }
        const data = await response.json();
        setExams(data);
      } catch (e) {
        console.error('Error fetching exams', e);
      } finally {
        setIsLoading(false);
      }
    };

    if (token) {
      fetchExams();
    }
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
        <Loader className="w-6 h-6 text-indigo-500 animate-spin" />
        <span className="text-neutral-400 text-sm ml-2">Loading exams...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/5 pb-5">
        <div>
          <h2 className="text-2xl font-bold text-neutral-100">Exams Dashboard</h2>
          <p className="text-neutral-400 text-sm mt-1">Manage, create, and monitor exam sessions</p>
        </div>
        <Link
          href="/educator/create-exam"
          className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm flex items-center gap-1.5 transition-all shadow-lg shadow-indigo-500/10 active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create New Exam
        </Link>
      </div>

      {exams.length === 0 ? (
        /* Empty State */
        <div className="glass rounded-2xl p-12 text-center border border-white/5 flex flex-col items-center max-w-lg mx-auto mt-8">
          <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-neutral-400 mb-4">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-neutral-200">No exams created yet</h3>
          <p className="text-neutral-400 text-sm mt-2 max-w-sm">
            Create your first proctored exam to invite candidates. You will be able to monitor their sessions in real-time.
          </p>
          <Link
            href="/educator/create-exam"
            className="mt-6 h-10 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Exam
          </Link>
        </div>
      ) : (
        /* List of Exams */
        <div className="grid grid-cols-1 gap-4">
          {exams.map((exam) => (
            <div key={exam.id} className="glass glow-primary rounded-2xl p-6 border border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div className="space-y-2.5 min-w-0 flex-1">
                <div className="flex items-center gap-3">
                  <h4 className="text-lg font-bold text-neutral-100 truncate">{exam.title}</h4>
                </div>
                {exam.description && (
                  <p className="text-neutral-400 text-sm line-clamp-2 max-w-2xl">{exam.description}</p>
                )}
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-neutral-500 font-medium">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-neutral-600" />
                    {exam.duration} Minutes
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5 text-neutral-600" />
                    {exam._count?.questions || 0} Questions
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-neutral-600" />
                    Created {new Date(exam.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                <button
                  onClick={() => copyLink(exam.id)}
                  className="flex-1 md:flex-initial h-10 px-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 hover:text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  title="Copy Student Invite Link"
                >
                  {copiedId === exam.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Invite Link
                    </>
                  )}
                </button>
                <Link
                  href={`/educator/proctor/${exam.id}`}
                  className="flex-1 md:flex-initial h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-500/10 active:scale-95 cursor-pointer"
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
