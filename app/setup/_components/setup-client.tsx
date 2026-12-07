'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Brain, Briefcase, Code2, BarChart3, Clock, Rocket, LogOut, X, Plus, ChevronRight, Zap, Radio, Video, RefreshCw, CheckCircle2 } from 'lucide-react';

const TECH_OPTIONS = [
  'Node.js', 'React', 'TypeScript', 'JavaScript', 'Python', 'Java', 'Go',
  'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'AWS', 'Docker', 'Kubernetes',
  'GraphQL', 'REST API', 'Next.js', 'Express', 'NestJS', 'Django',
  'System Design', 'Data Structures', 'Algorithms', 'CI/CD', 'Microservices',
];

export function SetupClient({ userName }: { userName: string }) {
  const [jobRole, setJobRole] = useState('');
  const [techStack, setTechStack] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState('Mid');
  const [duration, setDuration] = useState(45);
  const [customTech, setCustomTech] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Transcript source
  const [sourceMode, setSourceMode] = useState<'demo' | 'graph' | 'workiq'>('demo');
  const [workiqAvailable, setWorkiqAvailable] = useState(false);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [myName, setMyName] = useState('');
  const [loadingMeetings, setLoadingMeetings] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<any>(null);
  const [speakers, setSpeakers] = useState<string[]>([]);
  const [hrSpeaker, setHrSpeaker] = useState('');
  const [loadingSpeakers, setLoadingSpeakers] = useState(false);

  const loadMeetings = async () => {
    setLoadingMeetings(true);
    try {
      const res = await fetch('/api/meetings/transcribed');
      const data = await res.json();
      setMeetings(data?.meetings ?? []);
      setMyName(data?.myName ?? '');
    } catch {
      setMeetings([]);
    } finally {
      setLoadingMeetings(false);
    }
  };

  useEffect(() => {
    if ((sourceMode === 'graph' || sourceMode === 'workiq') && meetings.length === 0 && !loadingMeetings) loadMeetings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceMode]);

  useEffect(() => {
    fetch('/api/workiq/status').then(r => r.json()).then(d => setWorkiqAvailable(d?.connected ?? false)).catch(() => {});
  }, []);

  const pickMeeting = async (m: any) => {
    setSelectedMeeting(m);
    setSpeakers([]);
    setHrSpeaker('');
    setLoadingSpeakers(true);
    try {
      const res = await fetch(`/api/meetings/speakers?meetingId=${encodeURIComponent(m.graphMeetingId)}`);
      const data = await res.json();
      const sp: string[] = data?.speakers ?? [];
      setSpeakers(sp);
      // Default HR speaker = the signed-in user's display name if present in the transcript
      const mine = sp.find((s: string) => myName && s.toLowerCase().includes(myName.toLowerCase().split(' ')[0]));
      setHrSpeaker(mine ?? sp[0] ?? '');
    } catch {
      setSpeakers([]);
    } finally {
      setLoadingSpeakers(false);
    }
  };

  const addTech = (tech: string) => {
    if (!techStack.includes(tech)) setTechStack([...techStack, tech]);
  };
  const removeTech = (tech: string) => setTechStack(techStack.filter((t: string) => t !== tech));
  const addCustomTech = () => {
    if (customTech.trim() && !techStack.includes(customTech.trim())) {
      setTechStack([...techStack, customTech.trim()]);
      setCustomTech('');
    }
  };

  const handleStart = async () => {
    if (!jobRole.trim()) return;
    setLoading(true);
    try {
      const candidateName =
        (sourceMode === 'graph' || sourceMode === 'workiq') && speakers.length > 0
          ? speakers.find((s: string) => s !== hrSpeaker) ?? 'Candidate'
          : 'Candidate';
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobRole,
          techStack,
          difficulty,
          duration,
          sourceMode,
          mockMode: sourceMode === 'demo',
          ...(sourceMode === 'workiq' && { meetingGraphId: selectedMeeting?.graphMeetingId, meetingId: selectedMeeting?.graphMeetingId }),
          meetingGraphId: selectedMeeting?.graphMeetingId,
          meetingId: selectedMeeting?.graphMeetingId,
          hrSpeaker,
          candidateName,
        }),
      });
      const data = await res.json();
      if (data?.sessionId) {
        router.push(`/dashboard/${data.sessionId}`);
      }
    } catch (error) {
      console.error('Failed to create session:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur border-b border-border">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Brain className="w-6 h-6 text-primary" />
            <span className="font-display font-bold text-lg">InterviewIQ</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">Welcome, {userName}</span>
            <button onClick={() => signOut({ redirectTo: '/login' })}
              className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors">
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-display font-bold tracking-tight mb-2">Set Up Your Interview</h1>
          <p className="text-muted-foreground">Configure the AI evaluator for the technical round</p>
        </div>

        <div className="bg-card rounded-xl p-6 space-y-6" style={{ boxShadow: 'var(--shadow-md)' }}>
          {/* Job Role */}
          <div>
            <label className="text-sm font-medium mb-2 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-primary" /> Job Role
            </label>
            <input type="text" value={jobRole} onChange={(e) => setJobRole(e.target.value)}
              className="w-full bg-secondary rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="e.g. Senior Node.js Developer, Full Stack Engineer" />
          </div>

          {/* Tech Stack */}
          <div>
            <label className="text-sm font-medium mb-2 flex items-center gap-2">
              <Code2 className="w-4 h-4 text-primary" /> Tech Stack
            </label>
            <div className="flex flex-wrap gap-2 mb-3">
              {techStack.map((tech: string) => (
                <span key={tech} className="bg-primary/20 text-primary text-xs font-medium px-3 py-1.5 rounded-full flex items-center gap-1">
                  {tech}
                  <button onClick={() => removeTech(tech)}><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 mb-3">
              <input type="text" value={customTech} onChange={(e) => setCustomTech(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCustomTech()}
                className="flex-1 bg-secondary rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Add custom tech..." />
              <button onClick={addCustomTech} className="bg-secondary hover:bg-secondary/80 p-2 rounded-lg transition-colors">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TECH_OPTIONS.filter((t: string) => !techStack.includes(t)).slice(0, 15).map((tech: string) => (
                <button key={tech} onClick={() => addTech(tech)}
                  className="bg-muted hover:bg-muted/80 text-muted-foreground text-xs px-2.5 py-1 rounded-full transition-colors">
                  + {tech}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div>
            <label className="text-sm font-medium mb-2 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" /> Difficulty Level
            </label>
            <div className="grid grid-cols-4 gap-2">
              {['Beginner', 'Mid', 'Senior', 'Lead'].map((level: string) => (
                <button key={level} onClick={() => setDifficulty(level)}
                  className={`py-2 rounded-lg text-sm font-medium transition-all ${
                    difficulty === level ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  }`}>
                  {level}
                </button>
              ))}
            </div>
          </div>

          {/* Duration */}
          <div>
            <label className="text-sm font-medium mb-2 flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" /> Interview Duration
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[30, 45, 60, 90].map((mins: number) => (
                <button key={mins} onClick={() => setDuration(mins)}
                  className={`py-2 rounded-lg text-sm font-medium transition-all ${
                    duration === mins ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  }`}>
                  {mins} min
                </button>
              ))}
            </div>
          </div>

          {/* Transcript Source */}
          <div>
            <label className="text-sm font-medium mb-2 flex items-center gap-2">
              <Radio className="w-4 h-4 text-primary" /> Transcript Source
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => setSourceMode('demo')}
                className={`py-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  sourceMode === 'demo' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}>
                <Zap className="w-4 h-4" /> Demo
              </button>
              <button onClick={() => setSourceMode('graph')}
                className={`py-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  sourceMode === 'graph' ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                }`}>
                <Video className="w-4 h-4" /> Post-Meeting
              </button>
              <button onClick={() => setSourceMode('workiq')} disabled={!workiqAvailable}
                className={`py-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                  sourceMode === 'workiq' ? 'bg-emerald-600 text-white' : workiqAvailable ? 'bg-secondary text-secondary-foreground hover:bg-secondary/80' : 'bg-secondary/50 text-muted-foreground cursor-not-allowed'
                }`}>
                <Radio className="w-4 h-4" /> {workiqAvailable ? 'Live Work IQ' : 'Live (needs Copilot)'}
              </button>
            </div>
          </div>

          {sourceMode === 'demo' && (
            <div className="bg-primary/10 border border-primary/20 rounded-lg p-4 flex items-start gap-3">
              <Zap className="w-5 h-5 text-primary mt-0.5" />
              <div>
                <p className="text-sm font-medium">Demo Mode</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Runs a simulated Node.js interview transcript with real AI evaluation — great for a quick walkthrough.
                </p>
              </div>
            </div>
          )}

          {sourceMode === 'workiq' && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 flex items-start gap-3">
              <Radio className="w-5 h-5 text-emerald-500 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-emerald-400">Live Work IQ Mode</p>
                <p className="text-xs text-muted-foreground mt-1">Connects to Microsoft 365 Copilot Work IQ to fetch live meeting transcripts. Select a meeting and HR speaker below, then start — the AI evaluator scores answers in real-time.</p>
              </div>
            </div>
          )}

          {(sourceMode === 'graph' || sourceMode === 'workiq') && (
            <div className="bg-secondary/50 border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium flex items-center gap-2">
                  <Video className="w-4 h-4 text-primary" /> Select a recorded Teams meeting
                </p>
                <button onClick={loadMeetings} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                  <RefreshCw className={`w-3 h-3 ${loadingMeetings ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Pulls the actual transcript from a meeting you hosted (Teams transcription must have been on). The AI then evaluates the real candidate responses.
              </p>
              {loadingMeetings && <p className="text-xs text-muted-foreground">Loading meetings…</p>}
              {!loadingMeetings && meetings.length === 0 && (
                <p className="text-xs text-amber-400">No transcribed meetings found in the last 45 days. Host a meeting with transcription enabled, then refresh.</p>
              )}
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {meetings.map((m: any) => (
                  <button key={m.graphMeetingId} onClick={() => pickMeeting(m)}
                    className={`w-full text-left rounded-lg p-3 border transition-all ${
                      selectedMeeting?.graphMeetingId === m.graphMeetingId ? 'border-primary bg-primary/10' : 'border-border bg-card hover:border-primary/50'
                    }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{m.subject}</span>
                      {selectedMeeting?.graphMeetingId === m.graphMeetingId && <CheckCircle2 className="w-4 h-4 text-primary" />}
                    </div>
                    <span className="text-xs text-muted-foreground">{m.start ? new Date(m.start).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : ''} • {m.transcriptCount} transcript(s)</span>
                  </button>
                ))}
              </div>
              {selectedMeeting && (
                <div className="pt-2 border-t border-border">
                  {loadingSpeakers && <p className="text-xs text-muted-foreground">Reading participants…</p>}
                  {!loadingSpeakers && speakers.length > 0 && (
                    <div>
                      <p className="text-xs font-medium mb-1.5">Who is the interviewer (HR)?</p>
                      <div className="flex flex-wrap gap-1.5">
                        {speakers.map((s: string) => (
                          <button key={s} onClick={() => setHrSpeaker(s)}
                            className={`text-xs px-2.5 py-1 rounded-full transition-colors ${
                              hrSpeaker === s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
                            }`}>
                            {s}
                          </button>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">
                        Everyone else is treated as the candidate. Candidate responses are what the AI evaluates.
                      </p>
                    </div>
                  )}
                  {!loadingSpeakers && speakers.length === 0 && (
                    <p className="text-xs text-amber-400">Could not read participants from this transcript.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Start Button */}
          <button onClick={handleStart} disabled={!jobRole.trim() || loading || ((sourceMode === 'graph' || sourceMode === 'workiq') && (!selectedMeeting || !hrSpeaker))}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 text-lg">
            <Rocket className="w-5 h-5" />
            {loading ? 'Creating Session...' : 'Start Interview Session'}
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Previous Sessions */}
        <PreviousSessions />
      </main>
    </div>
  );
}

function PreviousSessions() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const router = useRouter();

  const load = async () => {
    if (loaded) return;
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      setSessions(data?.sessions ?? []);
    } catch {}
    setLoaded(true);
  };

  return (
    <div className="mt-8">
      <button onClick={load} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
        {loaded ? 'Previous Sessions' : 'Load Previous Sessions'}
      </button>
      {loaded && sessions.length > 0 && (
        <div className="mt-4 space-y-2">
          {sessions.map((s: any) => (
            <div key={s?.id} className="bg-card rounded-lg p-4 flex items-center justify-between" style={{ boxShadow: 'var(--shadow-sm)' }}>
              <div>
                <p className="font-medium text-sm">{s?.jobRole ?? 'Unknown Role'}</p>
                <p className="text-xs text-muted-foreground">
                  {s?.status ?? 'unknown'} • Score: {s?.overallScore?.toFixed?.(1) ?? 'N/A'}
                </p>
              </div>
              <button onClick={() => {
                if (s?.status === 'completed') router.push(`/report/${s?.id}`);
                else router.push(`/dashboard/${s?.id}`);
              }} className="text-primary text-sm hover:underline flex items-center gap-1">
                {s?.status === 'completed' ? 'View Report' : 'Resume'} <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


