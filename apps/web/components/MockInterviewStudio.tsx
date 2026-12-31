'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Lock,
  Trophy,
  RotateCcw,
  History,
  Flag,
  Play,
  ArrowRight,
  MessageSquare,
  Video,
  VideoOff,
  ShieldCheck,
  ShieldAlert,
  Maximize2,
  Clock,
  LogOut,
  Eye,
  Users,
  Camera,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { formatRelativeTime } from '@/lib/utils';
import {
  buildProctoringReport,
  DIFFICULTY_META,
  PROCTORING_PENALTIES,
  ROUND_MODE_META,
  type InterviewDifficulty,
  type InterviewRoundMode,
  type InterviewScorecard,
  type InterviewSessionRecord,
  type InterviewTurnMessage,
  type ProctoringEvent,
  type ProctoringEventType,
  type ProctoringReport,
} from '@/lib/career-types';
import {
  createProctoringVisionEngine,
  type FaceFocusState,
  type VisionEngine,
  type VisionMode,
} from '@/lib/proctoring-vision';
import { ProctoringIntegrityCard } from '@/components/ProctoringIntegrityCard';
import { useAuth } from '@/components/AuthProvider';
import { useUnifiedProfile } from '@/components/UnifiedProfileProvider';

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type StudioView = 'setup' | 'live' | 'scorecard';

interface JobOption {
  id: string;
  title: string;
  company_name: string;
}

export interface MockInterviewStudioProps {
  initialRole?: string;
  initialCompany?: string;
  initialJd?: string;
  initialJobId?: string;
}

const QUESTION_TIMER_SECONDS = 120;
const VOICE_PAUSE_MS = 2500;

export function MockInterviewStudio({
  initialRole,
  initialCompany,
  initialJd,
  initialJobId,
}: MockInterviewStudioProps) {
  const { user, plan, isPaid, isConfigured, openAuthModal } = useAuth();
  const hasPlacementComplete = isPaid && plan === 'placement_complete';
  const { profile } = useUnifiedProfile();

  const [view, setView] = useState<StudioView>('setup');
  const [targetRole, setTargetRole] = useState(
    initialRole || profile.basics.targetRole || 'Software Engineer Fresher'
  );
  const [companyName, setCompanyName] = useState(initialCompany || '');
  const [jdText, setJdText] = useState(initialJd || '');
  const [selectedJobId, setSelectedJobId] = useState<string>(initialJobId || '');
  const [roundMode, setRoundMode] = useState<InterviewRoundMode>('full_mix');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>('medium');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recentJobs, setRecentJobs] = useState<JobOption[]>([]);

  const [sessions, setSessions] = useState<InterviewSessionRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [activeSession, setActiveSession] = useState<InterviewSessionRecord | null>(null);
  const [scorecard, setScorecard] = useState<InterviewScorecard | null>(null);
  const [activeReport, setActiveReport] = useState<ProctoringReport | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [sampleCompleted, setSampleCompleted] = useState(false);
  const [instantFeedback, setInstantFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Voice synthesis & recognition
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [pauseReadyHint, setPauseReadyHint] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Mandatory Pre-Flight Hardware Gate (Camera + Mic)
  const [cameraReady, setCameraReady] = useState(false);
  const [micReady, setMicReady] = useState(false);
  const [hardwareError, setHardwareError] = useState<string | null>(null);
  const [checkingHardware, setCheckingHardware] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioRafRef = useRef<number | null>(null);

  // Proctoring State
  const [focusState, setFocusState] = useState<FaceFocusState>('initializing');
  const [visionMode, setVisionMode] = useState<VisionMode>('hardware_only');
  const [proctoringEvents, setProctoringEvents] = useState<ProctoringEvent[]>([]);
  const [integrityScore, setIntegrityScore] = useState(100);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);
  const [timerLeft, setTimerLeft] = useState(QUESTION_TIMER_SECONDS);

  const proctoringEventsRef = useRef<ProctoringEvent[]>([]);
  const visionModeRef = useRef<VisionMode>('hardware_only');
  const visionEngineRef = useRef<VisionEngine | null>(null);
  const visionIntervalRef = useRef<number | null>(null);
  const warningTimerRef = useRef<number | null>(null);
  const enteredFullscreenRef = useRef(false);
  const lastTabStrikeRef = useRef(0);
  const lastVisionStrikeRef = useRef<Record<string, number>>({});
  const missingSinceRef = useRef<number | null>(null);
  const awaySinceRef = useRef<number | null>(null);

  // Hydrate URL query handoff props cleanly
  useEffect(() => {
    if (initialRole) setTargetRole(initialRole);
    if (initialCompany) setCompanyName(initialCompany);
    if (initialJd) setJdText(initialJd);
    if (initialJobId) {
      setSelectedJobId(initialJobId);
      if (!initialJd) {
        fetch(`/api/jobs/${encodeURIComponent(initialJobId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.job?.jd_text) setJdText(String(d.job.jd_text).slice(0, 4500));
            if (d?.job?.title && !initialRole) setTargetRole(String(d.job.title));
            if (d?.job?.company_name && !initialCompany) setCompanyName(String(d.job.company_name));
          })
          .catch(() => {});
      }
    }
  }, [initialRole, initialCompany, initialJd, initialJobId]);

  useEffect(() => {
    if (!initialRole && profile.basics.targetRole && !targetRole) {
      setTargetRole(profile.basics.targetRole);
    }
  }, [initialRole, profile.basics.targetRole, targetRole]);

  // Attach active MediaStream cleanly to whichever video element is mounted
  const bindStreamToVideos = useCallback((stream: MediaStream | null) => {
    for (const el of [previewVideoRef.current, liveVideoRef.current]) {
      if (!el) continue;
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      if (stream) {
        void el.play().catch(() => {});
      }
    }
  }, []);

  useEffect(() => {
    bindStreamToVideos(streamRef.current);
  }, [view, cameraReady, bindStreamToVideos]);

  const stopVisionLoop = useCallback(() => {
    if (visionIntervalRef.current !== null) {
      window.clearInterval(visionIntervalRef.current);
      visionIntervalRef.current = null;
    }
    if (visionEngineRef.current) {
      visionEngineRef.current.dispose();
      visionEngineRef.current = null;
    }
    missingSinceRef.current = null;
    awaySinceRef.current = null;
  }, []);

  const stopAllMedia = useCallback(
    (exitFullscreen = true) => {
      stopVisionLoop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsSpeaking(false);
      try {
        recRef.current?.stop();
      } catch {
        // Ignore
      }
      recRef.current = null;
      setIsListening(false);
      setInterimText('');
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
      if (audioRafRef.current !== null) {
        cancelAnimationFrame(audioRafRef.current);
        audioRafRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore
          }
        });
        streamRef.current = null;
      }
      bindStreamToVideos(null);
      setCameraReady(false);
      setMicReady(false);
      setMicLevel(0);
      setFullscreenBlocked(false);
      enteredFullscreenRef.current = false;
      if (exitFullscreen && typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    },
    [bindStreamToVideos, stopVisionLoop]
  );

  // Stop hardware on unmount (camera LED must NEVER stay stuck on)
  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      if (warningTimerRef.current !== null) window.clearTimeout(warningTimerRef.current);
      stopAllMedia(true);
    };
  }, [stopAllMedia]);

  const requestHardwareCheck = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setHardwareError(
        'Camera and microphone APIs are unavailable in this browser. Please open FresherATS in Chrome or Edge over HTTPS.'
      );
      setCameraReady(false);
      setMicReady(false);
      return;
    }

    setCheckingHardware(true);
    setHardwareError(null);

    // Stop any previous stale stream first
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioRafRef.current !== null) {
      cancelAnimationFrame(audioRafRef.current);
      audioRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: { echoCancellation: true, noiseSuppression: true },
      });

      const vTracks = stream.getVideoTracks().filter((t) => t.readyState === 'live');
      const aTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (vTracks.length === 0 || aTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setCameraReady(vTracks.length > 0);
        setMicReady(aTracks.length > 0);
        setHardwareError(
          'Both a live Camera and Microphone are required to start a proctored interview.'
        );
        return;
      }

      streamRef.current = stream;
      setCameraReady(true);
      setMicReady(true);
      bindStreamToVideos(stream);

      // Listen for unexpected disconnect mid-check / mid-interview
      vTracks[0].addEventListener('ended', () => {
        setCameraReady(false);
        setHardwareError('Camera stream disconnected. Please reconnect and retry.');
      });
      aTracks[0].addEventListener('ended', () => {
        setMicReady(false);
        setHardwareError('Microphone stream disconnected. Please reconnect and retry.');
      });

      // Live Web Audio API mic level bar
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i += 1) sum += dataArray[i];
            const avg = sum / Math.max(1, dataArray.length);
            setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
            audioRafRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // Mic level meter optional if AudioContext restricted
      }
    } catch (err) {
      setCameraReady(false);
      setMicReady(false);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setHardwareError(
          'Camera/Microphone access denied. Click the lock/camera icon in your browser address bar, set Camera & Microphone to Allow, then click Retry Camera & Mic.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setHardwareError(
          'No camera or microphone detected. Connect a working webcam and mic to take the proctored interview.'
        );
      } else {
        setHardwareError(
          'Could not start camera and microphone. Close other apps using your webcam (Zoom/Meet) and click Retry.'
        );
      }
    } finally {
      setCheckingHardware(false);
    }
  }, [bindStreamToVideos]);

  // Proctoring strike logger (with short per-type debounce so bubbling/double events never double-penalize)
  const lastStrikeByTypeRef = useRef<Record<string, number>>({});
  const logStrike = useCallback((type: ProctoringEventType, label: string) => {
    const now = Date.now();
    const minGap =
      type === 'paste_attempt' || type === 'copy_attempt' || type === 'devtools_attempt'
        ? 500
        : 0;
    if (minGap > 0 && now - (lastStrikeByTypeRef.current[type] ?? 0) < minGap) {
      return;
    }
    lastStrikeByTypeRef.current[type] = now;
    const penalty = PROCTORING_PENALTIES[type];
    const ev: ProctoringEvent = {
      type,
      label,
      penalty,
      timestamp: new Date().toISOString(),
    };
    const next = [...proctoringEventsRef.current, ev].slice(-100);
    proctoringEventsRef.current = next;
    setProctoringEvents(next);
    const report = buildProctoringReport(next, visionModeRef.current);
    setIntegrityScore(report.integrity_score);
    setWarningBanner(`Warning: ${label} detected and logged (-${penalty} Integrity).`);
    if (warningTimerRef.current !== null) window.clearTimeout(warningTimerRef.current);
    warningTimerRef.current = window.setTimeout(() => setWarningBanner(null), 5500);
  }, []);

  // Load recent jobs & past history
  useEffect(() => {
    fetch('/api/jobs?limit=8&hideTraps=true')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.jobs)) {
          setRecentJobs(
            d.jobs.slice(0, 8).map((j: JobOption) => ({
              id: j.id,
              title: j.title,
              company_name: j.company_name,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  const loadHistory = useCallback(async () => {
    if (isConfigured && !user) return;
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/interview/sessions', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setSessions((data.sessions ?? []) as InterviewSessionRecord[]);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, [isConfigured, user]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeSession?.messages?.length, sending]);

  // Reset per-question countdown when question count changes during live room
  useEffect(() => {
    if (view === 'live' && !sampleCompleted) {
      setTimerLeft(QUESTION_TIMER_SECONDS);
    }
  }, [view, activeSession?.messages?.length, sampleCompleted]);

  useEffect(() => {
    if (view !== 'live' || sampleCompleted) return;
    const id = window.setInterval(() => {
      setTimerLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, sampleCompleted]);

  // Active Proctoring Listeners (Fullscreen exit, Tab switch / Blur, Copy / Paste / Right-click / DevTools)
  useEffect(() => {
    if (view !== 'live' || sampleCompleted) return;

    const handleTabSwitch = (reason: string) => {
      const now = Date.now();
      if (now - lastTabStrikeRef.current < 900) return;
      lastTabStrikeRef.current = now;
      logStrike('tab_switch', reason);
    };

    const onVisibility = () => {
      if (document.hidden) handleTabSwitch('Tab switch / minimized window');
    };
    const onBlur = () => {
      handleTabSwitch('Window focus loss');
    };
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        enteredFullscreenRef.current = true;
        setFullscreenBlocked(false);
      } else if (enteredFullscreenRef.current) {
        setFullscreenBlocked(true);
        logStrike('fullscreen_exit', 'Exited fullscreen mode');
      }
    };
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    const onCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      logStrike('copy_attempt', 'Blocked copy attempt');
    };
    const onPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      logStrike('paste_attempt', 'Blocked paste attempt');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      if (key === 'f12') {
        e.preventDefault();
        logStrike('devtools_attempt', 'Blocked DevTools shortcut (F12)');
      } else if (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) {
        e.preventDefault();
        logStrike('devtools_attempt', 'Blocked DevTools shortcut');
      } else if (ctrlOrMeta && key === 'u') {
        e.preventDefault();
        logStrike('devtools_attempt', 'Blocked view-source shortcut');
      } else if (ctrlOrMeta && key === 'v') {
        e.preventDefault();
        logStrike('paste_attempt', 'Blocked Ctrl+V paste attempt');
      } else if (ctrlOrMeta && key === 'c') {
        e.preventDefault();
        logStrike('copy_attempt', 'Blocked Ctrl+C copy attempt');
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown, true);

    // Initialize client-side Face & Gaze Presence Engine (~750ms polling)
    let cancelled = false;
    setFocusState('initializing');
    createProctoringVisionEngine().then((engine) => {
      if (cancelled) {
        engine.dispose();
        return;
      }
      visionEngineRef.current = engine;
      visionModeRef.current = engine.mode;
      setVisionMode(engine.mode);
      if (engine.mode === 'hardware_only') {
        setFocusState('hardware_only');
        return;
      }
      visionIntervalRef.current = window.setInterval(() => {
        const video = liveVideoRef.current;
        if (!video || !visionEngineRef.current) return;
        const now = performance.now();
        const state = visionEngineRef.current.detect(video, now);
        setFocusState(state);

        if (state === 'missing') {
          awaySinceRef.current = null;
          if (missingSinceRef.current === null) missingSinceRef.current = Date.now();
          else if (Date.now() - missingSinceRef.current > 3000) {
            const last = lastVisionStrikeRef.current.face_missing ?? 0;
            if (Date.now() - last > 8000) {
              lastVisionStrikeRef.current.face_missing = Date.now();
              logStrike('face_missing', 'Face missing from frame (>3s)');
            }
          }
        } else if (state === 'multiple') {
          missingSinceRef.current = null;
          awaySinceRef.current = null;
          const last = lastVisionStrikeRef.current.multi_face ?? 0;
          if (Date.now() - last > 8000) {
            lastVisionStrikeRef.current.multi_face = Date.now();
            logStrike('multi_face', 'Multiple faces detected in frame');
          }
        } else if (state === 'away') {
          missingSinceRef.current = null;
          if (awaySinceRef.current === null) awaySinceRef.current = Date.now();
          else if (Date.now() - awaySinceRef.current > 3500) {
            const last = lastVisionStrikeRef.current.look_away ?? 0;
            if (Date.now() - last > 8000) {
              lastVisionStrikeRef.current.look_away = Date.now();
              logStrike('look_away', 'Sustained look-away detected (>3.5s)');
            }
          }
        } else {
          missingSinceRef.current = null;
          awaySinceRef.current = null;
        }
      }, 750);
    });

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown, true);
      stopVisionLoop();
    };
  }, [view, sampleCompleted, logStrike, stopVisionLoop]);

  const speakText = useCallback(
    (text: string, force = false) => {
      if (!force && !voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /en-IN/i.test(v.lang)) ||
          voices.find((v) => /en-GB|en-US/i.test(v.lang) && /natural|google|samantha|aria|daniel/i.test(v.name)) ||
          voices.find((v) => v.lang.startsWith('en'));
        if (preferred) utter.voice = preferred;
        utter.rate = 0.98;
        utter.pitch = 1.0;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [voiceEnabled]
  );

  const toggleMic = () => {
    if (!speechSupported) {
      setError('Speech-to-text is unavailable in this browser — use the typed answer box below.');
      return;
    }
    if (isListening) {
      recRef.current?.stop();
      setIsListening(false);
      setInterimText('');
      setPauseReadyHint(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) return;
    try {
      const rec = new Rec();
      rec.lang = 'en-IN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        setPauseReadyHint(false);
        if (pauseTimerRef.current !== null) window.clearTimeout(pauseTimerRef.current);
        let finalChunk = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const item = event.results[i];
          if (item.isFinal) finalChunk += `${item[0].transcript} `;
          else interim += item[0].transcript;
        }
        if (finalChunk.trim()) {
          setAnswerText((prev) => `${prev} ${finalChunk}`.trim());
        }
        setInterimText(interim.trim());
        // 2.5s natural pause buffer hint (never cuts candidate off mid-sentence)
        pauseTimerRef.current = window.setTimeout(() => {
          setPauseReadyHint(true);
        }, VOICE_PAUSE_MS);
      };
      rec.onerror = () => {
        setIsListening(false);
        setInterimText('');
      };
      rec.onend = () => {
        setIsListening(false);
        setInterimText('');
      };
      recRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const handlePickJob = async (jobId: string) => {
    setSelectedJobId(jobId);
    if (!jobId) return;
    const match = recentJobs.find((j) => j.id === jobId);
    if (match) {
      setTargetRole(match.title);
      setCompanyName(match.company_name);
    }
    try {
      const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.job?.jd_text) setJdText(String(data.job.jd_text).slice(0, 4500));
      }
    } catch {
      // Ignore
    }
  };

  const handleStartSession = async () => {
    setError(null);
    if (!cameraReady || !micReady || !streamRef.current) {
      setHardwareError(
        'Camera and Microphone must both be active before starting a proctored interview.'
      );
      return;
    }
    if (isConfigured && !user) {
      openAuthModal('/interview-prep');
      return;
    }

    setStarting(true);
    setSampleCompleted(false);
    setInstantFeedback(null);
    setScorecard(null);
    setActiveReport(null);
    proctoringEventsRef.current = [];
    setProctoringEvents([]);
    setIntegrityScore(100);
    setWarningBanner(null);
    setElapsedSeconds(0);

    try {
      // Enter browser fullscreen as part of the user gesture
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          enteredFullscreenRef.current = true;
        }
      } catch {
        // Headless or restricted environments may reject fullscreen cleanly
      }

      const res = await fetch('/api/interview/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: targetRole.trim() || 'Software Engineer Fresher',
          companyName: companyName.trim(),
          jdText: jdText.trim(),
          jobId: selectedJobId || null,
          roundMode,
          difficulty,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not start mock interview.');
        return;
      }
      const created = data.session as InterviewSessionRecord;
      setActiveSession(created);
      setView('live');
      const opener = created.messages[0]?.content;
      if (opener) speakText(opener);
      void loadHistory();
    } catch {
      setError('Network error while starting mock interview.');
    } finally {
      setStarting(false);
    }
  };

  const handleSendAnswer = async () => {
    if (!activeSession || !answerText.trim() || sending) return;
    if (isListening) {
      recRef.current?.stop();
      setIsListening(false);
    }
    setPauseReadyHint(false);
    setSending(true);
    setError(null);
    const outgoing = answerText.trim();
    setAnswerText('');
    setInterimText('');

    try {
      const res = await fetch('/api/interview/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          answer: outgoing,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnswerText(outgoing);
        setError(data?.error || 'Failed to send answer.');
        return;
      }
      const updated = data.session as InterviewSessionRecord;
      setActiveSession(updated);
      if (data.sampleCompleted) {
        setSampleCompleted(true);
        const finalReport = buildProctoringReport(
          proctoringEventsRef.current,
          visionModeRef.current
        );
        setActiveReport(finalReport);
        stopAllMedia(true);
      }
      if (data.instantFeedback) {
        setInstantFeedback(String(data.instantFeedback));
      }
      if (data.lastReply?.content) {
        speakText(String(data.lastReply.content));
      }
      if (data.shouldConclude && !updated.is_sample) {
        void handleEvaluate(updated.id);
      }
    } catch {
      setAnswerText(outgoing);
      setError('Network error while submitting answer.');
    } finally {
      setSending(false);
    }
  };

  const handleEvaluate = async (sessionIdOverride?: string) => {
    const id = sessionIdOverride || activeSession?.id;
    if (!id) return;
    const report = buildProctoringReport(proctoringEventsRef.current, visionModeRef.current);
    setActiveReport(report);
    stopAllMedia(true);
    setEvaluating(true);
    setError(null);
    try {
      const res = await fetch('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id, proctoringReport: report }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not generate scorecard.');
        return;
      }
      setScorecard(data.scorecard as InterviewScorecard);
      if (data.proctoringReport) setActiveReport(data.proctoringReport as ProctoringReport);
      if (data.session) setActiveSession(data.session as InterviewSessionRecord);
      setView('scorecard');
      void loadHistory();
    } catch {
      setError('Network error while evaluating interview.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleExitRoom = () => {
    stopAllMedia(true);
    setView('setup');
    setError(null);
  };

  const handleOpenPastSession = (sess: InterviewSessionRecord) => {
    stopAllMedia(true);
    setActiveSession(sess);
    setInstantFeedback(null);
    setSampleCompleted(Boolean(sess.is_sample && sess.status === 'completed'));
    setActiveReport(sess.proctoring_report ?? null);
    if (sess.scorecard) {
      setScorecard(sess.scorecard);
      setView('scorecard');
    } else {
      setScorecard(null);
      setView('setup');
    }
  };

  const returnToFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      setFullscreenBlocked(false);
    } catch {
      setFullscreenBlocked(false);
    }
  };

  const lastInterviewerMsg = activeSession
    ? [...activeSession.messages].reverse().find((m) => m.role === 'interviewer')
    : null;
  const candidateTurns = activeSession
    ? activeSession.messages.filter((m) => m.role === 'candidate').length
    : 0;

  const formattedTimer = `${String(Math.floor(timerLeft / 60)).padStart(2, '0')}:${String(
    timerLeft % 60
  ).padStart(2, '0')}`;
  const elapsedFormatted = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60
  ).padStart(2, '0')}`;
  const activeDiff: InterviewDifficulty =
    activeSession?.difficulty === 'basic' || activeSession?.difficulty === 'hard'
      ? activeSession.difficulty
      : 'medium';

  const focusMeta: Record<FaceFocusState, { label: string; cls: string }> = {
    initializing: { label: 'Initializing Vision...', cls: 'text-[#CBD5E1] border-white/15 bg-black/50' },
    centered: { label: 'Face Centered', cls: 'text-[#6EE7B7] border-[#34D399]/40 bg-[#064E3B]/70' },
    away: { label: 'Looked Away', cls: 'text-[#FDE68A] border-[#FBBF24]/50 bg-[#78350F]/80' },
    missing: { label: 'Face Missing', cls: 'text-[#FDA4AF] border-[#F43F5E]/50 bg-[#4C0519]/80' },
    multiple: { label: 'Multiple Faces', cls: 'text-[#FDA4AF] border-[#F43F5E]/60 bg-[#4C0519]/85' },
    hardware_only: { label: 'Camera Track Active', cls: 'text-[#67E8F9] border-[#22D3EE]/35 bg-black/60' },
  };

  const canStart = cameraReady && micReady && !starting;

  return (
    <div className="space-y-6" data-testid="mock-interview-studio">
      {/* Top Status / Plan Banner */}
      <div className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(99,102,241,0.3)] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={hasPlacementComplete ? 'verified' : 'cyan'} className="font-mono text-[10px]">
            {hasPlacementComplete
              ? 'Placement Complete — Unlimited Proctored Interviews'
              : 'Interactive Demo — 1 Proctored Sample Question'}
          </Badge>
          {profile.basics.fullName ? (
            <span className="text-[#94A3B8]">
              Context loaded: <strong className="text-[#E2E8F0]">{profile.basics.fullName}</strong>
              {profile.projects.length ? ` • ${profile.projects.length} project(s)` : ''}
            </span>
          ) : (
            <Link href="/extension" className="text-[#22D3EE] hover:underline">
              Complete Saved Profile for tailored questions →
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          {view !== 'setup' ? (
            <Button type="button" variant="outline" size="sm" onClick={handleExitRoom}>
              <RotateCcw className="h-3.5 w-3.5" />
              New Session
            </Button>
          ) : null}
          {!hasPlacementComplete ? (
            <Button asChild variant="gradient" size="sm">
              <Link href="/pricing?plan=placement_complete">Unlock Placement Complete (₹599) →</Link>
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-[#F43F5E]/40 bg-[#4C0519]/40 px-4 py-3 text-xs text-[#FDA4AF]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* STATE 1 — SETUP + MANDATORY PRE-FLIGHT CAMERA/MIC GATE (NO BYPASS) */}
      {view === 'setup' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {/* Mandatory Pre-Flight Hardware Check Card */}
            <div
              data-testid="preflight-gate"
              className="glass-surface overflow-hidden rounded-2xl border border-[rgba(34,211,238,0.35)] p-5 sm:p-6"
            >
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-[rgba(34,211,238,0.35)] bg-[#06B6D4]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#67E8F9]">
                    <ShieldCheck className="h-3 w-3" /> Mandatory Proctored Pre-Flight Check
                  </div>
                  <h2 className="font-heading text-lg font-bold text-[#F8FAFC]">
                    Camera, Microphone &amp; Fullscreen Required
                  </h2>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    (100% private &amp; on-device — zero video is ever uploaded or stored). Live camera and microphone verification is required before entering.
                  </p>
                </div>
                <Button
                  type="button"
                  variant={cameraReady && micReady ? 'outline' : 'gradient'}
                  size="sm"
                  disabled={checkingHardware}
                  data-testid="enable-camera-mic-btn"
                  onClick={() => void requestHardwareCheck()}
                >
                  {checkingHardware ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : cameraReady && micReady ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  {cameraReady && micReady ? 'Re-check Devices' : 'Enable Camera & Mic'}
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                {/* Live Mirrored Preview */}
                <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-[#070A14] sm:col-span-7">
                  <video
                    ref={previewVideoRef}
                    muted
                    playsInline
                    autoPlay
                    className={`h-full w-full object-cover -scale-x-100 ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
                  />
                  {!cameraReady ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                      <VideoOff className="h-8 w-8 text-[#64748B]" />
                      <p className="text-xs font-medium text-[#CBD5E1]">
                        Camera preview inactive
                      </p>
                      <p className="max-w-xs text-[11px] text-[#64748B]">
                        Click <strong className="text-[#E2E8F0]">Enable Camera &amp; Mic</strong> and allow browser permissions to unlock the interview room.
                      </p>
                    </div>
                  ) : (
                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/40 bg-black/65 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#6EE7B7]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" />
                      LIVE PREVIEW
                    </span>
                  )}
                </div>

                {/* Status Pills + Live Mic Bar */}
                <div className="flex flex-col justify-between gap-3 sm:col-span-5">
                  <div className="space-y-2">
                    <div
                      data-testid="status-camera"
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                        cameraReady
                          ? 'border-[#34D399]/35 bg-[#064E3B]/25 text-[#6EE7B7]'
                          : 'border-white/10 bg-[rgba(9,11,20,0.6)] text-[#94A3B8]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {cameraReady ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                        Camera Active
                      </span>
                      <span className="font-mono text-[10px]">
                        {cameraReady ? 'READY' : 'LOCKED'}
                      </span>
                    </div>

                    <div
                      data-testid="status-mic"
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                        micReady
                          ? 'border-[#34D399]/35 bg-[#064E3B]/25 text-[#6EE7B7]'
                          : 'border-white/10 bg-[rgba(9,11,20,0.6)] text-[#94A3B8]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {micReady ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                        Mic Active
                      </span>
                      <span className="font-mono text-[10px]">
                        {micReady ? 'READY' : 'LOCKED'}
                      </span>
                    </div>

                    <div
                      data-testid="status-proctor"
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                        cameraReady && micReady
                          ? 'border-[#22D3EE]/40 bg-[#06B6D4]/15 text-[#67E8F9]'
                          : 'border-white/10 bg-[rgba(9,11,20,0.6)] text-[#94A3B8]'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Proctoring Ready
                      </span>
                      <span className="font-mono text-[10px]">
                        {cameraReady && micReady ? 'READY' : 'WAITING'}
                      </span>
                    </div>
                  </div>

                  {/* Web Audio API Mic Volume Bar */}
                  <div className="rounded-lg border border-white/10 bg-[rgba(9,11,20,0.65)] p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#94A3B8]">
                      <span>Live Mic Level</span>
                      <span className="font-mono">{micReady ? `${micLevel}%` : '—'}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="brand-gradient-bg h-full rounded-full transition-all duration-75"
                        style={{ width: `${micReady ? Math.max(4, micLevel) : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {hardwareError ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#F43F5E]/40 bg-[#4C0519]/40 px-3.5 py-2.5 text-xs text-[#FDA4AF]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{hardwareError}</span>
                </div>
              ) : null}
            </div>

            {/* Role & Round Configuration */}
            <div className="glass-surface space-y-5 rounded-2xl border border-[rgba(255,255,255,0.09)] p-6">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">
                  Configure Your Live Interview
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                  Meet <strong className="text-[#E2E8F0]">Ananya</strong> — our AI Technical Interviewer who reads your resume, probes vague answers with follow-ups, and logs integrity &amp; camera presence.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="mi-role">Target Role</Label>
                  <Input
                    id="mi-role"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="Software Engineer Intern / SDE 1"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="mi-company">Company (optional)</Label>
                  <Input
                    id="mi-company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Razorpay / Atlassian / Citi"
                  />
                </div>
              </div>

              {recentJobs.length > 0 ? (
                <div className="space-y-1.5">
                  <Label htmlFor="mi-job-pick">Or pick a live job from FresherATS</Label>
                  <select
                    id="mi-job-pick"
                    value={selectedJobId}
                    onChange={(e) => void handlePickJob(e.target.value)}
                    className="dark-input h-10 w-full rounded-lg px-3 text-xs"
                  >
                    <option value="" className="bg-[#090B14]">
                      — Custom role / paste JD below —
                    </option>
                    {recentJobs.map((j) => (
                      <option key={j.id} value={j.id} className="bg-[#090B14]">
                        {j.company_name} — {j.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {/* Difficulty Selector: Basic / Medium / Hard */}
              <div className="space-y-2">
                <Label>Select Difficulty Level</Label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(['basic', 'medium', 'hard'] as InterviewDifficulty[]).map((lvl) => {
                    const meta = DIFFICULTY_META[lvl];
                    const active = difficulty === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setDifficulty(lvl)}
                        data-testid={`difficulty-${lvl}`}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? `${meta.badgeClass} ring-1 ring-white/25`
                            : 'border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.5)] text-[#CBD5E1] hover:border-[rgba(255,255,255,0.2)]'
                        }`}
                      >
                        <p className="font-heading text-xs font-bold">{meta.label}</p>
                        <p className="mt-1 text-[11px] leading-snug text-[#94A3B8]">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Select Round Mode</Label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(Object.keys(ROUND_MODE_META) as InterviewRoundMode[]).map((modeKey) => {
                    const meta = ROUND_MODE_META[modeKey];
                    const active = roundMode === modeKey;
                    return (
                      <button
                        key={modeKey}
                        type="button"
                        onClick={() => setRoundMode(modeKey)}
                        data-testid={`round-mode-${modeKey}`}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          active
                            ? 'border-[rgba(99,102,241,0.65)] bg-[rgba(99,102,241,0.16)] ring-1 ring-[rgba(99,102,241,0.35)]'
                            : 'border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.5)] hover:border-[rgba(255,255,255,0.2)]'
                        }`}
                      >
                        <p className="font-heading text-xs font-bold text-[#F8FAFC]">
                          {meta.label}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-[#94A3B8]">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mi-jd">Job Description (optional)</Label>
                <Textarea
                  id="mi-jd"
                  rows={4}
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste the JD here for deeper role-specific grilling..."
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="gradient"
                  size="lg"
                  disabled={!canStart}
                  onClick={() => void handleStartSession()}
                  data-testid="start-mock-interview-btn"
                  className="w-full sm:w-auto"
                >
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Entering Fullscreen Room...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      Start Proctored Interview
                    </>
                  )}
                </Button>
                {!cameraReady || !micReady ? (
                  <span className="text-[11px] text-[#94A3B8]">
                    Enable Camera &amp; Mic above to unlock start.
                  </span>
                ) : (
                  <span className="text-[11px] text-[#6EE7B7]">
                    Enters fullscreen mode automatically.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Past Interview Scorecards */}
          <aside
            data-testid="past-interview-history"
            className="glass-surface rounded-2xl border border-[rgba(255,255,255,0.09)] p-5 lg:col-span-4"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-[#F8FAFC]">
                <History className="h-4 w-4 text-[#A78BFA]" />
                Past Interview Scorecards
              </h3>
              <span className="font-mono text-[10px] text-[#64748B]">{sessions.length}</span>
            </div>

            {loadingHistory ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-[#6366F1]" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[rgba(255,255,255,0.08)] px-4 py-8 text-center text-xs text-[#64748B]">
                Completed sessions, scorecards, and integrity reports will appear here automatically.
              </p>
            ) : (
              <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1">
                {sessions.map((sess) => {
                  const rep = sess.proctoring_report;
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      data-testid={`past-session-${sess.id}`}
                      onClick={() => handleOpenPastSession(sess)}
                      className="w-full rounded-xl border border-[rgba(255,255,255,0.08)] bg-[rgba(9,11,20,0.6)] p-3 text-left transition-colors hover:border-[rgba(34,211,238,0.45)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-heading text-xs font-semibold text-[#F8FAFC]">
                          {sess.company_name || sess.target_role}
                        </span>
                        {sess.overall_score !== null ? (
                          <Badge variant="verified" className="font-mono text-[10px]">
                            {sess.overall_score}%
                          </Badge>
                        ) : (
                          <Badge variant="cyan" className="text-[10px]">
                            {sess.status === 'completed' ? 'Done' : 'Draft'}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                        {sess.target_role} •{' '}
                        {ROUND_MODE_META[sess.round_mode as InterviewRoundMode]?.shortLabel ||
                          sess.round_mode}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                              DIFFICULTY_META[
                                sess.difficulty === 'basic' || sess.difficulty === 'hard'
                                  ? sess.difficulty
                                  : 'medium'
                              ].badgeClass
                            }`}
                          >
                            {sess.difficulty || 'medium'}
                          </span>
                          <span className="font-mono text-[10px] text-[#64748B]">
                            {formatRelativeTime(sess.created_at)}
                          </span>
                        </div>
                        {rep ? (
                          <span
                            className={`font-mono text-[10px] font-semibold ${
                              rep.integrity_score >= 85
                                ? 'text-[#34D399]'
                                : rep.integrity_score >= 60
                                  ? 'text-[#FBBF24]'
                                  : 'text-[#FDA4AF]'
                            }`}
                          >
                            Integrity {rep.integrity_score}%
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      ) : null}

      {/* STATE 2 — ZOOM / GOOGLE MEET-STYLE PROCTORED SPLIT-SCREEN VIDEO ROOM */}
      {view === 'live' && activeSession ? (
        <div
          data-testid="proctored-video-room"
          className="glass-surface overflow-hidden rounded-2xl border border-[rgba(99,102,241,0.45)]"
        >
          {/* Room Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.85)] px-5 py-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-sm font-bold text-[#F8FAFC]">
                  {activeSession.target_role}
                  {activeSession.company_name ? ` @ ${activeSession.company_name}` : ''}
                </span>
                <Badge variant="mono" className="text-[10px]" data-testid="live-question-label">
                  Question {activeSession.questions_asked}
                </Badge>
                <span
                  data-testid="live-difficulty-badge"
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${DIFFICULTY_META[activeDiff].badgeClass}`}
                >
                  {DIFFICULTY_META[activeDiff].label}
                </span>
                <span
                  data-testid="live-elapsed-timer"
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-[#CBD5E1]"
                >
                  <Clock className="h-3 w-3 text-[#22D3EE]" />
                  {elapsedFormatted}
                </span>
                {lastInterviewerMsg?.isFollowUp ? (
                  <Badge variant="trap" className="text-[10px]">
                    Adaptive Follow-Up
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                    setIsSpeaking(false);
                  } else if (next && lastInterviewerMsg?.content) {
                    speakText(lastInterviewerMsg.content, true);
                  }
                }}
              >
                {voiceEnabled ? (
                  <Volume2 className={`h-3.5 w-3.5 text-[#22D3EE] ${isSpeaking ? 'animate-pulse' : ''}`} />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#94A3B8]" />
                )}
                {voiceEnabled ? (isSpeaking ? 'Speaking' : 'Voice On') : 'Muted'}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleExitRoom}>
                <LogOut className="h-3.5 w-3.5" />
                Exit
              </Button>
              {!activeSession.is_sample && candidateTurns >= 1 ? (
                <Button
                  type="button"
                  variant="gradient"
                  size="sm"
                  disabled={evaluating}
                  data-testid="end-generate-scorecard-btn"
                  onClick={() => void handleEvaluate()}
                >
                  {evaluating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Flag className="h-3.5 w-3.5" />
                  )}
                  End &amp; Generate Scorecard
                </Button>
              ) : null}
            </div>
          </div>

          {/* Red Warning Banner on Strike */}
          {warningBanner ? (
            <div
              data-testid="proctoring-warning-banner"
              className="flex items-center gap-2 border-b border-[#F43F5E]/50 bg-[#7F1D1D]/70 px-5 py-2.5 text-xs font-semibold text-[#FECACA]"
            >
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#FCA5A5]" />
              <span>{warningBanner}</span>
            </div>
          ) : null}

          {/* Split-Screen Video Tiles */}
          <div className="grid grid-cols-1 gap-4 bg-[#060913] p-4 lg:grid-cols-2">
            {/* LEFT TILE — AI Interviewer (Ananya) */}
            <div className="relative flex min-h-[290px] flex-col justify-between overflow-hidden rounded-2xl border border-[rgba(99,102,241,0.35)] bg-gradient-to-br from-[#0F172A] via-[#0B1022] to-[#111936] p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(99,102,241,0.4)] bg-black/45 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#C7D2FE]">
                  <Sparkles className="h-3 w-3 text-[#A78BFA]" />
                  Ananya — Technical Interviewer
                </span>
                {lastInterviewerMsg?.content ? (
                  <button
                    type="button"
                    onClick={() => speakText(lastInterviewerMsg.content, true)}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#22D3EE]/50 hover:text-white"
                  >
                    <Volume2 className="h-3 w-3 text-[#22D3EE]" />
                    Replay Question
                  </button>
                ) : null}
              </div>

              {/* Center Avatar + Real-Time Waveform */}
              <div className="my-5 flex flex-col items-center justify-center gap-3">
                <div className="relative">
                  {isSpeaking ? (
                    <span className="absolute -inset-2 animate-ping rounded-full bg-[#6366F1]/25" />
                  ) : null}
                  <div
                    className={`brand-gradient-bg relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/25 font-heading text-3xl font-extrabold text-white shadow-[0_0_40px_rgba(99,102,241,0.45)] ${
                      isSpeaking ? 'scale-105' : ''
                    } transition-transform`}
                  >
                    A
                  </div>
                </div>

                {/* Animated Audio Waveform */}
                <div className="flex h-7 items-center gap-1">
                  {[0.5, 0.9, 1, 0.7, 0.95, 0.6, 0.85, 0.45, 0.75].map((scale, idx) => (
                    <span
                      key={idx}
                      className={`w-1 rounded-full bg-gradient-to-t from-[#6366F1] to-[#22D3EE] transition-all duration-150 ${
                        isSpeaking ? 'animate-pulse' : 'opacity-35'
                      }`}
                      style={{
                        height: isSpeaking ? `${Math.round(scale * 26)}px` : '5px',
                        animationDelay: `${idx * 70}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Live Subtitle Bar */}
              <div className="rounded-xl border border-white/10 bg-black/55 p-3.5 text-xs leading-relaxed text-[#E2E8F0] backdrop-blur-sm">
                <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#67E8F9]">
                  {lastInterviewerMsg?.topic || 'Live Question'}
                  {lastInterviewerMsg?.isFollowUp ? ' • Follow-Up' : ''}
                </p>
                <p>
                  {sending
                    ? 'Listening & formulating next adaptive question...'
                    : lastInterviewerMsg?.content || 'Connecting to interviewer...'}
                </p>
              </div>
            </div>

            {/* RIGHT TILE — Candidate Live Mirrored Webcam */}
            <div className="relative min-h-[290px] overflow-hidden rounded-2xl border border-[rgba(34,211,238,0.35)] bg-[#05070E]">
              <video
                ref={liveVideoRef}
                muted
                playsInline
                autoPlay
                className="h-full min-h-[290px] w-full object-cover -scale-x-100"
              />

              {/* Top Overlay Badges */}
              <div className="absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F43F5E]/50 bg-black/70 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FDA4AF] backdrop-blur-sm">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F43F5E]" />
                    PROCTORED • LIVE
                  </span>
                  <span
                    data-testid="live-integrity-pill"
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold backdrop-blur-sm ${
                      integrityScore >= 85
                        ? 'border-[#34D399]/45 bg-[#064E3B]/75 text-[#6EE7B7]'
                        : integrityScore >= 60
                          ? 'border-[#FBBF24]/50 bg-[#78350F]/80 text-[#FDE68A]'
                          : 'border-[#F43F5E]/55 bg-[#4C0519]/85 text-[#FDA4AF]'
                    }`}
                  >
                    Integrity: {integrityScore}%
                  </span>
                </div>

                <span
                  data-testid="live-focus-pill"
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold backdrop-blur-sm ${focusMeta[focusState].cls}`}
                >
                  {focusState === 'multiple' ? (
                    <Users className="h-3 w-3" />
                  ) : (
                    <Eye className="h-3 w-3" />
                  )}
                  {focusMeta[focusState].label}
                </span>
              </div>

              {/* Bottom Overlay — Mic Level & Question Countdown Timer */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/70 px-3 py-2 backdrop-blur-sm">
                <div className="flex flex-1 items-center gap-2">
                  <Mic className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="brand-gradient-bg h-full rounded-full transition-all duration-75"
                      style={{ width: `${Math.max(4, micLevel)}%` }}
                    />
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#F8FAFC]">
                  <Clock className={`h-3.5 w-3.5 ${timerLeft <= 20 ? 'text-[#FDA4AF]' : 'text-[#67E8F9]'}`} />
                  {formattedTimer}
                </span>
              </div>
            </div>
          </div>

          {/* Instant Sample Coaching Banner (if sample completed) */}
          {instantFeedback ? (
            <div className="mx-4 mb-3 rounded-xl border border-[#34D399]/35 bg-[#064E3B]/30 p-4 text-xs leading-relaxed text-[#D1FAE5]">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-[#6EE7B7]">
                <Sparkles className="h-3.5 w-3.5" />
                Instant AI Coaching Feedback (Sample Question)
              </p>
              <p>{instantFeedback}</p>
            </div>
          ) : null}

          {/* Answer Input Bar (Anti-Paste Enforced) */}
          <div className="border-t border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.85)] p-4">
            {sampleCompleted ? (
              <div className="space-y-4">
                {activeReport ? <ProctoringIntegrityCard report={activeReport} /> : null}
                <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[rgba(34,211,238,0.4)] bg-[#06B6D4]/10 p-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="flex items-center gap-1.5 font-heading text-sm font-bold text-[#F8FAFC]">
                      <Lock className="h-4 w-4 text-[#22D3EE]" />
                      Sample Question Complete
                    </p>
                    <p className="mt-0.5 text-xs text-[#CBD5E1]">
                      Unlock unlimited dynamic Basic / Medium / Hard proctored interviews and full scorecards with Placement Complete (₹599).
                    </p>
                  </div>
                  <Button asChild variant="gradient" size="sm" className="shrink-0">
                    <Link href="/pricing?plan=placement_complete">
                      Unlock Placement Complete (₹599)
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {interimText ? (
                  <p className="rounded-lg bg-[#06B6D4]/10 px-3 py-1.5 text-[11px] italic text-[#67E8F9]">
                    Hearing: &ldquo;{interimText}&rdquo;
                  </p>
                ) : null}
                {pauseReadyHint && answerText.trim() ? (
                  <p className="text-[11px] text-[#6EE7B7]">
                    Pause detected — keep speaking to continue, or click <strong>Submit Answer</strong> when ready.
                  </p>
                ) : null}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Textarea
                    rows={3}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    onPaste={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      logStrike('paste_attempt', 'Blocked paste inside answer box');
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      logStrike('paste_attempt', 'Blocked drag-drop inside answer box');
                    }}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
                        e.preventDefault();
                        e.stopPropagation();
                        logStrike('paste_attempt', 'Blocked Ctrl+V paste attempt');
                        return;
                      }
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        void handleSendAnswer();
                      }
                    }}
                    placeholder="Speak via mic or type your answer (copy/paste is disabled in proctored mode)..."
                    data-testid="interview-answer-input"
                    className="flex-1 text-xs sm:text-sm"
                  />
                  <div className="flex gap-2 sm:flex-col">
                    <Button
                      type="button"
                      variant={isListening ? 'gradient' : 'outline'}
                      size="sm"
                      onClick={toggleMic}
                      className="flex-1 sm:w-36"
                    >
                      {isListening ? (
                        <>
                          <MicOff className="h-3.5 w-3.5" />
                          Stop Mic
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5 text-[#22D3EE]" />
                          Start Voice
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="gradient"
                      size="sm"
                      disabled={sending || !answerText.trim()}
                      onClick={() => void handleSendAnswer()}
                      data-testid="interview-send-btn"
                      className="flex-1 sm:w-36"
                    >
                      {sending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Submit Answer
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Compact Live Transcript Strip */}
          <div
            data-testid="interview-transcript"
            className="max-h-56 space-y-2.5 overflow-y-auto border-t border-[rgba(255,255,255,0.07)] bg-[rgba(6,9,19,0.9)] px-5 py-4"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              Session Transcript ({activeSession.messages.length} turns)
            </p>
            {activeSession.messages.map((msg: InterviewTurnMessage, idx: number) => (
              <div
                key={idx}
                className={`rounded-xl px-3.5 py-2 text-xs ${
                  msg.role === 'interviewer'
                    ? 'border border-[rgba(99,102,241,0.25)] bg-[rgba(15,20,38,0.85)] text-[#CBD5E1]'
                    : 'border border-[rgba(34,211,238,0.25)] bg-[#06B6D4]/10 text-[#F8FAFC]'
                }`}
              >
                <span className="mr-2 font-mono text-[10px] font-bold uppercase text-[#94A3B8]">
                  {msg.role === 'interviewer' ? `Ananya${msg.isFollowUp ? ' • Follow-up' : ''}` : 'You'}:
                </span>
                {msg.content}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        </div>
      ) : null}

      {/* Fullscreen Required Blocking Modal */}
      {fullscreenBlocked && view === 'live' && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              data-testid="fullscreen-required-modal"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
            >
              <div className="glass-surface w-full max-w-md space-y-4 rounded-2xl border border-[#F43F5E]/50 p-6 text-center">
                <Maximize2 className="mx-auto h-9 w-9 text-[#FDA4AF]" />
                <h2 className="font-heading text-xl font-bold text-[#F8FAFC]">
                  Fullscreen Required
                </h2>
                <p className="text-xs leading-relaxed text-[#CBD5E1]">
                  You exited fullscreen mode during an active proctored interview. A{' '}
                  <strong className="text-[#FDA4AF]">-15 Integrity strike</strong> has been logged. Return to fullscreen to continue.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <Button type="button" variant="gradient" onClick={() => void returnToFullscreen()}>
                    <Maximize2 className="h-4 w-4" />
                    Return to Fullscreen
                  </Button>
                  <Button type="button" variant="outline" onClick={handleExitRoom}>
                    Exit Interview
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {/* STATE 3 — DETAILED END SCORECARD + PROCTORING INTEGRITY CARD */}
      {view === 'scorecard' && scorecard ? (
        <div className="space-y-6" data-testid="interview-scorecard">
          <div className="glass-surface rounded-2xl border border-[#34D399]/35 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/40 bg-[#10B981]/15 px-3 py-0.5 font-mono text-[10px] font-bold text-[#6EE7B7]">
                  <Trophy className="h-3 w-3" /> Interview Scorecard Saved
                </div>
                <h2 className="font-heading text-2xl font-bold text-[#F8FAFC]">
                  {activeSession?.target_role}
                  {activeSession?.company_name ? ` @ ${activeSession.company_name}` : ''}
                </h2>
                <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#CBD5E1]">
                  {scorecard.summary}
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleExitRoom}>
                <RotateCcw className="h-3.5 w-3.5" />
                Start Another Mock
              </Button>
            </div>

            {/* 4 Metric Cards */}
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Overall', value: scorecard.overall, color: 'text-[#34D399]' },
                { label: 'Technical Depth', value: scorecard.technicalDepth, color: 'text-[#22D3EE]' },
                { label: 'Clarity & Comm.', value: scorecard.clarityCommunication, color: 'text-[#A78BFA]' },
                { label: 'STAR / Structure', value: scorecard.starStructure, color: 'text-[#FBBF24]' },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-[rgba(255,255,255,0.09)] bg-[rgba(9,11,20,0.65)] p-4 text-center"
                >
                  <p className="text-[11px] font-medium text-[#94A3B8]">{m.label}</p>
                  <p className={`mt-1 font-mono text-3xl font-extrabold ${m.color}`}>
                    {m.value}
                    <span className="text-sm text-[#64748B]">/100</span>
                  </p>
                </div>
              ))}
            </div>

            {/* Strengths & Areas to Fix */}
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#34D399]/30 bg-[#064E3B]/20 p-4">
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6EE7B7]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Top Strengths
                </h3>
                <ul className="space-y-1.5 text-xs text-[#D1FAE5]">
                  {scorecard.topStrengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-[#FBBF24]/30 bg-[#78350F]/20 p-4">
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FDE68A]">
                  <AlertCircle className="h-3.5 w-3.5" /> Top Areas to Fix
                </h3>
                <ul className="space-y-1.5 text-xs text-[#FEF3C7]">
                  {scorecard.areasToFix.map((a, i) => (
                    <li key={i}>• {a}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Dedicated Interview Integrity & Camera Presence Card */}
          <ProctoringIntegrityCard
            report={
              activeReport ??
              activeSession?.proctoring_report ??
              buildProctoringReport([], visionModeRef.current)
            }
          />

          {/* Question-by-Question Review */}
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-[#F8FAFC]">
              <MessageSquare className="h-4 w-4 text-[#22D3EE]" />
              Question-by-Question Review
            </h3>
            {scorecard.questionReviews.map((qr, idx) => (
              <div
                key={idx}
                className="glass-surface space-y-3 rounded-2xl border border-[rgba(255,255,255,0.09)] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-heading text-sm font-bold text-[#F8FAFC]">
                    Q{idx + 1}. {qr.question}
                  </p>
                  <Badge variant="mono" className="text-[10px]">
                    {qr.topic}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-[rgba(255,255,255,0.07)] bg-[rgba(9,11,20,0.65)] p-3.5">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                      What You Said
                    </p>
                    <p className="text-xs leading-relaxed text-[#CBD5E1]">{qr.whatYouSaid}</p>
                  </div>
                  <div className="rounded-xl border border-[#34D399]/30 bg-[#064E3B]/20 p-3.5">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6EE7B7]">
                      How to Answer Stronger
                    </p>
                    <p className="text-xs leading-relaxed text-[#E2E8F0]">{qr.strongerAnswer}</p>
                  </div>
                </div>
                {qr.tip ? (
                  <p className="text-[11px] text-[#67E8F9]">
                    <strong>Coach Tip:</strong> {qr.tip}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
