import { ArrowLeft } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useBlocker, useParams } from 'react-router';
import { QuizQuestionEditor, type QuestionChanges } from '../components/QuizEditor/QuizQuestionEditor';
import { useQuizLibrary } from '../storage/QuizLibraryContext';
import { findQuiz, QuizStorageError } from '../storage/quiz-storage';
import { getQuizDifficultyLabel, type Quiz, type QuizQuestion } from '../types/quiz-generation';
import styles from './QuizEditorPage.module.css';
import simpleStyles from './SimplePage.module.css';

interface WorkingCopy {
  base: Quiz;
  questions: QuizQuestion[];
}

function changed(question: QuizQuestion, original: QuizQuestion): boolean {
  return question.question !== original.question ||
    question.explanation !== original.explanation ||
    question.correctAnswerIndex !== original.correctAnswerIndex ||
    question.options.some((option, index) => option !== original.options[index]);
}

function validateQuestions(questions: QuizQuestion[]): { index: number; message: string } | null {
  for (const [index, question] of questions.entries()) {
    if (!question.question.trim()) return { index, message: 'Enter the question text.' };
    const options = question.options.map(option => option.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' '));
    if (options.length !== 4 || options.some(option => !option) || new Set(options).size !== 4) {
      return { index, message: 'Enter four distinct, nonempty answer options.' };
    }
    if (!Number.isInteger(question.correctAnswerIndex) || question.correctAnswerIndex < 0 || question.correctAnswerIndex >= options.length) {
      return { index, message: 'Choose one correct answer.' };
    }
    if (!question.explanation.trim()) return { index, message: 'Enter an explanation.' };
  }
  return null;
}

function UnsavedDialog({ stay, leave }: { stay: () => void; leave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }, []);

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="unsaved-heading" onCancel={event => {
      event.preventDefault();
      stay();
    }}>
      <h2 id="unsaved-heading">Leave with unsaved changes?</h2>
      <p>Your edits will be lost if you leave this page.</p>
      <div className={styles.dialogActions}>
        <button type="button" autoFocus onClick={stay}>Keep Editing</button>
        <button type="button" className={styles.primary} onClick={leave}>Leave Without Saving</button>
      </div>
    </dialog>
  );
}

function QuizEditor({ quiz }: { quiz: Quiz }) {
  const { updateQuiz, storageError } = useQuizLibrary();
  const initialQuestions = useMemo(() => structuredClone(quiz.questions), [quiz.questions]);
  const [working, setWorking] = useState<WorkingCopy | null>(null);
  const [selected, setSelected] = useState(0);
  const [feedback, setFeedback] = useState<{ status: 'success' | 'error'; message: string } | null>(null);
  const questions = working?.questions ?? initialQuestions;
  const hasChanges = working !== null;
  const blocker = useBlocker(hasChanges);

  useEffect(() => {
    if (!hasChanges) return;

    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasChanges]);

  function editQuestion(changes: QuestionChanges) {
    const base = working?.base ?? quiz;
    const updated = questions.map((question, index) => index === selected ? { ...question, ...changes } : question);
    const dirty = updated.some((question, index) => changed(question, base.questions[index]));
    setWorking(dirty ? { base, questions: updated } : null);
    setFeedback(null);
  }

  function persist(status: Quiz['status'], message: string) {
    const error = validateQuestions(questions);
    if (error) {
      setSelected(error.index);
      setFeedback({ status: 'error', message: 'Question ' + (error.index + 1) + '. ' + error.message });
      return;
    }

    try {
      updateQuiz(working?.base ?? quiz, { questions, status });
      setWorking(null);
      setFeedback({ status: 'success', message });
    } catch (error) {
      const message = error instanceof QuizStorageError ? error.message : 'Changes could not be saved.';
      setFeedback({ status: 'error', message });
    }
  }

  function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasChanges) persist('draft', 'Changes saved');
  }

  function changeStatus() {
    if (hasChanges) return;
    if (quiz.status === 'draft') {
      persist('ready', 'Quiz marked as ready.');
    } else {
      persist('draft', 'Quiz moved to draft.');
    }
  }

  function discardChanges() {
    setWorking(null);
    setFeedback(null);
  }

  return (
    <form className={styles.editor} onSubmit={saveChanges}>
      <header className={simpleStyles.page}>
        <h1>{quiz.title}</h1>
        <dl className={styles.metadata}>
          <div><dt>Movie</dt><dd>{quiz.movieTitle}</dd></div>
          <div><dt>Category</dt><dd>{quiz.category}</dd></div>
          <div><dt>Questions</dt><dd>{questions.length}</dd></div>
          <div><dt>Difficulty</dt><dd>{getQuizDifficultyLabel(questions)}</dd></div>
          <div>
            <dt>Status</dt>
            <dd><span className={styles.status}>{quiz.status === 'ready' ? 'Ready' : 'Draft'}</span></dd>
          </div>
        </dl>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.actions}>
          <button type="submit" className={styles.primary} disabled={!hasChanges}>Save Changes</button>
          <button type="button" disabled={!hasChanges} onClick={discardChanges}>Discard Changes</button>
          <button type="button" disabled={hasChanges} onClick={changeStatus}>
            {quiz.status === 'ready' ? 'Move to Draft' : 'Mark as Ready'}
          </button>
        </div>
        {hasChanges && <p className={styles.unsaved} role="status">Unsaved changes</p>}
      </div>
      {(storageError || feedback?.status === 'error') && (
        <p className={styles.feedback} role="alert">{feedback?.status === 'error' ? feedback.message : storageError}</p>
      )}
      {feedback?.status === 'success' && <p className={styles.feedback} role="status">{feedback.message}</p>}

      <nav className={styles.navigation} aria-label="Quiz questions">
        <div className={styles.questionNumbers}>
          {questions.map((question, index) => (
            <button
              type="button"
              key={question.id}
              aria-label={'Question ' + (index + 1)}
              aria-current={index === selected ? 'step' : undefined}
              onClick={() => setSelected(index)}
            >
              {index + 1}
            </button>
          ))}
        </div>
        <div className={styles.actions}>
          <button type="button" disabled={selected === 0} onClick={() => setSelected(index => index - 1)}>Previous</button>
          <button type="button" disabled={selected === questions.length - 1} onClick={() => setSelected(index => index + 1)}>Next</button>
        </div>
      </nav>

      <QuizQuestionEditor key={questions[selected].id} question={questions[selected]} index={selected} onChange={editQuestion} />
      {blocker.state === 'blocked' && <UnsavedDialog stay={blocker.reset} leave={blocker.proceed} />}
    </form>
  );
}

export function QuizEditorPage() {
  const { quizId } = useParams();
  const { library, storageError } = useQuizLibrary();
  const quiz = findQuiz(library, quizId);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [quizId]);

  return (
    <>
      <Link to="/my-quizzes" className={simpleStyles.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to My Quizzes
      </Link>
      {quiz ? <QuizEditor key={quiz.id} quiz={quiz} /> : (
        <section className={simpleStyles.page}>
          <h1>{storageError ? 'Couldn’t load saved quizzes' : 'Quiz not found'}</h1>
          <p>{storageError ?? 'Choose a saved quiz from My Quizzes.'}</p>
        </section>
      )}
    </>
  );
}
