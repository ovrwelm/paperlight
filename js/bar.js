/* ---------- Safari's bar colour: the ONE place that changes it ----------
   Safari (and the Home Screen app) colours the strip at the top of the screen from <meta name=theme-color>.
   Nothing else in the app writes that tag: everyone calls setBar(colour).
   An animation that must keep the old colour for a while calls holdBar(colour) and gets back a release();
   while any hold is on, setBar() only remembers the newest colour, and the last release() puts it on.
   (Before this, 8 files set the tag themselves and kept overriding each other: Dec 9–10, 2026.) */
const tag=()=>document.querySelector('meta[name=theme-color]');
let want=null;const holds=new Set();
const paint=c=>{const m=tag();if(m&&c&&m.content!==c)m.content=c};

/* the colour the bar should have once nothing is holding it */
export function setBar(c){if(!c)return;want=c;if(!holds.size)paint(c)}

/* keep the bar at colour c (or as it is) until release() is called; safe to call release more than once */
export function holdBar(c){const h={};holds.add(h);if(c)paint(c);
  return ()=>{if(!holds.delete(h))return;if(!holds.size&&want)paint(want)}}

/* the colour the bar will have when no hold is on (for code that saves and restores it) */
export function barWanted(){return want||tag()?.content||''}
