import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

type ChatComposerProps = {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  sessionId: string;
  draft: string;
  error: string;
  phase: 'pending' | 'failed' | null;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  onRetry: () => void;
  onEdit: () => void;
};

export function ChatComposer({
  inputRef,
  sessionId,
  draft,
  error,
  phase,
  onDraftChange,
  onSend,
  onRetry,
  onEdit,
}: ChatComposerProps) {
  const retry = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Focus after the composer or retry button is enabled and rendered.
    if (phase === 'failed') retry.current?.focus();
    else if (phase === null) inputRef.current?.focus();
  }, [phase, sessionId, inputRef]);

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {phase === 'failed' && (
        <div className="retry-actions" aria-label="Unanswered message actions">
          <button ref={retry} onClick={onRetry}>Retry reply</button>
          <button onClick={onEdit}>Edit message</button>
        </div>
      )}
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
        }}
        aria-busy={phase === 'pending'}
      >
        <label className="sr-only" htmlFor="message">Message Virgo</label>
        <textarea
          id="message"
          ref={inputRef}
          value={draft}
          disabled={phase !== null}
          maxLength={16_000}
          rows={2}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder={phase === 'failed'
            ? 'Retry or edit your unanswered message above.'
            : 'What’s on your mind?'}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="composer-bottom">
          <span>Enter to send · Shift + Enter for a new line</span>
          <button
            className="send"
            type="submit"
            aria-label="Send message"
            disabled={phase !== null || !draft.trim()}
          >
            ↑
          </button>
        </div>
      </form>
    </>
  );
}
