import type { ClientMsg, ServerMsg } from '@gw/shared';
import { wsUrl } from './api';
import { emit, state } from './state';

type Handler = (m: ServerMsg) => void;

/** WebSocket connection with auto-reconnect and ping tracking. */
export class Net {
  private ws: WebSocket | null = null;
  private handlers = new Set<Handler>();
  private retry = 0;
  private stopped = false;
  private pingTimer = 0;

  connect() {
    this.stopped = false;
    const ws = new WebSocket(wsUrl());
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      state.connected = true;
      emit('conn');
      this.pingTimer = window.setInterval(() => this.send({ t: 'ping', ts: performance.now() }), 2000);
    };
    ws.onmessage = (ev) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (m.t === 'pong') {
        state.ping = Math.round(performance.now() - m.ts);
        emit('ping');
        return;
      }
      if (m.t === 'kicked') this.stopped = true;
      this.handlers.forEach((h) => h(m));
    };
    ws.onclose = (ev) => {
      clearInterval(this.pingTimer);
      state.connected = false;
      emit('conn');
      if (ev.code === 1006 && this.retry === 0) emit('conn-failed');
      if (!this.stopped) {
        const delay = Math.min(8000, 500 * 2 ** this.retry++);
        setTimeout(() => !this.stopped && this.connect(), delay);
      }
    };
  }

  on(h: Handler) {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }

  send(m: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  close() {
    this.stopped = true;
    this.ws?.close();
  }
}
