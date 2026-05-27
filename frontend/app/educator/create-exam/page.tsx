'use client';

import React, { useState } from 'react';
import { useAuth } from '../../AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2, Save, AlertCircle, Loader } from 'lucide-react';

interface QuestionInput {
  questionText: string;
  options: string[];
  correctOption: number;
}

export default function CreateExamPage() {
  const { token } = useAuth();
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState<number>(60);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [questions, setQuestions] = useState<QuestionInput[]>([
    { questionText: '', options: ['', '', '', ''], correctOption: 0 },
  ]);

  const handleQuestionTextChange = (qIndex: number, text: string) => {
    const updated = [...questions];
    updated[qIndex].questionText = text;
    setQuestions(updated);
  };

  const handleOptionTextChange = (qIndex: number, optIndex: number, text: string) => {
    const updated = [...questions];
    updated[qIndex].options[optIndex] = text;
    setQuestions(updated);
  };

  const addOption = (qIndex: number) => {
    const updated = [...questions];
    updated[qIndex].options.push('');
    setQuestions(updated);
  };

  const removeOption = (qIndex: number, optIndex: number) => {
    const updated = [...questions];
    if (updated[qIndex].options.length <= 2) {
      setError('A question must have at least 2 options.');
      return;
    }
    updated[qIndex].options.splice(optIndex, 1);
    if (updated[qIndex].correctOption >= updated[qIndex].options.length) {
      updated[qIndex].correctOption = 0;
    }
    setQuestions(updated);
  };

  const handleCorrectOptionChange = (qIndex: number, optIndex: number) => {
    const updated = [...questions];
    updated[qIndex].correctOption = optIndex;
    setQuestions(updated);
  };

  const addQuestion = () => {
    setQuestions([...questions, { questionText: '', options: ['', '', '', ''], correctOption: 0 }]);
  };

  const removeQuestion = (qIndex: number) => {
    if (questions.length <= 1) {
      setError('An exam must have at least 1 question.');
      return;
    }
    const updated = [...questions];
    updated.splice(qIndex, 1);
    setQuestions(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) { setError('Exam title is required.'); return; }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText.trim()) { setError(`Question ${i + 1} text is empty.`); return; }
      for (let j = 0; j < q.options.length; j++) {
        if (!q.options[j].trim()) { setError(`Option ${j + 1} in Question ${i + 1} is empty.`); return; }
      }
    }

    setIsLoading(true);

    try {
      const payload = {
        title,
        description: description || undefined,
        duration: Number(duration),
        questions: questions.map(q => ({
          questionText: q.questionText,
          options: q.options,
          correctOption: Number(q.correctOption),
        })),
      };

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Failed to create exam');
      router.push('/educator/exams');
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving exam.');
    } finally {
      setIsLoading(false);
    }
  };

  /* ── shared input class ── */
  const inputCls = 'w-full px-4 py-2.5 bg-background border border-card-border rounded-xl text-foreground placeholder-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all text-sm';

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex items-center gap-3 border-b border-card-border pb-5">
        <Link
          href="/educator/exams"
          className="w-10 h-10 rounded-xl bg-background border border-card-border flex items-center justify-center text-muted hover:text-foreground hover:border-primary/40 transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h2 className="text-2xl font-black text-foreground">Create New Exam</h2>
          <p className="text-muted text-sm mt-1">Add exam metadata and multiple choice questions</p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Exam metadata card */}
        <div className="bg-card border border-card-border rounded-2xl p-6 space-y-5 shadow-sm">
          <h3 className="text-lg font-black text-foreground">1. Exam Information</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-muted mb-1.5 uppercase tracking-wider">Exam Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="Enter the exam title"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-muted mb-1.5 uppercase tracking-wider">Duration (Minutes)</label>
              <input
                type="number"
                required
                min={1}
                value={duration}
                onChange={e => setDuration(Number(e.target.value))}
                placeholder="Duration in minutes"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-muted mb-1.5 uppercase tracking-wider">Description (Optional)</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe what this exam covers, any special instructions for candidates, etc."
              rows={3}
              className={inputCls}
            />
          </div>
        </div>

        {/* Questions Section */}
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-black text-foreground">2. Questions &amp; Answer Key</h3>
            <button
              type="button"
              onClick={addQuestion}
              className="h-9 px-3 rounded-xl bg-background border border-card-border hover:border-primary/50 text-foreground font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Question
            </button>
          </div>

          {questions.map((q, qIndex) => (
            <div key={qIndex} className="bg-card border border-card-border rounded-2xl p-6 space-y-5 shadow-sm">
              <div className="flex justify-between items-center border-b border-card-border pb-4">
                <span className="text-sm font-black text-primary">Question #{qIndex + 1}</span>
                <button
                  type="button"
                  onClick={() => removeQuestion(qIndex)}
                  className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all cursor-pointer"
                  title="Delete Question"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-muted uppercase tracking-wider mb-2">Question Text</label>
                <input
                  type="text"
                  required
                  value={q.questionText}
                  onChange={e => handleQuestionTextChange(qIndex, e.target.value)}
                  placeholder="Type your question here"
                  className={inputCls}
                />
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-bold text-muted uppercase tracking-wider">
                    Options — select radio button for correct answer
                  </label>
                  <button
                    type="button"
                    onClick={() => addOption(qIndex)}
                    className="text-xs text-primary hover:underline font-bold cursor-pointer"
                  >
                    + Add Option
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {q.options.map((opt, optIndex) => (
                    <div key={optIndex} className="flex items-center gap-3 relative">
                      <input
                        type="radio"
                        name={`correct-option-${qIndex}`}
                        checked={q.correctOption === optIndex}
                        onChange={() => handleCorrectOptionChange(qIndex, optIndex)}
                        className="w-4 h-4 accent-indigo-500 cursor-pointer"
                      />
                      <div className="flex-grow flex items-center relative">
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={e => handleOptionTextChange(qIndex, optIndex, e.target.value)}
                          placeholder={`Enter option ${optIndex + 1}`}
                          className="w-full pl-4 pr-10 py-2 bg-background border border-card-border rounded-xl text-foreground placeholder-muted focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeOption(qIndex, optIndex)}
                          className="absolute right-2 text-muted hover:text-red-400 transition-colors p-1.5 cursor-pointer"
                          title="Remove option"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Submit Actions */}
        <div className="flex justify-end items-center gap-4 border-t border-card-border pt-6">
          <Link
            href="/educator/exams"
            className="h-11 px-6 rounded-xl bg-background border border-card-border hover:border-primary/40 text-foreground font-bold text-sm flex items-center justify-center transition-all cursor-pointer"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isLoading}
            className="h-11 px-8 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-primary/20 active:scale-[0.98] disabled:opacity-50"
          >
            {isLoading ? (
              <><Loader className="w-4 h-4 animate-spin" /> Saving Exam...</>
            ) : (
              <><Save className="w-4 h-4" /> Save &amp; Deploy Exam</>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
