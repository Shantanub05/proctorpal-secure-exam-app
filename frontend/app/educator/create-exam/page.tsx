'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../AuthContext';
import {
  EDITORIAL_EASE,
  Reveal,
  SurfaceCard,
  TactileButton,
} from '../../components/MotionPrimitives';

interface QuestionInput {
  uid: string;
  questionText: string;
  options: string[];
  correctOption: number;
}

let questionUidCounter = 1;
function createEmptyQuestion(): QuestionInput {
  const uid = `q-${questionUidCounter}`;
  questionUidCounter += 1;
  return {
    uid,
    questionText: '',
    options: ['', '', '', ''],
    correctOption: 0,
  };
}

export default function CreateExamPage() {
  const { token } = useAuth();
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState<number>(60);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const [questions, setQuestions] = useState<QuestionInput[]>(() => [
    createEmptyQuestion(),
  ]);

  const handleQuestionTextChange = (qIndex: number, text: string) => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex ? { ...q, questionText: text } : q
      )
    );
  };

  const handleOptionTextChange = (
    qIndex: number,
    optIndex: number,
    text: string
  ) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOptions = [...q.options];
        nextOptions[optIndex] = text;
        return { ...q, options: nextOptions };
      })
    );
  };

  const addOption = (qIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex ? { ...q, options: [...q.options, ''] } : q
      )
    );
  };

  const removeOption = (qIndex: number, optIndex: number) => {
    const targetQuestion = questions[qIndex];
    if (!targetQuestion || targetQuestion.options.length <= 2) {
      setError('A question must have at least 2 options.');
      return;
    }
    setError('');
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOptions = q.options.filter((_, oIdx) => oIdx !== optIndex);
        const nextCorrect =
          q.correctOption === optIndex
            ? 0
            : q.correctOption > optIndex
              ? q.correctOption - 1
              : q.correctOption;
        return {
          ...q,
          options: nextOptions,
          correctOption: nextCorrect,
        };
      })
    );
  };

  const handleCorrectOptionChange = (qIndex: number, optIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex ? { ...q, correctOption: optIndex } : q
      )
    );
  };

  const addQuestion = () => {
    setError('');
    setQuestions((prev) => [...prev, createEmptyQuestion()]);
  };

  const removeQuestion = (qIndex: number) => {
    if (questions.length <= 1) {
      setError('An exam must have at least 1 question.');
      return;
    }
    setError('');
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Exam title is required.');
      return;
    }

    if (!Number.isFinite(duration) || duration < 1) {
      setError('Duration must be at least 1 minute.');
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
        title: title.trim(),
        description: description.trim() ? description.trim() : undefined,
        duration: Number(duration),
        questions: questions.map((q) => ({
          questionText: q.questionText.trim(),
          options: q.options.map((opt) => opt.trim()),
          correctOption: Number(q.correctOption),
        })),
      };

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message || 'Failed to create exam');
      }
      router.push('/educator/exams');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error occurred while saving exam.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-surface border border-border rounded-lg text-foreground placeholder:text-muted-subtle focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-colors text-sm';

  return (
    <div className="space-y-6">
      {/* Header */}
      <Reveal immediate>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
          <div className="flex items-start sm:items-center gap-3.5">
            <Link
              href="/educator/exams"
              aria-label="Back to Exams Dashboard"
              className="w-10 h-10 rounded-lg bg-surface border border-border hover:border-border-strong hover:bg-surface-subtle flex items-center justify-center text-muted hover:text-foreground transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Assessment Builder
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Create New Exam
              </h1>
              <p className="text-sm text-muted mt-0.5">
                Configure assessment metadata and author verified answer keys.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border text-xs font-mono font-medium text-foreground tabular-nums">
              <FileText className="w-3.5 h-3.5 text-primary" />
              {questions.length}{' '}
              {questions.length === 1 ? 'Question' : 'Questions'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-border text-xs font-mono font-medium text-foreground tabular-nums">
              <Clock className="w-3.5 h-3.5 text-muted-subtle" />
              {duration || 0} min
            </span>
          </div>
        </div>
      </Reveal>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: EDITORIAL_EASE }}
            role="alert"
            className="p-4 rounded-xl bg-danger-tint border border-danger-border text-danger text-sm flex items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Part 1: Exam Metadata Panel */}
        <Reveal immediate delay={0.04}>
          <SurfaceCard className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3.5">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  1. Exam Metadata
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Visible to candidates on the pre-exam verification screen.
                </p>
              </div>
              <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-surface-subtle border border-border text-muted">
                Required
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="md:col-span-2">
                <label
                  htmlFor="exam-title"
                  className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5"
                >
                  Exam Title
                </label>
                <input
                  id="exam-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., CS 301 — Distributed Systems Midterm"
                  className={inputCls}
                />
              </div>

              <div>
                <label
                  htmlFor="exam-duration"
                  className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5"
                >
                  Duration (Minutes)
                </label>
                <input
                  id="exam-duration"
                  type="number"
                  required
                  min={1}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  placeholder="60"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="exam-description"
                className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5"
              >
                Description &amp; Candidate Instructions (Optional)
              </label>
              <textarea
                id="exam-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Outline topics covered, allowed materials, or integrity rules..."
                rows={3}
                className={inputCls}
              />
            </div>
          </SurfaceCard>
        </Reveal>

        {/* Part 2: Questions & Answer Key */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground">
                2. Questions &amp; Answer Key
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Mark the verified correct option for each multiple-choice item.
              </p>
            </div>

            <TactileButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={addQuestion}
            >
              <Plus className="w-3.5 h-3.5 text-primary" />
              <span>Add Question</span>
            </TactileButton>
          </div>

          <AnimatePresence initial={false}>
            {questions.map((q, qIndex) => (
              <motion.div
                key={q.uid}
                layout={!shouldReduceMotion}
                initial={
                  shouldReduceMotion
                    ? { opacity: 1 }
                    : { opacity: 0, y: 12, scale: 0.99 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -8, scale: 0.985 }
                }
                transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
              >
                <SurfaceCard className="p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between border-b border-border pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-primary-tint border border-primary/20 text-primary font-mono text-xs font-bold tabular-nums">
                        Question #{qIndex + 1}
                      </span>
                      <span className="text-xs text-muted font-mono tabular-nums">
                        {q.options.length} options
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeQuestion(qIndex)}
                      title="Remove Question"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface border border-border hover:bg-danger-tint hover:border-danger-border hover:text-danger text-muted text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor={`q-text-${q.uid}`}
                      className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5"
                    >
                      Question Prompt
                    </label>
                    <input
                      id={`q-text-${q.uid}`}
                      type="text"
                      required
                      value={q.questionText}
                      onChange={(e) =>
                        handleQuestionTextChange(qIndex, e.target.value)
                      }
                      placeholder="Enter the question statement..."
                      className={inputCls}
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                        Answer Choices — Select Correct Answer
                      </span>
                      <button
                        type="button"
                        onClick={() => addOption(qIndex)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Option</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {q.options.map((opt, optIndex) => {
                        const isCorrect = q.correctOption === optIndex;
                        const optionLabel = String.fromCharCode(65 + optIndex);

                        return (
                          <div
                            key={`${q.uid}-opt-${optIndex}`}
                            className={`flex items-center gap-2.5 p-2 rounded-xl border transition-colors ${
                              isCorrect
                                ? 'bg-success-tint/60 border-success-border'
                                : 'bg-surface-subtle/50 border-border'
                            }`}
                          >
                            <button
                              type="button"
                              role="radio"
                              aria-checked={isCorrect}
                              aria-label={`Mark option ${optionLabel} as correct answer`}
                              onClick={() =>
                                handleCorrectOptionChange(qIndex, optIndex)
                              }
                              className={`inline-flex items-center justify-center gap-1 h-8 px-2.5 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer shrink-0 ${
                                isCorrect
                                  ? 'bg-success text-white border-success'
                                  : 'bg-surface text-muted border-border hover:border-border-strong hover:text-foreground'
                              }`}
                            >
                              {isCorrect && (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{optionLabel}</span>
                            </button>

                            <input
                              type="text"
                              required
                              aria-label={`Question ${qIndex + 1} Option ${optionLabel}`}
                              value={opt}
                              onChange={(e) =>
                                handleOptionTextChange(
                                  qIndex,
                                  optIndex,
                                  e.target.value
                                )
                              }
                              placeholder={`Option ${optionLabel}`}
                              className="flex-1 min-w-0 px-3 py-1.5 bg-surface border border-border rounded-lg text-foreground placeholder:text-muted-subtle focus:outline-none focus:border-primary text-xs sm:text-sm"
                            />

                            <button
                              type="button"
                              onClick={() => removeOption(qIndex, optIndex)}
                              title="Remove option"
                              aria-label={`Remove option ${optionLabel}`}
                              className="p-1.5 rounded-lg text-muted-subtle hover:text-danger hover:bg-danger-tint transition-colors cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </SurfaceCard>
              </motion.div>
            ))}
          </AnimatePresence>

          <div className="flex justify-center pt-1">
            <TactileButton
              type="button"
              variant="secondary"
              size="md"
              onClick={addQuestion}
              className="w-full sm:w-auto"
            >
              <Plus className="w-4 h-4 text-primary" />
              <span>Add Another Question</span>
            </TactileButton>
          </div>
        </div>

        {/* Action Footer */}
        <SurfaceCard className="p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sticky bottom-4 z-20 shadow-sm">
          <p className="text-xs text-muted">
            Ready to publish{' '}
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {questions.length}
            </span>{' '}
            {questions.length === 1 ? 'question' : 'questions'} with{' '}
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {duration || 0}m
            </span>{' '}
            time limit.
          </p>

          <div className="flex items-center gap-3">
            <Link
              href="/educator/exams"
              className="flex-1 sm:flex-initial h-10 px-5 rounded-lg bg-surface border border-border hover:border-border-strong hover:bg-surface-subtle text-foreground font-semibold text-sm inline-flex items-center justify-center transition-colors"
            >
              Cancel
            </Link>
            <TactileButton
              type="submit"
              variant="primary"
              size="md"
              disabled={isLoading}
              className="flex-1 sm:flex-initial h-10 px-6"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Exam...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save &amp; Deploy Exam</span>
                </>
              )}
            </TactileButton>
          </div>
        </SurfaceCard>
      </form>
    </div>
  );
}
