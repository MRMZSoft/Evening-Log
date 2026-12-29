import { useEffect } from 'react';

// Media Session API：注册锁屏播报标题、播报者与播放/暂停/停止控制按钮

export function useMediaSession({
  title,
  artist,
  album = '晚间简报 · Evening Log',
  playbackState = 'none', // 'none' | 'paused' | 'playing'
  onPlay,
  onPause,
  onStop,
}) {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return undefined;
    const ms = navigator.mediaSession;

    if (typeof window !== 'undefined' && 'MediaMetadata' in window && title) {
      try {
        ms.metadata = new window.MediaMetadata({
          title,
          artist: artist || '晚间语音播报',
          album,
          artwork: [
            { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      } catch {
        // ignore unsupported metadata fields
      }
    }

    try {
      ms.playbackState = playbackState;
    } catch {
      // ignore
    }

    const bind = (action, handler) => {
      try {
        ms.setActionHandler(action, handler || null);
      } catch {
        // unsupported action on this browser
      }
    };

    bind('play', onPlay);
    bind('pause', onPause);
    bind('stop', onStop);

    return () => {
      bind('play', null);
      bind('pause', null);
      bind('stop', null);
    };
  }, [title, artist, album, playbackState, onPlay, onPause, onStop]);
}
