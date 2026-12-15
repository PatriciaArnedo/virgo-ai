import { useRef } from 'react';
import { useChat } from '../hooks/useChat';
import { useServiceStatus } from '../hooks/useServiceStatus';
import { Sidebar } from './Sidebar';
import { ChatHeader } from './ChatHeader';
import { Conversation } from './Conversation';
import { ChatComposer } from './ChatComposer';
import { PrivacyNotice } from './PrivacyNotice';

export function ChatPage() {
  const chat = useChat();
  const serviceStatus = useServiceStatus();
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = chat.turn?.phase === 'pending';

  function selectSuggestion(suggestion: string) {
    chat.setDraft(suggestion);
    input.current?.focus();
  }

  return (
    <div className="app-shell">
      <Sidebar onNewConversation={chat.reset} disabled={pending} />
      <main className="main-panel">
        <ChatHeader />
        <Conversation
          sessionId={chat.sessionId}
          messages={chat.messages}
          status={chat.turn?.phase === 'pending' ? chat.turn.status : null}
          researchEnabled={serviceStatus.researchEnabled}
          onSelectSuggestion={selectSuggestion}
        />
        <div className="composer-area">
          <ChatComposer
            inputRef={input}
            sessionId={chat.sessionId}
            draft={chat.draft}
            error={chat.error}
            phase={chat.turn?.phase ?? null}
            onDraftChange={chat.setDraft}
            onSend={chat.send}
            onRetry={chat.retry}
            onEdit={chat.edit}
          />
          <PrivacyNotice {...serviceStatus} />
        </div>
      </main>
    </div>
  );
}
