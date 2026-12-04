import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

// Short, silent, looping clips (about 0.7 MB each). One is chosen at random on every visit,
// and only that one is downloaded.
const clips = [
  { src: '/videos/alpez-1.mp4', poster: '/videos/alpez-1.webp', alt: 'Manillas de oro y cordón negro girando en una base' },
  { src: '/videos/alpez-2.mp4', poster: '/videos/alpez-2.webp', alt: 'Manilla roja con corazón de oro girando en una base' },
  { src: '/videos/alpez-3.mp4', poster: '/videos/alpez-3.webp', alt: 'Manilla de balines dorados sobre una caja blanca' },
];

// Without motion (reduced motion) or with data saving on, only the still image is shown.
const motionAllowed = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;

/** Background video for the home hero: the still image paints first, the video fades in over it. */
export default function HomeHeroVideo() {
  const [clip] = useState(() => clips[Math.floor(Math.random() * clips.length)]);
  const [withVideo] = useState(motionAllowed);
  const [playing, setPlaying] = useState(false);
  const video = useRef(null);
  const userPausedRef = useRef(false);

  useEffect(() => {
    const node = video.current;
    if (!node) return undefined;
    const play = () => node.play().catch(() => setPlaying(false));
    // Only plays while the hero is on screen: scrolling away pauses it to save battery.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !userPausedRef.current) play();
      else node.pause();
    }, { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const toggle = () => {
    const node = video.current;
    if (!node) return;
    const pause = !node.paused;
    userPausedRef.current = pause;
    if (pause) node.pause(); else node.play().catch(() => setPlaying(false));
  };

  return <div className="home-hero-visual">
    <img src={clip.poster} alt={clip.alt} width={720} height={1280} fetchPriority="high" decoding="async" />
    {withVideo && <>
      <video ref={video} className={playing ? 'is-playing' : ''} src={clip.src} poster={clip.poster} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1}
        onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" className="home-hero-pause" onClick={toggle} aria-label={playing ? 'Pausar video de fondo' : 'Reproducir video de fondo'}>
        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>
    </>}
  </div>;
}
