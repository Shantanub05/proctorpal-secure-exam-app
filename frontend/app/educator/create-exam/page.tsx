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

  // Initialize with one default question containing 4 blank options
  const [questions, setQuestions] = useState<QuestionInput[]>([
    {
      questionText: '',
      options: ['', '', '', ''],
      correctOption: 0,
    },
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
    // Reset correct option if it was deleted or invalid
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
    setQuestions([
      ...questions,
      {
        questionText: '',
        options: ['', '', '', ''],
        correctOption: 0,
      },
    ]);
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

    // Client-side validations
    if (!title.trim()) {
      setError('Exam title is required.');
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.questionText.trim()) {
        setError(`Question ${i + 1} text is empty.`);
        return;
      }
      for (let j = 0; j < q.options.length; j++) {
        if (!q.options[j].trim()) {
          setError(`Option ${j + 1} in Question ${i + 1} is empty.`);
          return;
        }
      }
    }

    setIsLoading(true);

    try {
      const payload = {
        title,
        description: description || undefined,
        duration: Number(duration),
        questions: questions.map((q) => ({
          questionText: q.questionText,
          options: q.options,
          correctOption: Number(q.correctOption),
        })),
      };

      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to create exam');
      }

      router.push('/educator/exams');
    } catch (err: any) {
      setError(err.message || 'Error occurred while saving exam.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex items-center gap-3 border-b border-white/5 pb-5">
        <Link
          href="/educator/exams"
          className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h2 className="text-2xl font-bold text-neutral-100 font-sans">Create New Exam</h2>
          <p className="text-neutral-400 text-sm mt-1">Add exam metadata and multiple choice questions</p>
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
        <div className="glass rounded-2xl p-6 border border-white/5 space-y-5">
          <h3 className="text-lg font-semibold text-neutral-200">1. Exam Information</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-neutral-300 mb-2">Exam Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Midterm Physics Examination"
                className="w-full px-4 py-3 bg-neutral-900/60 border border-white/5 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-2">Duration (Minutes)</label>
              <input
                type="number"
                required
                min={1}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                placeholder="60"
                className="w-full px-4 py-3 bg-neutral-900/60 border border-white/5 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">Exam Description (Optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. This exam covers chapters 1-4. Real-time webcam proctoring is enabled."
              rows={3}
              className="w-full px-4 py-3 bg-neutral-900/60 border border-white/5 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm"
            />
          </div>
        </div>

        {/* Questions Section */}
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold text-neutral-200">2. Questions & Answer Key</h3>
            <button
              type="button"
              onClick={addQuestion}
              className="h-9 px-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-200 font-medium text-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Question
            </button>
          </div>

          {questions.map((q, qIndex) => (
            <div key={qIndex} className="glass rounded-2xl p-6 border border-white/5 space-y-5 relative">
              <div className="flex justify-between items-center border-b border-white/5 pb-4">
                <span className="text-sm font-bold text-indigo-400">Question #{qIndex + 1}</span>
                <button
                  type="button"
                  onClick={() => removeQuestion(qIndex)}
                  className="p-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 hover:border-red-500/30 transition-all cursor-pointer"
                  title="Delete Question"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Question Text */}
              <div>
                <label className="block text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-2">
                  Question Text
                </label>
                <input
                  type="text"
                  required
                  value={q.questionText}
                  onChange={(e) => handleQuestionTextChange(qIndex, e.target.value)}
                  placeholder="e.g. Which of the following is a vector quantity?"
                  className="w-full px-4 py-3 bg-neutral-900/60 border border-white/5 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-sm"
                />
              </div>

              {/* Options */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Options (Select radio button next to the correct answer)
                  </label>
                  <button
                    type="button"
                    onClick={() => addOption(qIndex)}
                    className="text-xs text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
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
                        className="w-4 h-4 text-indigo-600 border-white/10 bg-neutral-950 focus:ring-indigo-500 cursor-pointer"
                      />
                      <div className="flex-grow flex items-center relative">
                        <input
                          type="text"
                          required
                          value={opt}
                          onChange={(e) => handleOptionTextChange(qIndex, optIndex, e.target.value)}
                          placeholder={`Option ${optIndex + 1}`}
                          className="w-full pl-4 pr-10 py-2.5 bg-neutral-900/40 border border-white/5 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeOption(qIndex, optIndex)}
                          className="absolute right-2 text-neutral-500 hover:text-red-400 transition-colors p-1.5 cursor-pointer"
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
        <div className="flex justify-end items-center gap-4 border-t border-white/5 pt-6">
          <Link
            href="/educator/exams"
            className="h-11 px-6 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-300 hover:text-white font-medium text-sm flex items-center justify-center transition-all cursor-pointer"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isLoading}
            className="h-11 px-8 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-medium text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-indigo-500/10 hover:shadow-indigo-500/20 active:scale-[0.98] disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                Saving Exam...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save and Deploy Exam
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
