import type { DisplayMessage } from '../hooks/useChat';

export function ChatMessage({ message }: { message: DisplayMessage }) {
  return (
    <article className={`message ${message.role}`}>
      <p className="message-author">
        {message.role === 'assistant' && <img className="author-mark" src="/brand/virgo-celestial.png" alt="" />}
        {message.role === 'user' ? 'YOU' : 'VIRGO'}
      </p>
      <div className="message-content">{message.content}</div>
      {!!message.sources?.length && (
        <div className="sources" aria-label="Sources">
          <p>Sources</p>
          <ul>{message.sources.map((source) => (
            <li key={source.id}>
              <a href={source.url} target="_blank" rel="noopener noreferrer">[{source.id}] {source.title || new URL(source.url).hostname} ↗</a>
              <span>{source.evidence === 'page' ? 'Page read' : 'Search snippet only'} · Retrieved {new Date(source.fetchedAt).toLocaleDateString()}</span>
            </li>
          ))}</ul>
        </div>
      )}
      {message.warnings?.map((warning) => <p className="research-warning" key={warning}>{warning}</p>)}
    </article>
  );
}
