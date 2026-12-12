import React, { useState } from 'react';
import { BookOpen, CheckCircle2, ClipboardCheck, GraduationCap, RefreshCw, XCircle } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { getGuestId } from '../utils/media';
import type { MdcatAttempt, MdcatQuestion } from '../types';

interface MdcatViewProps {
  token: string | null;
  attempts: MdcatAttempt[];
  onRecordAttempt: (attempt: MdcatAttempt) => void;
}

const SUBJECT_TOPICS: Record<string, string[]> = {
  Biology: [
    'Cell Structure & Function',
    'Biological Molecules & Enzymes',
    'Bioenergetics (Photosynthesis & Respiration)',
    'Acellular Life & Prokaryotes',
    'Nervous & Chemical Coordination',
    'Genetics, Inheritance & Evolution',
    'Immunity & Circulation',
  ],
  Chemistry: [
    'Atomic Structure & Chemical Bonding',
    'Gases, Liquids & Solids',
    'Chemical Equilibrium & Kinetics',
    'Thermochemistry & Electrochemistry',
    's, p, d Block Elements',
    'Hydrocarbons, Alcohols & Carbonyls',
    'Macromolecules & Biochemistry',
  ],
  Physics: [
    'Vectors, Force & Motion',
    'Work, Energy & Circular Motion',
    'Waves, Oscillations & Thermodynamics',
    'Electrostatics & Current Electricity',
    'Electromagnetism & Electromagnetic Induction',
    'Electronics & Modern Physics',
    'Nuclear Physics',
  ],
  English: [
    'Vocabulary & Contextual Synonyms',
    'Subject-Verb Agreement & Tenses',
    'Prepositions, Articles & Modifiers',
    'Sentence Correction & Punctuation',
  ],
  'Logical Reasoning': [
    'Critical Thinking & Assumptions',
    'Letter & Number Series',
    'Cause and Effect / Course of Action',
    'Logical Deduction & Syllogisms',
  ],
};

export const MdcatView: React.FC<MdcatViewProps> = ({
  token,
  attempts,
  onRecordAttempt,
}) => {
  const [subject, setSubject] = useState('Biology');
  const [topic, setTopic] = useState(SUBJECT_TOPICS.Biology[0]);
  const [customTopic, setCustomTopic] = useState('');
  const [difficulty, setDifficulty] = useState('Challenging PMDC Pattern');
  const [count, setCount] = useState(5);

  const [questions, setQuestions] = useState<MdcatQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [notesMarkdown, setNotesMarkdown] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubjectChange = (newSubj: string) => {
    setSubject(newSubj);
    setTopic(SUBJECT_TOPICS[newSubj]?.[0] || '');
  };

  const activeTopic = customTopic.trim() || topic;

  const generateMcqs = async () => {
    setError('');
    setLoading(true);
    setNotesMarkdown('');
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Guest-Id': getGuestId(),
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/ai/mdcat', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          action: 'quiz',
          subject,
          topic: activeTopic,
          difficulty,
          count,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate MDCAT test.');
        return;
      }
      setQuestions(data.questions || []);
    } catch {
      setError('Network error while generating MCQs.');
    } finally {
      setLoading(false);
    }
  };

  const generateNotes = async () => {
    setError('');
    setLoading(true);
    setQuestions([]);
    setNotesMarkdown('');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Guest-Id': getGuestId(),
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/ai/mdcat', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          action: 'notes',
          subject,
          topic: activeTopic,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not generate revision notes.');
        return;
      }
      setNotesMarkdown(data.markdown || '');
    } catch {
      setError('Network error while generating notes.');
    } finally {
      setLoading(false);
    }
  };

  const submitTest = () => {
    if (questions.length === 0) return;
    let correctCount = 0;
    const missed: string[] = [];
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) {
        correctCount += 1;
      } else {
        missed.push(q.topic);
      }
    }
    setSubmitted(true);
    onRecordAttempt({
      id: crypto.randomUUID(),
      subject,
      topic: activeTopic,
      total: questions.length,
      correct: correctCount,
      weakTopics: Array.from(new Set(missed)),
      createdAt: Date.now(),
    });
  };

  const totalAnswered = attempts.reduce((acc, a) => acc + a.total, 0);
  const totalCorrect = attempts.reduce((acc, a) => acc + a.correct, 0);
  const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0f1117] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Config Card */}
        <div className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="w-6 h-6 text-emerald-500" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  MDCAT Expert Mode (PMDC Syllabus)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  AI-generated conceptual practice aligned with PMDC syllabus · {attempts.length} tests · {accuracy}% accuracy
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Subject
              </label>
              <select
                value={subject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white"
              >
                {Object.keys(SUBJECT_TOPICS).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                PMDC Chapter
              </label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white"
              >
                {(SUBJECT_TOPICS[subject] || []).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Difficulty / Mode
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white"
              >
                <option value="Challenging PMDC Pattern">Challenging PMDC Pattern</option>
                <option value="Numerical & Conceptual Mix">Numerical & Conceptual Mix</option>
                <option value="Full Mock High-Yield">Full Mock High-Yield</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                MCQ Count
              </label>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm tabular-nums text-slate-900 dark:text-white"
              >
                <option value={5}>5 MCQs (Quick)</option>
                <option value={10}>10 MCQs (Chapter Test)</option>
                <option value={15}>15 MCQs (Extended Mock)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Optional custom topic (e.g. Krebs cycle ATP yield, Kirchhoff laws, SN1 vs SN2)"
              className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={generateMcqs}
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ClipboardCheck className="w-4 h-4" />}
              Generate Practice Test
            </button>
            <button
              type="button"
              onClick={generateNotes}
              disabled={loading}
              className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-[#2a3040] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              Revision Notes
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-500">
              {error}
            </div>
          )}
        </div>

        {/* Quiz Area */}
        {questions.length > 0 && (
          <div className="space-y-4">
            {questions.map((q, qIdx) => {
              const chosen = answers[q.id];
              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                    <span className="font-mono text-emerald-500 mr-2 tabular-nums">
                      Q{qIdx + 1}.
                    </span>
                    {q.question}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => {
                      const isSelected = chosen === oIdx;
                      const isRight = q.correctIndex === oIdx;
                      let cls =
                        'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1e2230] text-slate-800 dark:text-slate-200 hover:border-emerald-500/50';
                      if (submitted) {
                        if (isRight) {
                          cls =
                            'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                        } else if (isSelected) {
                          cls =
                            'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                        }
                      } else if (isSelected) {
                        cls =
                          'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${cls}`}
                        >
                          <span>
                            <strong className="font-mono mr-1.5">
                              {String.fromCharCode(65 + oIdx)}.
                            </strong>
                            {opt}
                          </span>
                          {submitted && isRight && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          )}
                          {submitted && isSelected && !isRight && (
                            <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {submitted && (
                    <div className="mt-2 rounded-xl bg-slate-100 dark:bg-[#212634] p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        Scientific Explanation:{' '}
                      </strong>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}

            {!submitted ? (
              <button
                type="button"
                onClick={submitTest}
                className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
              >
                Submit & View Scientific Explanations
              </button>
            ) : (
              <div className="bg-emerald-600/15 border border-emerald-500/30 rounded-2xl p-4 text-center text-sm font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                Score:{' '}
                {questions.filter((q) => answers[q.id] === q.correctIndex).length} /{' '}
                {questions.length}
              </div>
            )}
          </div>
        )}

        {/* Revision Notes Area */}
        {notesMarkdown && (
          <div className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <MarkdownRenderer content={notesMarkdown} />
          </div>
        )}

        {/* Recent Attempts Tracker */}
        {attempts.length > 0 && (
          <div className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
              Recent Performance & Weak Topics
            </h3>
            <div className="space-y-2">
              {attempts.slice(0, 6).map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 border-b last:border-b-0 border-slate-200 dark:border-slate-800 text-xs"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {a.subject} · {a.topic}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {a.correct}/{a.total} ({Math.round((a.correct / a.total) * 100)}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
