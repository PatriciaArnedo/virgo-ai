type SidebarProps = {
  onNewConversation: () => void;
  disabled: boolean;
};

export function Sidebar({ onNewConversation, disabled }: SidebarProps) {
  return (
    <aside className="sidebar">
      <a className="wordmark" href="/" aria-label="Virgo home">
        virgo<span>.ai</span><img className="brand-mark" src="/brand/virgo-celestial.png" alt="" />
      </a>
      <p className="sidebar-caption">A LITTLE MORE CONSIDERED.</p>
      <button className="new-chat" onClick={onNewConversation} disabled={disabled}>
        <span aria-hidden="true">＋</span> New conversation
      </button>
      <div className="sidebar-note">
        <img className="note-mark" src="/brand/virgo-celestial.png" alt="" />
        <p>A little clarity.<br />A thoughtful next step.</p>
      </div>
      <p className="edition">YOUR PERSONAL ASSISTANT<br /><span>First edition · 01</span></p>
    </aside>
  );
}
