'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Brain, Radio, Clock, Copy, Check, ChevronRight, Square, ArrowRight, AlertTriangle, CheckCircle2, XCircle, Zap, MessageSquare, TrendingUp, Award } from 'lucide-react';

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: string;
  segmentIndex: number;
}

interface Evaluation {
  technicalScore: number;
  clarityScore: number;
  depthScore: number;
  problemSolvingScore: number;
  overallScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  recommendation: string;
  hrQuestion: string;
  candidateResponse: string;
  suggestedQuestions?: { question: string; difficulty: string; topic: string }[];
}

export function DashboardClient({ sessionId }: { sessionId: string }) {
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [status, setStatus] = useState<string>('connecting');
  const [mockMode, setMockMode] = useState(true);
  const [sourceMode, setSourceMode] = useState<string>('demo');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => setElapsed((p) => p + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const eventSource = new EventSource(`/api/sessions/${sessionId}/stream`);

    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event?.data ?? '{}');
        const ev = parsed?.event;
        const d = parsed?.data;
        if (!ev) return;

        if (ev === 'connected') {
          setMockMode(d?.mockMode ?? true);
          setSourceMode(d?.sourceMode ?? (d?.mockMode ? 'demo' : 'graph'));
          setStatus('live');
        } else if (ev === 'transcript_segment') {
          setTranscript((prev) => {
            const exists = prev.some((t: TranscriptEntry) => t.segmentIndex === d?.segmentIndex);
            if (exists) return prev;
            return [...prev, d];
          });
        } else if (ev === 'evaluation_result') {
          setEvaluations((prev) => {
            const exists = prev.some((e: Evaluation) => e.hrQuestion === d?.hrQuestion && e.candidateResponse === d?.candidateResponse);
            if (exists) return prev;
            return [...prev, d];
          });
        } else if (ev === 'session_status') {
          setStatus(d?.status ?? 'connecting');
        }
      } catch {}
    };

    eventSource.onerror = () => {
      console.error('SSE connection error');
    };

    return () => eventSource.close();
  }, [sessionId]);

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [transcript]);

  const handleStop = async () => {
    try {
      await fetch(`/api/sessions/${sessionId}/stop`, { method: 'DELETE' });
      router.push(`/report/${sessionId}`);
    } catch (error) {
      console.error('Stop error:', error);
    }
  };

  const copyQuestion = useCallback((text: string, idx: number) => {
    navigator.clipboard?.writeText?.(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  }, []);

  const latestEval = evaluations.length > 0 ? evaluations[evaluations.length - 1] : null;
  const avgScore = evaluations.length > 0
    ? evaluations.reduce((a: number, e: Evaluation) => a + (e?.overallScore ?? 0), 0) / evaluations.length
    : 0;

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const getScoreColor = (score: number) => {
    if (score >= 8) return 'text-emerald-400';
    if (score >= 5) return 'text-amber-400';
    return 'text-red-400';
  };

  const getScoreBg = (score: number) => {
    if (score >= 8) return 'bg-emerald-400';
    if (score >= 5) return 'bg-amber-400';
    return 'bg-red-400';
  };

  const getRecBadge = (rec: string) => {
    const r = rec?.toLowerCase?.() ?? '';
    if (r.includes('strong_pass') || r.includes('pass')) return { icon: CheckCircle2, text: r.includes('strong') ? 'Strong Pass' : 'Pass', color: 'text-emerald-400 bg-emerald-400/10' };
    if (r.includes('borderline')) return { icon: AlertTriangle, text: 'Borderline', color: 'text-amber-400 bg-amber-400/10' };
    return { icon: XCircle, text: 'Concern', color: 'text-red-400 bg-red-400/10' };
  };

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Top Bar */}
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            <span className="font-display font-bold">InterviewIQ</span>
          </div>
          <div className="h-5 w-px bg-border" />
          <div className="flex items-center gap-2">
            {status === 'live' ? (
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse-live" />
                LIVE
              </span>
            ) : status === 'completed' ? (
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="w-3 h-3" /> Completed
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Radio className="w-3 h-3 animate-spin" /> Connecting...
              </span>
            )}
          </div>
          {sourceMode === 'demo' ? (
            <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full flex items-center gap-1">
              <Zap className="w-3 h-3" /> DEMO MODE
            </span>
          ) : sourceMode === 'workiq' ? (
            <span className="text-xs bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-1 animate-pulse">
              <Radio className="w-3 h-3" /> LIVE WORK IQ
            </span>
          ) : (
            <span className="text-xs bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Radio className="w-3 h-3" /> REAL TRANSCRIPT
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm font-mono text-muted-foreground flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> {formatTime(elapsed)}
          </span>
          <button onClick={handleStop}
            className="bg-destructive/10 hover:bg-destructive/20 text-destructive text-sm px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors">
            <Square className="w-3.5 h-3.5" /> End Interview
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT PANEL - Transcript */}
        <div className="w-[40%] border-r border-border flex flex-col">
          <div className="px-4 py-2 border-b border-border flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium">Live Transcript</span>
            <span className="text-xs text-muted-foreground ml-auto">{transcript.length} segments</span>
          </div>
          <div ref={transcriptRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {transcript.length === 0 && (
              <div className="text-center text-muted-foreground text-sm py-10">
                <Radio className="w-8 h-8 mx-auto mb-2 opacity-30" />
                Waiting for transcript...
              </div>
            )}
            {transcript.map((t: TranscriptEntry, i: number) => (
              <div key={i} className={`flex gap-3 ${t?.speaker === 'HR' ? '' : ''}`}>
                <div className={`w-1 rounded-full flex-shrink-0 ${t?.speaker === 'HR' ? 'bg-primary' : 'bg-amber-400'}`} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`text-xs font-semibold ${t?.speaker === 'HR' ? 'text-primary' : 'text-amber-400'}`}>
                      {t?.speaker ?? 'Unknown'}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono">
                      {t?.timestamp ? new Date(t.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' }) : ''}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed">{t?.text ?? ''}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT PANEL - Evaluation */}
        <div className="w-[60%] flex flex-col overflow-hidden">
          {/* Latest Evaluation */}
          <div className="flex-1 overflow-y-auto p-4">
            {!latestEval ? (
              <div className="text-center text-muted-foreground text-sm py-10">
                <Award className="w-8 h-8 mx-auto mb-2 opacity-30" />
                AI evaluation will appear after the first candidate response
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-primary" />
                    Latest Response Evaluation
                  </h3>
                  {(() => {
                    const badge = getRecBadge(latestEval?.recommendation ?? '');
                    return (
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-1 ${badge.color}`}>
                        <badge.icon className="w-3 h-3" /> {badge.text}
                      </span>
                    );
                  })()}
                </div>

                {/* Summary */}
                <div className="bg-muted/50 rounded-lg p-3">
                  <p className="text-sm">{latestEval?.summary ?? ''}</p>
                </div>

                {/* Score Bars */}
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Technical Accuracy', score: latestEval?.technicalScore ?? 0 },
                    { label: 'Communication', score: latestEval?.clarityScore ?? 0 },
                    { label: 'Depth of Knowledge', score: latestEval?.depthScore ?? 0 },
                    { label: 'Problem Solving', score: latestEval?.problemSolvingScore ?? 0 },
                  ].map((item: any) => (
                    <div key={item.label} className="bg-card rounded-lg p-3" style={{ boxShadow: 'var(--shadow-sm)' }}>
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs text-muted-foreground">{item.label}</span>
                        <span className={`text-sm font-bold ${getScoreColor(item.score)}`}>{item.score}/10</span>
                      </div>
                      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className={`h-full rounded-full animate-score-fill ${getScoreBg(item.score)}`}
                          style={{ width: `${(item.score / 10) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Overall Score */}
                <div className="bg-card rounded-lg p-4 flex items-center justify-between" style={{ boxShadow: 'var(--shadow-sm)' }}>
                  <span className="text-sm font-medium">Overall Score</span>
                  <span className={`text-3xl font-bold font-mono ${getScoreColor(latestEval?.overallScore ?? 0)}`}>
                    {latestEval?.overallScore ?? 0}<span className="text-lg text-muted-foreground">/10</span>
                  </span>
                </div>

                {/* Strengths & Gaps */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-emerald-400/5 border border-emerald-400/10 rounded-lg p-3">
                    <h4 className="text-xs font-medium text-emerald-400 mb-2">Strengths</h4>
                    <ul className="space-y-1">
                      {(latestEval?.strengths ?? []).map((s: string, i: number) => (
                        <li key={i} className="text-xs flex items-start gap-1.5">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 mt-0.5 flex-shrink-0" />
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="bg-red-400/5 border border-red-400/10 rounded-lg p-3">
                    <h4 className="text-xs font-medium text-red-400 mb-2">Gaps / Red Flags</h4>
                    <ul className="space-y-1">
                      {(latestEval?.gaps ?? []).map((g: string, i: number) => (
                        <li key={i} className="text-xs flex items-start gap-1.5">
                          <XCircle className="w-3 h-3 text-red-400 mt-0.5 flex-shrink-0" />
                          {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Suggested Questions */}
                {(latestEval?.suggestedQuestions?.length ?? 0) > 0 && (
                  <div>
                    <h3 className="text-sm font-medium mb-2 flex items-center gap-2">
                      <ArrowRight className="w-4 h-4 text-primary" />
                      AI Suggested Follow-up Questions
                    </h3>
                    <div className="space-y-2">
                      {(latestEval?.suggestedQuestions ?? []).map((q: any, i: number) => (
                        <div key={i} className="bg-card rounded-lg p-3 flex items-start gap-3" style={{ boxShadow: 'var(--shadow-sm)' }}>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`text-xs px-1.5 py-0.5 rounded ${
                                q?.difficulty === 'Hard' ? 'bg-red-400/10 text-red-400'
                                : q?.difficulty === 'Medium' ? 'bg-amber-400/10 text-amber-400'
                                : 'bg-emerald-400/10 text-emerald-400'
                              }`}>{q?.difficulty ?? 'Medium'}</span>
                              <span className="text-xs text-muted-foreground">{q?.topic ?? ''}</span>
                            </div>
                            <p className="text-sm">{q?.question ?? ''}</p>
                          </div>
                          <button onClick={() => copyQuestion(q?.question ?? '', i)}
                            className="text-muted-foreground hover:text-foreground transition-colors p-1 flex-shrink-0">
                            {copiedIdx === i ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Score Board Bottom Bar */}
          <div className="border-t border-border px-4 py-3 bg-card flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-6">
              <div>
                <span className="text-xs text-muted-foreground">Avg Score</span>
                <p className={`text-lg font-bold font-mono ${getScoreColor(avgScore)}`}>
                  {avgScore > 0 ? avgScore.toFixed(1) : '--'}
                </p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Responses</span>
                <p className="text-lg font-bold font-mono">{evaluations.length}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Recommendation</span>
                <p className="text-sm font-medium">
                  {avgScore >= 7 ? 'Shortlist' : avgScore >= 5 ? 'Hold' : avgScore > 0 ? 'Reject' : '--'}
                </p>
              </div>
            </div>
            <button onClick={handleStop}
              className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors">
              End & Generate Report <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
