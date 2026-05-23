'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/app/AuthContext';
import { Camera, CameraOff, AlertCircle, ArrowRight, ShieldCheck, Loader, Play } from 'lucide-react';
import Webcam from 'react-webcam';

export default function ExamSetupPage() {
  const { token } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const examId = searchParams.get('examId');

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!examId) {
      router.push('/candidate/dashboard');
      return;
    }

    const fetchExam = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/exams/${examId}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) {
          throw new Error('Failed to load exam details');
        }
        const data = await response.json();
        setExamTitle(data.title);
      } catch (e) {
        setError('Error loading exam information.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchExam();
  }, [examId, token, router]);

  const requestCameraPermission = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      // Stop the stream tracks immediately (just checking for permission)
      stream.getTracks().forEach((track) => track.stop());
      setHasPermission(true);
      setError('');
    } catch (e) {
      console.error('Camera access denied', e);
      setHasPermission(false);
      setError('Webcam access was denied. You must grant camera permission to take this exam.');
    }
  };

  const handleStartExam = async () => {
    if (!hasPermission) {
      setError('Please allow camera permissions first.');
      return;
    }

    setIsStarting(true);
    setError('');

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/sessions/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ examId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to start exam session.');
      }

      // Enter fullscreen before routing if supported
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch (fsErr) {
        console.warn('Could not force fullscreen', fsErr);
      }

      router.push(`/candidate/exam/${data.id}`);
    } catch (err: any) {
      setError(err.message || 'Error occurred starting session.');
      setIsStarting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-grow flex justify-center items-center bg-neutral-950">
        <Loader className="w-8 h-8 text-indigo-500 animate-spin" />
        <span className="text-neutral-400 text-sm ml-3">Loading setup...</span>
      </div>
    );
  }

  return (
    <div className="flex-grow max-w-4xl mx-auto w-full px-6 py-12 flex flex-col md:flex-row gap-8 items-center md:items-stretch">
      {/* Instructions & Controls column */}
      <div className="flex-1 flex flex-col justify-between space-y-6">
        <div className="space-y-4">
          <div>
            <span className="text-xs bg-indigo-500/10 text-indigo-400 px-2.5 py-0.5 rounded-full font-medium border border-indigo-500/20">
              Exam System Check
            </span>
            <h2 className="text-3xl font-extrabold text-neutral-100 mt-2">{examTitle}</h2>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              {error}
            </div>
          )}

          {/* Proctoring Rules */}
          <div className="glass rounded-xl p-5 border border-white/5 space-y-4">
            <h3 className="font-semibold text-sm text-neutral-200 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-400" />
              Proctoring Integrity Rules
            </h3>
            <ul className="text-sm text-neutral-400 space-y-2.5 list-disc pl-4 leading-relaxed">
              <li>
                <strong>Webcam stream:</strong> The front camera must remain on throughout the exam. AWS AI Rekognition will process frames to detect objects/phones or multiple people.
              </li>
              <li>
                <strong>Tab Lockdown:</strong> Navigating away from this tab (blur events) or minimizing the screen will flag a warning. Exceeding warnings will result in auto-submission or disqualification.
              </li>
              <li>
                <strong>Fullscreen:</strong> Fullscreen mode is mandatory. Exiting fullscreen triggers a violation log.
              </li>
              <li>
                <strong>Environment:</strong> Take the exam in a well-lit, quiet room with no other people present.
              </li>
            </ul>
          </div>
        </div>

        {/* Start button */}
        <div className="pt-4">
          {hasPermission ? (
            <button
              onClick={handleStartExam}
              disabled={isStarting}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-medium text-sm flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-indigo-500/20 active:scale-[0.98] cursor-pointer"
            >
              {isStarting ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  Initiating Secure Session...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Enter Fullscreen & Start Exam
                </>
              )}
            </button>
          ) : (
            <button
              onClick={requestCameraPermission}
              className="w-full h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm flex items-center justify-center gap-1.5 transition-all shadow-lg shadow-indigo-500/20 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Verify Camera Access
            </button>
          )}
        </div>
      </div>

      {/* Webcam preview column */}
      <div className="w-full md:w-80 flex flex-col justify-center items-center">
        <div className="w-full aspect-[4/3] rounded-2xl border border-white/5 bg-neutral-900/60 overflow-hidden relative flex flex-col items-center justify-center text-center p-6 glass">
          {hasPermission ? (
            <Webcam
              audio={false}
              screenshotFormat="image/png"
              className="w-full h-full object-cover"
              videoConstraints={{ width: 640, height: 480, facingMode: 'user' }}
            />
          ) : (
            <>
              <div className="w-12 h-12 rounded-full bg-neutral-800 flex items-center justify-center text-neutral-500 mb-3 border border-white/5">
                <CameraOff className="w-6 h-6" />
              </div>
              <p className="text-xs font-semibold text-neutral-300">Camera Feed Offline</p>
              <p className="text-[10px] text-neutral-500 mt-1 max-w-[200px]">
                Please click "Verify Camera Access" to authorize your webcam for verification.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
