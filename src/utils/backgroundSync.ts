// Background Sync utility for offline background removal requests

export interface BackgroundRemovalRequest {
  id: string;
  imageData: string;
  apiKey: string;
  clientId: string;
  timestamp: number;
}

export class BackgroundSyncManager {
  private static instance: BackgroundSyncManager;
  
  static getInstance(): BackgroundSyncManager {
    if (!BackgroundSyncManager.instance) {
      BackgroundSyncManager.instance = new BackgroundSyncManager();
    }
    return BackgroundSyncManager.instance;
  }

  // Queue a background removal request when offline
  async queueBackgroundRemoval(imageData: string, apiKey: string): Promise<void> {
    if (!('serviceWorker' in navigator) || !('sync' in window.ServiceWorkerRegistration.prototype)) {
      throw new Error('Background sync not supported');
    }

    const registration = await navigator.serviceWorker.ready;
    
    // Send request to service worker for queuing
    navigator.serviceWorker.controller?.postMessage({
      type: 'QUEUE_BACKGROUND_REMOVAL',
      payload: {
        imageData,
        apiKey,
        clientId: await this.getClientId()
      }
    });

    console.log('Background removal request queued for when online');
  }

  // Check if the browser supports background sync
  isBackgroundSyncSupported(): boolean {
    return 'serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype;
  }

  // Listen for background sync results
  onBackgroundSyncResult(callback: (result: any) => void): void {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', event => {
        if (event.data.type === 'BACKGROUND_REMOVAL_SUCCESS' || 
            event.data.type === 'BACKGROUND_REMOVAL_FAILED') {
          callback(event.data);
        }
      });
    }
  }

  private async getClientId(): Promise<string> {
    // Generate or retrieve a unique client ID
    let clientId = localStorage.getItem('removeai-client-id');
    if (!clientId) {
      clientId = 'client-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
      localStorage.setItem('removeai-client-id', clientId);
    }
    return clientId;
  }
}

// Export singleton instance
export const backgroundSyncManager = BackgroundSyncManager.getInstance();