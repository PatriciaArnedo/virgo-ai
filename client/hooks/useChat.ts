import { useEffect, useRef, useState } from 'react';
import { chatRequestSchema } from '../../shared/chat';
import type { ChatRequest, Message, ResearchStatus, Source } from '../../shared/chat';
import { readChatStream } from '../network/readChatStream';

export type DisplayMessage = Message & { sources?: Source[]; warnings?: string[] };
type Turn =
  | { phase: 'pending'; request: ChatRequest; status: ResearchStatus }
  | { phase: 'failed'; request: ChatRequest };
type ChatState = {
  sessionId: string;
  messages: DisplayMessage[];
  draft: string;
  error: string;
  turn: Turn | null;
};

function newChat(): ChatState {
  return { sessionId: crypto.randomUUID(), messages: [], draft: '', error: '', turn: null };
}

export function useChat() {
  const [chat, setChat] = useState(newChat);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => activeRequest.current?.abort();
  }, []);

  async function requestReply(request: ChatRequest) {
    // Block duplicate sends before React renders the disabled composer.
    const controller = new AbortController();
    activeRequest.current = controller;
    setChat((state) => ({
      ...state,
      error: '',
      turn: { phase: 'pending', request, status: 'thinking' },
    }));
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify(request),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(130_000)]),
      });
      const result = await readChatStream(response, (status) => {
        if (controller.signal.aborted) return;
        setChat((state) => {
          if (state.turn?.phase !== 'pending' || state.turn.request !== request) return state;
          return { ...state, turn: { ...state.turn, status } };
        });
      });
      if (controller.signal.aborted) return;
      setChat((state) => {
        if (state.turn?.phase !== 'pending' || state.turn.request !== request) return state;
        const { message, sources, warnings } = result;
        return {
          ...state,
          messages: [...state.messages, { ...message, sources, warnings }],
          turn: null,
        };
      });
    } catch {
      if (controller.signal.aborted) return;
      setChat((state) => {
        if (state.turn?.phase !== 'pending' || state.turn.request !== request) return state;
        return {
          ...state,
          turn: { phase: 'failed', request },
          error: 'I couldn’t finish that reply. Retry your message, or edit it before sending again.',
        };
      });
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  function setDraft(value: string) {
    setChat((state) => {
      if (state.turn) return state;
      return { ...state, draft: value, error: '' };
    });
  }

  function send() {
    if (activeRequest.current || chat.turn || !chat.draft.trim()) return;
    const message: Message = { role: 'user', content: chat.draft.trim() };
    const request = chatRequestSchema.safeParse({
      sessionId: chat.sessionId,
      messages: [...chat.messages, message].map(({ role, content }) => ({ role, content })),
    });
    if (!request.success) {
      setChat((state) => ({
        ...state,
        error: 'This conversation is getting long. Start a new one, or shorten your message.',
      }));
      return;
    }
    setChat((state) => ({ ...state, messages: [...state.messages, message], draft: '' }));
    void requestReply(request.data);
  }

  function retry() {
    if (activeRequest.current || chat.turn?.phase !== 'failed') return;
    void requestReply(chat.turn.request);
  }

  function edit() {
    if (activeRequest.current) return;
    setChat((state) => {
      if (state.turn?.phase !== 'failed') return state;
      // Put the unanswered message back in the composer without duplicating it.
      return {
        ...state,
        messages: state.messages.slice(0, -1),
        draft: state.messages.at(-1)!.content,
        error: '',
        turn: null,
      };
    });
  }

  function reset() {
    if (!activeRequest.current) setChat(newChat());
  }

  return { ...chat, setDraft, send, retry, edit, reset };
}
