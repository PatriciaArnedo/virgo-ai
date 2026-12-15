import { useEffect, useRef } from 'react';
import type { ResearchStatus } from '../../shared/chat';
import type { DisplayMessage } from '../hooks/useChat';
import { ChatMessage } from './ChatMessage';
import { Welcome } from './Welcome';

const statusLabels: Record<ResearchStatus, string> = {
  thinking: 'Virgo is thinking', searching: 'Searching the web',
  reading: 'Reading sources', answering: 'Putting the answer together',
};

type ConversationProps = {
  sessionId: string;
  messages: DisplayMessage[];
  status: ResearchStatus | null;
  researchEnabled: boolean | null;
  onSelectSuggestion: (suggestion: string) => void;
};

export function Conversation({
  sessionId,
  messages,
  status,
  researchEnabled,
  onSelectSuggestion,
}: ConversationProps) {
  const bottom = useRef<HTMLDivElement>(null);
  const pending = status !== null;

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, pending]);

  return (
    <div className="conversation-area">
      {messages.length === 0 ? (
        <Welcome researchEnabled={researchEnabled} disabled={pending} onSelectSuggestion={onSelectSuggestion} />
      ) : (
        <section className="messages" aria-label="Conversation" role="log" aria-live="polite">
          {messages.map((message, i) => <ChatMessage key={`${sessionId}-${i}`} message={message} />)}
        </section>
      )}
      {status && <p className="thinking" role="status">{statusLabels[status]}<span aria-hidden="true"> …</span></p>}
      <div ref={bottom} />
    </div>
  );
}
