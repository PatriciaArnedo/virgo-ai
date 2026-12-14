import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { chatRequestSchema } from '../shared/chat';
import type { Message, ResearchStatus, Source } from '../shared/chat';
import { readChatStream } from './chat-stream';

type DisplayMessage = Message & { sources?: Source[]; warnings?: string[] };
const statusLabels: Record<ResearchStatus, string> = {
  thinking: 'Virgo is thinking', searching: 'Searching the web',
  reading: 'Reading sources', answering: 'Putting the answer together',
};

export function App() {
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [tracingEnabled, setTracingEnabled] = useState<boolean | null>(null);
  const [researchEnabled, setResearchEnabled] = useState<boolean | null>(null);
  const [status, setStatus] = useState<ResearchStatus>('thinking');
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/health', { signal: controller.signal })
      .then((response) => response.json())
      .then((health) => {
        setTracingEnabled(typeof health.tracingEnabled === 'boolean' ? health.tracingEnabled : null);
        setResearchEnabled(typeof health.researchEnabled === 'boolean' ? health.researchEnabled : null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, pending]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (pending || !draft.trim()) return;
    const next: DisplayMessage[] = [...messages, { role: 'user', content: draft.trim() }];
    const request = chatRequestSchema.safeParse({ sessionId, messages: next.map(({ role, content }) => ({ role, content })) });
    if (!request.success) {
      setError('This conversation is getting long. Start a new one, or shorten your message.');
      return;
    }
    setPending(true);
    setStatus('thinking');
    setError('');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify(request.data),
        signal: AbortSignal.timeout(130_000),
      });
      if (!response.ok) throw new Error('Request failed');
      const result = await readChatStream(response, setStatus);
      setMessages([...next, { ...result.message, sources: result.sources, warnings: result.warnings }]);
      setDraft('');
    } catch {
      setError('I couldn’t finish that reply. Your message is still here—please try again.');
    } finally {
      setPending(false);
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  function newConversation() {
    setSessionId(crypto.randomUUID());
    setMessages([]);
    setDraft('');
    setError('');
    input.current?.focus();
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="wordmark" href="/" aria-label="Virgo home">virgo<span>.ai</span><img className="brand-mark" src="/brand/virgo-celestial.png" alt="" /></a>
        <p className="sidebar-caption">A LITTLE MORE CONSIDERED.</p>
        <button className="new-chat" onClick={newConversation} disabled={pending}>
          <span aria-hidden="true">＋</span> New conversation
        </button>
        <div className="sidebar-note"><img className="note-mark" src="/brand/virgo-celestial.png" alt="" /><p>A little clarity.<br />A thoughtful next step.</p></div>
        <p className="edition">YOUR PERSONAL ASSISTANT<br /><span>First edition · 01</span></p>
      </aside>
      <main className="main-panel">
        <header className="topbar"><span>YOUR SPACE TO THINK</span><span className="status"><i /> Here with you</span></header>
        <div className="conversation-area">
          {messages.length === 0 ? (
            <section className="welcome">
              <div className="emblem"><img src="/brand/virgo-celestial.png" alt="" /></div>
              <p className="eyebrow">MEET VIRGO</p>
              <h1>A thoughtful place<br />to start.</h1>
              <p className="intro">A decision to untangle, an idea to explore,<br className="desktop-break" /> or a question on your mind. Let’s work through it.</p>
              <div className="suggestions">
                {['Help me think through a decision', researchEnabled ? 'Help me research and compare my options' : 'Turn a big idea into a small first step'].map((suggestion) => (
                  <button key={suggestion} disabled={pending} onClick={() => { setDraft(suggestion); input.current?.focus(); }}>
                    {suggestion}<span aria-hidden="true">↗</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="messages" aria-label="Conversation" role="log" aria-live="polite">
              {messages.map((message, i) => (
                <article key={`${sessionId}-${i}`} className={`message ${message.role}`}>
                  <p className="message-author">{message.role === 'assistant' && <img className="author-mark" src="/brand/virgo-celestial.png" alt="" />}{message.role === 'user' ? 'YOU' : 'VIRGO'}</p>
                  <div className="message-content">{message.content}</div>
                  {Boolean(message.sources?.length) && (
                    <div className="sources" aria-label="Sources">
                      <p>Sources</p>
                      <ul>{message.sources!.map((source) => (
                        <li key={source.id}>
                          <a href={source.url} target="_blank" rel="noopener noreferrer">[{source.id}] {source.title || new URL(source.url).hostname} ↗</a>
                          <span>{source.evidence === 'page' ? 'Page read' : 'Search snippet only'} · Retrieved {new Date(source.fetchedAt).toLocaleDateString()}</span>
                        </li>
                      ))}</ul>
                    </div>
                  )}
                  {message.warnings?.map((warning) => <p className="research-warning" key={warning}>{warning}</p>)}
                </article>
              ))}
            </section>
          )}
          {pending && <p className="thinking" role="status">{statusLabels[status]}<span aria-hidden="true"> …</span></p>}
          <div ref={bottom} />
        </div>
        <div className="composer-area">
          {error && <p className="error" role="alert">{error}</p>}
          <form className="composer" onSubmit={send} aria-busy={pending}>
            <label className="sr-only" htmlFor="message">Message Virgo</label>
            <textarea id="message" ref={input} value={draft} disabled={pending} maxLength={16_000} rows={2}
              onChange={(event) => setDraft(event.target.value)} placeholder="What’s on your mind?"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} />
            <div className="composer-bottom"><span>Enter to send · Shift + Enter for a new line</span><button className="send" type="submit" aria-label="Send message" disabled={pending || !draft.trim()}>↑</button></div>
          </form>
          <p className="footnote">{researchEnabled === true ? 'Web research is on; queries and page URLs are sent to Tavily.' : researchEnabled === false ? 'Web research is off.' : 'Checking research status…'} Conversations aren’t saved.<br />Messages are sent to OpenAI. {tracingEnabled === true ? 'Arize AX tracing is on (including research inputs and results).' : tracingEnabled === false ? 'Arize AX tracing is off.' : 'Checking tracing status…'}</p>
        </div>
      </main>
    </div>
  );
}
