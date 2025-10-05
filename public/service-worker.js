const CACHE_NAME = 'removeai-v1.2';
const BACKGROUND_SYNC_TAG = 'background-removal-sync';

// Cache essential resources
const STATIC_CACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// Install event - cache static resources
self.addEventListener('install', event => {
  console.log('Service Worker installing...');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('Caching static resources');
      return cache.addAll(STATIC_CACHE_URLS);
    }).then(() => {
      // Force activation of new service worker
      return self.skipWaiting();
    })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
  console.log('Service Worker activating...');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      // Take control of all pages immediately
      return self.clients.claim();
    })
  );
});

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', event => {
  // Skip non-GET requests and external URLs
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(event.request).then(response => {
        // Don't cache non-successful responses
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }

        // Clone the response for caching
        const responseToCache = response.clone();
        
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseToCache);
        });

        return response;
      }).catch(() => {
        // Return offline fallback for navigation requests
        if (event.request.mode === 'navigate') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

// Background Sync - Handle offline background removal requests
self.addEventListener('sync', event => {
  console.log('Background sync event:', event.tag);
  
  if (event.tag === BACKGROUND_SYNC_TAG) {
    event.waitUntil(processBackgroundRemovalQueue());
  }
});

// Process queued background removal requests
async function processBackgroundRemovalQueue() {
  try {
    // Get queued requests from IndexedDB
    const queuedRequests = await getQueuedRequests();
    
    for (const request of queuedRequests) {
      try {
        // Attempt to process the background removal
        const result = await processBackgroundRemoval(request.imageData, request.apiKey);
        
        // Notify the client of success
        await notifyClient(request.clientId, {
          type: 'BACKGROUND_REMOVAL_SUCCESS',
          requestId: request.id,
          result: result
        });
        
        // Remove from queue
        await removeFromQueue(request.id);
        
      } catch (error) {
        console.error('Failed to process queued request:', error);
        
        // Notify client of failure
        await notifyClient(request.clientId, {
          type: 'BACKGROUND_REMOVAL_FAILED',
          requestId: request.id,
          error: error.message
        });
      }
    }
  } catch (error) {
    console.error('Error processing background removal queue:', error);
  }
}

// Process background removal API call
async function processBackgroundRemoval(imageData, apiKey) {
  const formData = new FormData();
  const blob = await fetch(imageData).then(res => res.blob());
  formData.append('image_file', blob);

  const response = await fetch('https://api.remove.bg/v1.0/removebg', {
    method: 'POST',
    headers: {
      'X-Api-Key': apiKey,
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Failed to remove background');
  }

  const resultBlob = await response.blob();
  return URL.createObjectURL(resultBlob);
}

// IndexedDB operations for queue management
async function getQueuedRequests() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('RemoveAI-Queue', 1);
    
    request.onerror = () => reject(request.error);
    
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['requests'], 'readonly');
      const store = transaction.objectStore('requests');
      const getAllRequest = store.getAll();
      
      getAllRequest.onsuccess = () => resolve(getAllRequest.result);
      getAllRequest.onerror = () => reject(getAllRequest.error);
    };
    
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('requests')) {
        db.createObjectStore('requests', { keyPath: 'id' });
      }
    };
  });
}

async function removeFromQueue(requestId) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('RemoveAI-Queue', 1);
    
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['requests'], 'readwrite');
      const store = transaction.objectStore('requests');
      const deleteRequest = store.delete(requestId);
      
      deleteRequest.onsuccess = () => resolve();
      deleteRequest.onerror = () => reject(deleteRequest.error);
    };
  });
}

// Notify client about background sync results
async function notifyClient(clientId, message) {
  const clients = await self.clients.matchAll();
  const targetClient = clients.find(client => client.id === clientId);
  
  if (targetClient) {
    targetClient.postMessage(message);
  }
}

// Handle messages from the main thread
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'QUEUE_BACKGROUND_REMOVAL') {
    // Queue the background removal request for when online
    queueBackgroundRemovalRequest(event.data.payload);
  }
});

async function queueBackgroundRemovalRequest(payload) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('RemoveAI-Queue', 1);
    
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['requests'], 'readwrite');
      const store = transaction.objectStore('requests');
      
      const queueItem = {
        id: Date.now().toString(),
        ...payload,
        timestamp: Date.now()
      };
      
      const addRequest = store.add(queueItem);
      addRequest.onsuccess = () => {
        // Register background sync
        self.registration.sync.register(BACKGROUND_SYNC_TAG);
        resolve();
      };
      addRequest.onerror = () => reject(addRequest.error);
    };
  });
}