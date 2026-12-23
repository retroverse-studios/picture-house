// Plays the original film by the picture house's clock. It starts where everyone else is, and if it drifts
// it runs a touch faster or slower until it is back in step. Used by the page here and by Switchbox.
export function follower() {
  const v = document.createElement('video'); v.playsInline = v.muted = true; v.crossOrigin = 'anonymous'; v.preload = 'auto'; let src = '', tried = 0, moved = 0, asking = false;
  return {
    video: v,
    // Called often, with where the film should be in seconds, and how loud from 0 to 1. True when there is a picture to show
    keep(url, at, loud) {
      const t = performance.now(); if (url !== src || (v.error && t - tried > 3000)) { src = url; tried = t; moved = 0; v.src = url; } if (v.error) return false;
      if (loud) v.volume = loud; if (v.muted === !!loud) v.muted = !loud;
      if (v.paused && !v.ended && !asking) { asking = true; v.play().catch(() => { v.muted = true; }).finally(() => { setTimeout(() => (asking = false), 300); }); }
      if (v.readyState < 1) return false; const gap = at - v.currentTime;
      if (Math.abs(gap) > 0.6) { if (!v.seeking && t - moved > 1500 && at < v.duration - 0.1) { moved = t; v.currentTime = Math.max(0, at + 0.1); } } else { const pace = Math.abs(gap) > 0.05 ? 1 + Math.max(-0.06, Math.min(0.06, gap / 3)) : 1; if (v.playbackRate !== pace) v.playbackRate = pace; }
      return v.readyState > 1 && !v.seeking;
    },
    stop() { if (!src) return; src = ''; v.pause(); v.removeAttribute('src'); v.load(); },
  };
}
