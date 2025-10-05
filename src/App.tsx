import React, { useState, useCallback, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { Sun, Moon, Upload, Download, Wand2, XCircle, Image as ImageIcon, Sparkles } from 'lucide-react';
import { backgroundSyncManager } from './utils/backgroundSync';

const API_KEY = import.meta.env.VITE_REMOVEBG_API_KEY;

interface DownloadFormat {
  name: string;
  extension: string;
  mimeType: string;
  quality?: number;
}

const downloadFormats: DownloadFormat[] = [
  { name: 'PNG (Transparent)', extension: 'png', mimeType: 'image/png' },
  { name: 'JPG (White Background)', extension: 'jpg', mimeType: 'image/jpeg', quality: 0.9 },
  { name: 'WEBP (Transparent)', extension: 'webp', mimeType: 'image/webp', quality: 0.9 },
];

function App() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [processedImage, setProcessedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const abortController = useRef<AbortController | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      setFileName(file.name.split('.')[0]);
      const reader = new FileReader();
      reader.onload = () => {
        setImage(reader.result as string);
        setProcessedImage(null);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.webp']
    },
    multiple: false,
    noClick: true
  });

  // Listen for online/offline status
  React.useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Listen for background sync results
    backgroundSyncManager.onBackgroundSyncResult((result) => {
      if (result.type === 'BACKGROUND_REMOVAL_SUCCESS') {
        setProcessedImage(result.result);
        setIsProcessing(false);
        console.log('Background removal completed via background sync');
      } else if (result.type === 'BACKGROUND_REMOVAL_FAILED') {
        setIsProcessing(false);
        alert('Background removal failed: ' + result.error);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  
  const handleRemoveBackground = async () => {
    if (!image) return;

    setIsProcessing(true);
    abortController.current = new AbortController();

    // If offline and background sync is supported, queue the request
    if (isOffline && backgroundSyncManager.isBackgroundSyncSupported()) {
      try {
        await backgroundSyncManager.queueBackgroundRemoval(image, API_KEY);
        alert('You\'re offline. The request has been queued and will process when you\'re back online.');
        return;
      } catch (error) {
        console.error('Failed to queue background removal:', error);
      }
    }
    try {
      const formData = new FormData();
      const base64Data = image.split(',')[1];
      const blob = await fetch(`data:image/jpeg;base64,${base64Data}`).then(res => res.blob());
      formData.append('image_file', blob);

      const response = await fetch('https://api.remove.bg/v1.0/removebg', {
        method: 'POST',
        headers: {
          'X-Api-Key': API_KEY,
        },
        body: formData,
        signal: abortController.current.signal,
      });

      if (!response.ok) {
        throw new Error('Failed to remove background');
      }

      const blob2 = await response.blob();
      const url = URL.createObjectURL(blob2);
      setProcessedImage(url);
    } catch (error) {
      if (error.name === 'AbortError') {
        console.log('Background removal cancelled');
      } else {
        console.error('Error removing background:', error);
        alert('Failed to remove background. Please try again.');
      }
    } finally {
      setIsProcessing(false);
      abortController.current = null;
    }
  };

  const handleCancel = () => {
    if (abortController.current) {
      abortController.current.abort();
      setIsProcessing(false);
    }
  };

  const convertImageFormat = async (imageUrl: string, format: DownloadFormat): Promise<string> => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        
        if (format.mimeType === 'image/jpeg') {
          // Add white background for JPEG
          ctx!.fillStyle = '#FFFFFF';
          ctx!.fillRect(0, 0, canvas.width, canvas.height);
        }
        
        ctx!.drawImage(img, 0, 0);
        
        const dataUrl = canvas.toDataURL(format.mimeType, format.quality);
        resolve(dataUrl);
      };
      
      img.src = imageUrl;
    });
  };

  const handleDownload = async (format: DownloadFormat) => {
    if (!processedImage) return;

    try {
      const convertedImage = await convertImageFormat(processedImage, format);
      const link = document.createElement('a');
      link.href = convertedImage;
      link.download = `${fileName || 'removed-background'}.${format.extension}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Error downloading image:', error);
      alert('Failed to download image. Please try again.');
    }
  };

  const handleReset = () => {
    setImage(null);
    setProcessedImage(null);
    setFileName('');
    if (abortController.current) {
      abortController.current.abort();
    }
    setIsProcessing(false);
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${
      isDarkMode ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white' : 'bg-gradient-to-br from-blue-50 via-white to-purple-50 text-gray-900'
    }`}>
      {/* Header */}
      <header className={`backdrop-blur-sm border-b transition-colors duration-300 ${
        isDarkMode ? 'bg-gray-900/50 border-gray-700' : 'bg-white/50 border-gray-200'
      }`}>
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              Remove AI
            </h1>
          </div>
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className={`p-3 rounded-full transition-all duration-300 ${
              isDarkMode ? 'bg-gray-700 hover:bg-gray-600' : 'bg-gray-100 hover:bg-gray-200'
            }`}
          >
            {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {!image ? (
            /* Upload Section */
            <div className="text-center mb-8">
              <h2 className="text-4xl font-bold mb-4 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Remove Backgrounds with AI
              </h2>
              <p className={`text-lg mb-8 ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                Upload your image and let our AI remove the background instantly
              </p>
              
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 cursor-pointer
                  ${isDragActive 
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 scale-105' 
                    : isDarkMode 
                      ? 'border-gray-600 hover:border-blue-400 bg-gray-800/50' 
                      : 'border-gray-300 hover:border-blue-500 bg-white/50'
                  } backdrop-blur-sm shadow-lg hover:shadow-xl`}
              >
                <input {...getInputProps()} />
                <div className="flex flex-col items-center">
                  <div className="p-4 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full mb-6">
                    <Upload className="w-8 h-8 text-white" />
                  </div>
                  <p className="text-xl mb-4 font-semibold">
                    {isDragActive ? 'Drop your image here' : 'Drag & drop your image here'}
                  </p>
                  <p className={`mb-6 ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                    Supports PNG, JPG, JPEG, and WEBP formats
                  </p>
                  <button
                    onClick={open}
                    className={`px-8 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-semibold transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 flex items-center gap-2
                      ${isProcessing ? 'opacity-50 cursor-not-allowed transform-none' : 'hover:from-blue-600 hover:to-purple-700'}
                      ${isOffline ? 'bg-gradient-to-r from-orange-500 to-red-500' : ''}`}
                  >
                    <Upload className="w-5 h-5" />
                    Choose Image
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Image Processing Section */
            <div className="space-y-8">
              {processedImage ? (
                /* Results Section */
                <div className="space-y-6">
                  <div className="text-center">
                    <h3 className="text-2xl font-bold mb-2 bg-gradient-to-r from-green-600 to-blue-600 bg-clip-text text-transparent">
                      Background Removed Successfully!
                    </h3>
                    <p className={`${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      Compare the original and processed images below
                    </p>
                  </div>

                  {/* Side by Side Comparison */}
                  <div className="grid md:grid-cols-2 gap-6">
                    {/* Original Image */}
                    <div className={`rounded-2xl overflow-hidden shadow-lg ${
                      isDarkMode ? 'bg-gray-800' : 'bg-white'
                    }`}>
                      <div className={`p-4 border-b ${isDarkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                        <div className="flex items-center gap-2">
                          <ImageIcon className="w-5 h-5 text-blue-500" />
                          <span className="font-semibold">Original</span>
                        </div>
                      </div>
                      <div className="p-4">
                        <img 
                          src={image} 
                          alt="Original" 
                          className="w-full rounded-lg object-contain max-h-96" 
                        />
                      </div>
                    </div>

                    {/* Processed Image */}
                    <div className={`rounded-2xl overflow-hidden shadow-lg ${
                      isDarkMode ? 'bg-gray-800' : 'bg-white'
                    }`}>
                      <div className={`p-4 border-b ${isDarkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-5 h-5 text-purple-500" />
                          <span className="font-semibold">Background Removed</span>
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="relative">
                          {/* Checkered background to show transparency */}
                          <div className="absolute inset-0 opacity-20" 
                               style={{
                                 backgroundImage: `url("data:image/svg+xml,%3csvg width='20' height='20' xmlns='http://www.w3.org/2000/svg'%3e%3cg fill='%23000' fill-opacity='0.1'%3e%3cpath d='M0 0h10v10H0zM10 10h10v10H10z'/%3e%3c/g%3e%3c/svg%3e")`,
                                 backgroundSize: '20px 20px'
                               }}>
                          </div>
                          <img 
                            src={processedImage} 
                            alt="Background Removed" 
                            className="relative w-full rounded-lg object-contain max-h-96" 
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Download Options */}
                  <div className={`rounded-2xl p-6 ${
                    isDarkMode ? 'bg-gray-800/50' : 'bg-white/50'
                  } backdrop-blur-sm border ${isDarkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                    <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                      <Download className="w-5 h-5 text-green-500" />
                      Download Options
                    </h4>
                    <div className="grid sm:grid-cols-3 gap-4">
                      {downloadFormats.map((format) => (
                        <button
                          key={format.extension}
                          onClick={() => handleDownload(format)}
                          className={`p-4 rounded-xl border-2 transition-all duration-300 hover:scale-105 ${
                            isDarkMode 
                              ? 'border-gray-600 hover:border-green-400 bg-gray-700 hover:bg-gray-600' 
                              : 'border-gray-200 hover:border-green-500 bg-white hover:bg-green-50'
                          }`}
                        >
                          <div className="text-center">
                            <Download className="w-6 h-6 mx-auto mb-2 text-green-500" />
                            <div className="font-semibold">{format.name}</div>
                            <div className={`text-sm ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                              .{format.extension}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex justify-center gap-4">
                    <button
                      onClick={handleReset}
                      className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                        isDarkMode 
                          ? 'bg-gray-700 hover:bg-gray-600 text-white' 
                          : 'bg-gray-200 hover:bg-gray-300 text-gray-800'
                      }`}
                    >
                      <Upload className="w-5 h-5 inline mr-2" />
                      Process New Image
                    </button>
                  </div>
                </div>
              ) : (
                /* Preview and Process Section */
                <div className="space-y-6">
                  <div className="text-center">
                    <h3 className="text-2xl font-bold mb-2">Preview Your Image</h3>
                    <p className={`${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                      Ready to remove the background? Click the button below!
                    </p>
                  </div>

                  <div className={`rounded-2xl overflow-hidden shadow-lg ${
                    isDarkMode ? 'bg-gray-800' : 'bg-white'
                  }`}>
                    <div className="p-6">
                      <img 
                        src={image} 
                        alt="Preview" 
                        className="w-full rounded-lg object-contain max-h-96 mx-auto" 
                      />
                    </div>
                  </div>

                  <div className="flex justify-center gap-4">
                    <button
                      onClick={handleReset}
                      className={`px-6 py-3 rounded-xl font-semibold transition-all duration-300 ${
                        isDarkMode 
                          ? 'bg-gray-700 hover:bg-gray-600 text-white' 
                          : 'bg-gray-200 hover:bg-gray-300 text-gray-800'
                      }`}
                    >
                      <XCircle className="w-5 h-5 inline mr-2" />
                      Cancel
                    </button>
                    <button
                      onClick={handleRemoveBackground}
                      disabled={isProcessing}
                      className={`px-8 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-semibold transition-all duration-300 shadow-lg hover:shadow-xl transform hover:scale-105 flex items-center gap-2
                        ${isProcessing ? 'opacity-50 cursor-not-allowed transform-none' : 'hover:from-blue-600 hover:to-purple-700'}
                        ${isOffline ? 'bg-gradient-to-r from-orange-500 to-red-500' : ''}`}
                    >
                      <Wand2 className={`w-5 h-5 ${isProcessing ? 'animate-spin' : ''}`} />
                      {isProcessing ? (
                        <>
                          Processing...
                          <button
                            onClick={handleCancel}
                            className="ml-2 text-white hover:text-red-200 transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        isOffline ? 'Queue for Later (Offline)' : 'Remove Background'
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className={`mt-16 py-8 border-t ${
        isDarkMode ? 'border-gray-700 bg-gray-900/50' : 'border-gray-200 bg-white/50'
      } backdrop-blur-sm`}>
        <div className="container mx-auto px-4 text-center">
          <p className={`${isDarkMode ? 'text-gray-400' : 'text-gray-600'}`}>
            Powered by AI • Remove backgrounds instantly
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;