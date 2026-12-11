import type { QuizFact, QuizQuestion } from '../../types/quiz-generation';
import { DetailsImage } from '../MovieDetails/DetailsImage';
import { SourceLink } from '../MovieDetails/DetailsContent';
import { formatMoney, formatReleaseDate, formatRuntime } from '../MovieDetails/movie-format';
import styles from './QuizQuestionEditor.module.css';

export type QuestionChanges = Partial<Pick<QuizQuestion, 'question' | 'options' | 'correctAnswerIndex' | 'explanation'>>;

function formatFact(fact: QuizFact): string {
  switch (fact.category) {
    case 'cast': return [fact.value.name, ...(fact.value.characters ?? [])].join(' · ');
    case 'crew': return [fact.value.name, ...fact.value.jobs].join(' · ');
    case 'production': return [fact.value.name, fact.value.originCountry].filter(Boolean).join(' · ');
    case 'movie': {
      if (fact.id === 'movie_release_date' && typeof fact.value === 'string') {
        return formatReleaseDate(fact.value);
      }
      if (typeof fact.value === 'number') {
        if (fact.id === 'movie_runtime') return formatRuntime(fact.value);
        if (fact.id === 'movie_budget' || fact.id === 'movie_revenue') return formatMoney(fact.value);
      }
      return Array.isArray(fact.value) ? fact.value.join(', ') : String(fact.value);
    }
  }
}

function QuestionSources({ question }: { question: QuizQuestion }) {
  const { image, supportingFacts } = question;
  return (
    <aside className={styles.sources} aria-labelledby="supporting-facts-heading">
      {question.type === 'image' && (
        <section className={styles.imageSection} aria-labelledby="linked-image-heading">
          <h2 id="linked-image-heading">Linked image</h2>
          <div className={styles.image}>
            <DetailsImage src={image?.imageUrl ?? null} alt={image?.name ?? 'Question image'} kind="gallery" fit="contain" eager />
          </div>
          {image && <SourceLink href={image.sourceUrl}>Image source on TMDB</SourceLink>}
        </section>
      )}

      <h2 id="supporting-facts-heading">Supporting facts</h2>
      {supportingFacts.length === 0 ? <p className={styles.empty}>No supporting facts available.</p> : (
        <ul className={styles.facts}>
          {supportingFacts.map(fact => (
            <li key={fact.id}>
              <p className={styles.factLabel}>{fact.label}</p>
              <p>{formatFact(fact)}</p>
              <SourceLink href={fact.sourceUrl} label={'TMDB source for ' + fact.label}>TMDB source</SourceLink>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

interface QuizQuestionEditorProps {
  question: QuizQuestion;
  index: number;
  onChange: (changes: QuestionChanges) => void;
}

export function QuizQuestionEditor({ question, index, onChange }: QuizQuestionEditorProps) {
  return (
    <div className={styles.workspace}>
      <section className={styles.fields} aria-labelledby="question-heading">
        <header className={styles.heading}>
          <h2 id="question-heading">Question {index + 1}</h2>
          <span>{question.type === 'image' ? 'Image question' : 'Text question'}</span>
        </header>

        <label className={styles.field} htmlFor="question-text">Question text
          <textarea id="question-text" rows={3} value={question.question}
            onChange={event => onChange({ question: event.target.value })} />
        </label>

        <fieldset className={styles.options}>
          <legend>Answer options</legend>
          <p>Choose the correct answer.</p>
          {question.options.map((option, optionIndex) => (
            <div className={styles.option} key={optionIndex}>
              <input type="radio" name="correct-answer" aria-label={'Mark option ' + (optionIndex + 1) + ' as correct'}
                checked={question.correctAnswerIndex === optionIndex}
                onChange={() => onChange({ correctAnswerIndex: optionIndex })} />
              <label className={styles.field} htmlFor={'option-' + optionIndex}>Option {optionIndex + 1}
                <input id={'option-' + optionIndex} type="text" value={option} onChange={event => {
                  const text = event.target.value;
                  onChange({ options: question.options.map((value, position) => position === optionIndex ? text : value) });
                }} />
              </label>
            </div>
          ))}
        </fieldset>

        <label className={styles.field} htmlFor="question-explanation">Explanation
          <textarea id="question-explanation" rows={3} value={question.explanation}
            onChange={event => onChange({ explanation: event.target.value })} />
        </label>
      </section>
      <QuestionSources question={question} />
    </div>
  );
}
