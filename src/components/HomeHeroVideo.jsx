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
  const visual = useRef(null);
  const userPausedRef = useRef(false);
  // On phones the video stays fixed behind the page: the sections slide up over it, it pauses
  // as soon as the visitor scrolls, and it fades out until only the light background remains.
  const [backdrop, setBackdrop] = useState(() => withVideo && window.matchMedia('(max-width: 767px)').matches);

  useEffect(() => {
    if (!withVideo) return undefined;
    const query = window.matchMedia('(max-width: 767px)');
    const change = () => setBackdrop(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, [withVideo]);

  useEffect(() => {
    const node = video.current;
    if (!node) return undefined;
    const play = () => { if (!userPausedRef.current) node.play().catch(() => setPlaying(false)); };
    if (backdrop) {
      const box = visual.current;
      let frame = 0;
      const update = () => {
        frame = 0;
        const fade = Math.min(1, Math.max(0, window.scrollY / (box.offsetHeight * 0.7)));
        // On the hero section, so the title and buttons fade with the video.
        box.parentElement.style.setProperty('--hero-fade', fade.toFixed(3));
        box.classList.toggle('is-scrolled', fade > 0.01);
        box.classList.toggle('is-gone', fade >= 1);
        // The title and buttons are nearly invisible by then: they stop taking taps.
        box.classList.toggle('is-faded', fade > 0.55);
        if (fade > 0.01) node.pause(); else play();
      };
      const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
      update();
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); box.parentElement.style.removeProperty('--hero-fade'); };
    }
    // Wider screens: it only plays while the hero is on screen, to save battery.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) play(); else node.pause();
    }, { threshold: 0.15 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [backdrop]);

  const toggle = () => {
    const node = video.current;
    if (!node) return;
    const pause = !node.paused;
    userPausedRef.current = pause;
    if (pause) node.pause(); else node.play().catch(() => setPlaying(false));
  };

  return <div ref={visual} className={`home-hero-visual${backdrop ? ' is-backdrop' : ''}`}>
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
