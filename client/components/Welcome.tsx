type WelcomeProps = {
  researchEnabled: boolean | null;
  disabled: boolean;
  onSelectSuggestion: (suggestion: string) => void;
};

export function Welcome({ researchEnabled, disabled, onSelectSuggestion }: WelcomeProps) {
  const suggestions = [
    'Help me think through a decision',
    researchEnabled ? 'Help me research and compare my options' : 'Turn a big idea into a small first step',
  ];

  return (
    <section className="welcome">
      <div className="emblem"><img src="/brand/virgo-celestial.png" alt="" /></div>
      <p className="eyebrow">MEET VIRGO</p>
      <h1>A thoughtful place<br />to start.</h1>
      <p className="intro">
        A decision to untangle, an idea to explore,<br className="desktop-break" />
        {' '}or a question on your mind. Let’s work through it.
      </p>
      <div className="suggestions">
        {suggestions.map((suggestion) => (
          <button key={suggestion} disabled={disabled} onClick={() => onSelectSuggestion(suggestion)}>
            {suggestion}<span aria-hidden="true">↗</span>
          </button>
        ))}
      </div>
    </section>
  );
}
