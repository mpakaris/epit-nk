/** A small JPEG data URL from a video blob URL, or null. */
export function generateVideoThumbnail(blobUrl) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.src = blobUrl;
    const done = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160; canvas.height = 160;
        canvas.getContext('2d').drawImage(video, 0, 0, 160, 160);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch { resolve(null); }
      video.src = '';
    };
    video.addEventListener('seeked', done, { once: true });
    video.addEventListener('error', () => resolve(null), { once: true });
    video.addEventListener('loadedmetadata', () => { video.currentTime = 0.1; }, { once: true });
  });
}
