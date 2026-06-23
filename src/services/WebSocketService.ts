import { API_BASE_URL } from '../api/client';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

export type AlertPayload = {
  type: string;
  message: string;
  [key: string]: any;
};

type MessageCallback = (data: AlertPayload) => void;
type StatusCallback = (status: ConnectionStatus) => void;

class WebSocketService {
  private ws: WebSocket | null = null;
  private url: string;
  private status: ConnectionStatus = 'disconnected';
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectInterval = 5000; // 5 seconds
  private isIntentionallyClosed = false;

  // Listeners lists
  private messageListeners = new Set<MessageCallback>();
  private statusListeners = new Set<StatusCallback>();

  constructor() {
    // Dynamically derive the WS URL from the HTTP base URL
    // e.g., 'http://192.168.100.9.1.74:8000' -> 'ws://192.168.100.9.1.74:8000/ws/alerts/'
    // (appending a standard websocket channel suffix like '/ws/alerts/')
    const baseWsUrl = API_BASE_URL.replace(/^http/, 'ws');
    this.url = `${baseWsUrl}/ws/alerts/`;
  }

  /**
   * Updates internal connection status and notifies all registered subscribers.
   */
  private setStatus(newStatus: ConnectionStatus) {
    if (this.status !== newStatus) {
      console.log(`[WebSocket] Status changed: ${this.status} -> ${newStatus}`);
      this.status = newStatus;
      this.statusListeners.forEach((listener) => {
        try {
          listener(newStatus);
        } catch (err) {
          console.error('[WebSocket] Error in status change listener:', err);
        }
      });
    }
  }

  /**
   * Connects to the WebSocket server.
   */
  public connect() {
    return;
    if (this.status === 'connected' || this.status === 'connecting') {
      return;
    }

    this.isIntentionallyClosed = false;
    this.setStatus('connecting');
    this.clearReconnectTimer();

    console.log(`[WebSocket] Connecting to: ${this.url}`);

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log('[WebSocket] Connection opened successfully.');
        this.setStatus('connected');
        this.clearReconnectTimer();
      };

      this.ws.onmessage = (event) => {
        console.log('[WebSocket] Received message raw data:', event.data);
        try {
          const payload: AlertPayload = JSON.parse(event.data);
          this.messageListeners.forEach((listener) => {
            try {
              listener(payload);
            } catch (err) {
              console.error('[WebSocket] Error in message listener:', err);
            }
          });
        } catch (error) {
          console.error('[WebSocket] Failed to parse WebSocket JSON payload:', error);
        }
      };

      this.ws.onerror = (error) => {
        console.error('[WebSocket] Error encountered:', error);
        // On error, the onClose handler will execute the reconnect.
      };

      this.ws.onclose = (event) => {
        console.log(`[WebSocket] Connection closed. Code: ${event.code}, Reason: ${event.reason || 'None'}`);
        this.setStatus('disconnected');
        this.ws = null;

        if (!this.isIntentionallyClosed) {
          this.scheduleReconnect();
        }
      };
    } catch (err) {
      console.error('[WebSocket] Connection attempt exception:', err);
      this.setStatus('disconnected');
      this.scheduleReconnect();
    }
  }

  /**
   * Schedules a connection retry.
   */
  private scheduleReconnect() {
    if (this.reconnectTimer) {
      return;
    }

    console.log(`[WebSocket] Attempting automatic reconnection in ${this.reconnectInterval / 1000}s...`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectInterval);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * Gracefully disconnects from the WebSocket server and stops reconnect attempts.
   */
  public disconnect() {
    console.log('[WebSocket] Initiating intentional disconnect...');
    this.isIntentionallyClosed = true;
    this.clearReconnectTimer();

    if (this.ws) {
      try {
        this.ws.close();
      } catch (err) {
        console.error('[WebSocket] Error closing native socket:', err);
      }
      this.ws = null;
    }

    this.setStatus('disconnected');
  }

  /**
   * Sends a message payload to the server.
   */
  public send(data: unknown) {
    if (this.ws && this.status === 'connected') {
      try {
        const payloadString = JSON.stringify(data);
        console.log('[WebSocket] Sending payload:', payloadString);
        this.ws.send(payloadString);
        return true;
      } catch (err) {
        console.error('[WebSocket] Send failed with exception:', err);
        return false;
      }
    } else {
      console.warn('[WebSocket] Cannot send. Socket is not connected.');
      return false;
    }
  }

  /**
   * Registers a callback for real-time JSON alert payloads.
   * Returns a cleanup function.
   */
  public subscribeToMessages(callback: MessageCallback): () => void {
    this.messageListeners.add(callback);
    return () => {
      this.messageListeners.delete(callback);
    };
  }

  /**
   * Registers a callback for connection status updates.
   * Returns a cleanup function.
   */
  public subscribeToStatus(callback: StatusCallback): () => void {
    this.statusListeners.add(callback);
    // Emit current status instantly to the new subscriber
    callback(this.status);
    return () => {
      this.statusListeners.delete(callback);
    };
  }

  /**
   * Gets the current connection status.
   */
  public getStatus(): ConnectionStatus {
    return this.status;
  }
}

export const webSocketService = new WebSocketService();
