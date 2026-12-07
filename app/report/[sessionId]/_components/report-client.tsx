'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Brain, FileText, ArrowLeft, Download, CheckCircle2, XCircle, AlertTriangle, Award, MessageSquare, Clock, TrendingUp } from 'lucide-react';

export function ReportClient({ sessionId }: { sessionId: string }) {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetch(`/api/report/${sessionId}`)
      .then((r) => r.json())
      .then((data) => { setReport(data?.session ?? null); setLoading(false); })
      .catch(() => setLoading(false));
  }, [sessionId]);

  const getScoreColor = (score: number) => {
    if (score >= 8) return 'text-emerald-400';
    if (score >= 5) return 'text-amber-400';
    return 'text-red-400';
  };

  const getRecIcon = (rec: string) => {
    const r = rec?.toLowerCase?.() ?? '';
    if (r.includes('pass')) return { icon: CheckCircle2, color: 'text-emerald-400' };
    if (r.includes('borderline')) return { icon: AlertTriangle, color: 'text-amber-400' };
    return { icon: XCircle, color: 'text-red-400' };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h2 className="text-xl font-display font-bold">Report Not Found</h2>
          <button onClick={() => router.push('/setup')} className="text-primary hover:underline text-sm mt-2">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const evals = report?.evaluations ?? [];
  const transcripts = report?.transcripts ?? [];
  const avgScore = evals.length > 0 ? evals.reduce((a: number, e: any) => a + (e?.overallScore ?? 0), 0) / evals.length : 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur border-b border-border">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.push('/setup')} className="text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-primary" />
              <span className="font-display font-bold">Interview Report</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {/* Summary Card */}
        <div className="bg-card rounded-xl p-6" style={{ boxShadow: 'var(--shadow-md)' }}>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-display font-bold tracking-tight">{report?.jobRole ?? 'Interview'}</h1>
              <p className="text-muted-foreground text-sm mt-1">
                {report?.techStack?.join?.(', ') ?? ''} • {report?.difficulty ?? ''} Level
              </p>
              <div className="flex items-center gap-4 mt-3 text-sm text-muted-foreground">
                <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {report?.duration ?? 45} min</span>
                <span className="flex items-center gap-1"><MessageSquare className="w-4 h-4" /> {evals.length} Q&A exchanges</span>
                <span className="flex items-center gap-1"><TrendingUp className="w-4 h-4" /> {transcripts.length} segments</span>
              </div>
            </div>
            <div className="text-right">
              <div className={`text-4xl font-bold font-mono ${getScoreColor(avgScore)}`}>
                {avgScore > 0 ? avgScore.toFixed(1) : '--'}<span className="text-lg text-muted-foreground">/10</span>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {avgScore >= 7 ? 'Recommended: Shortlist' : avgScore >= 5 ? 'Recommended: Hold' : avgScore > 0 ? 'Recommended: Reject' : ''}
              </p>
            </div>
          </div>
        </div>

        {/* Evaluations */}
        {evals.map((ev: any, i: number) => {
          const rec = getRecIcon(ev?.recommendation ?? '');
          return (
            <div key={i} className="bg-card rounded-xl p-5" style={{ boxShadow: 'var(--shadow-sm)' }}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-muted-foreground">Exchange #{i + 1}</span>
                <span className={`flex items-center gap-1 text-xs ${rec.color}`}>
                  <rec.icon className="w-3 h-3" /> {ev?.recommendation ?? ''}
                </span>
              </div>
              <div className="mb-3">
                <p className="text-xs text-primary font-semibold mb-1">HR Question:</p>
                <p className="text-sm bg-muted/30 rounded-lg p-2">{ev?.hrQuestion ?? ''}</p>
              </div>
              <div className="mb-3">
                <p className="text-xs text-amber-400 font-semibold mb-1">Candidate Response:</p>
                <p className="text-sm bg-muted/30 rounded-lg p-2">{ev?.candidateResponse ?? ''}</p>
              </div>
              <p className="text-sm text-muted-foreground mb-3">{ev?.summary ?? ''}</p>
              <div className="flex gap-4 text-sm">
                <span>Tech: <strong className={getScoreColor(ev?.technicalScore ?? 0)}>{ev?.technicalScore ?? 0}</strong></span>
                <span>Clarity: <strong className={getScoreColor(ev?.clarityScore ?? 0)}>{ev?.clarityScore ?? 0}</strong></span>
                <span>Depth: <strong className={getScoreColor(ev?.depthScore ?? 0)}>{ev?.depthScore ?? 0}</strong></span>
                <span>Problem Solving: <strong className={getScoreColor(ev?.problemSolvingScore ?? 0)}>{ev?.problemSolvingScore ?? 0}</strong></span>
                <span>Overall: <strong className={getScoreColor(ev?.overallScore ?? 0)}>{ev?.overallScore ?? 0}</strong></span>
              </div>
              {((ev?.strengths?.length ?? 0) > 0 || (ev?.gaps?.length ?? 0) > 0) && (
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <div>
                    {(ev?.strengths ?? []).map((s: string, j: number) => (
                      <p key={j} className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />{s}</p>
                    ))}
                  </div>
                  <div>
                    {(ev?.gaps ?? []).map((g: string, j: number) => (
                      <p key={j} className="text-xs text-red-400 flex items-center gap-1"><XCircle className="w-3 h-3" />{g}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Full Transcript */}
        <div className="bg-card rounded-xl p-5" style={{ boxShadow: 'var(--shadow-sm)' }}>
          <h2 className="text-lg font-display font-bold mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" /> Full Transcript
          </h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {transcripts.map((t: any, i: number) => (
              <div key={i} className="flex gap-3">
                <div className={`w-1 rounded-full flex-shrink-0 ${t?.speaker === 'HR' ? 'bg-primary' : 'bg-amber-400'}`} />
                <div>
                  <span className={`text-xs font-semibold ${t?.speaker === 'HR' ? 'text-primary' : 'text-amber-400'}`}>
                    {t?.speaker ?? 'Unknown'}
                  </span>
                  <p className="text-sm">{t?.text ?? ''}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-center pb-8">
          <button onClick={() => router.push('/setup')}
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-2.5 rounded-lg font-medium transition-colors">
            Start New Interview
          </button>
        </div>
      </main>
    </div>
  );
}
