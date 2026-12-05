/* Paperlight read aloud, pronunciation pass: decides how each all-capitals word should be SAID before the voice sees it.
   Initialisms are spelled out letter by letter (VA, FBI, CEO), acronyms are said as words (NASA, NATO), Roman numerals become
   numbers (Wallach IX, Henry VIII), and shouting (a whole sentence in capitals) is left alone. */
const NAMES={A:'eigh',B:'bee',C:'see',D:'dee',E:'ee',F:'ef',G:'jee',H:'aitch',I:'eye',J:'jay',K:'kay',L:'el',M:'em',N:'en',O:'oh',P:'pee',Q:'cue',R:'ar',S:'ess',T:'tee',U:'you',V:'vee',W:'double you',X:'ex',Y:'why',Z:'zee'};
/* said as ordinary words */
const WORDS=new Set('NASA NATO OPEC UNESCO UNICEF FIFA LASER RADAR SCUBA SONAR AIDS COVID NASCAR ASAP JPEG SWAT DARPA ASCII WASP YOLO LEGO IKEA ARPA AWOL BASIC FORTRAN GIF HIV? PIN SIM RAM ROM'.replace('HIV?','').split(' '));
/* spelled out even though they have vowels or look like words */
const LETTERS=new Set('VA UK US EU UN AI TV PC DVD CD FBI CIA NSA IRS CEO CFO CTO PhD MD DC LA NYC USA USSR UAE UFO GPS USB HTML URL PDF BBC CNN NBA NFL MLB NHL NCAA MIT UCLA NYU LSU USC ICU EMT DNA RNA LED LCD VIP FAQ DIY RSVP ETA ATM SUV GMO MRI CPU GPU SSD HDD TBD MVP WWI WWII'.split(' '));
/* sounds, not initialisms */
const SOUNDS=new Set('HMM HM MM MMM SHH BRR TSK PST NTH PFFT GRR ZZZ'.split(' '));
const ROMAN=/^(?=[IVXLCDM]{2,}$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const ROMAN_AFTER=/^(chapter|part|book|act|volume|vol|section|canto|war|world|king|queen|pope|henry|louis|george|edward|richard|william|charles|james|john|elizabeth|ii|iii|iv)$/i;
const rn=s=>{const v={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};let n=0;for(let i=0;i<s.length;i++){const a=v[s[i]],b=v[s[i+1]]||0;n+=a<b?-a:a}return n};
const spell=w=>[...w].map(c=>NAMES[c]||c).join(' ');
export function speakable(text){
  const letters=text.replace(/[^A-Za-z]/g,'');
  if(letters.length>6&&letters===letters.toUpperCase())return text;   // a whole line in capitals: leave it
  let t=text.replace(/(\d\s?)([AP]M)/g,(m,d,w)=>d+spell(w)).replace(/\b(?:[A-Z]\.){2,}/g,m=>spell(m.replace(/\./g,'')));   // U.S.A. and the like
  return t.replace(/(^|[^\w'’-])([A-Z]{2,6})(?=$|[^\w'’-])/g,(m,pre,w,off)=>{
    const before=t.slice(0,off+pre.length).trimEnd().split(/\s+/).pop()||'';
    if(ROMAN.test(w)&&(ROMAN_AFTER.test(before.replace(/[^A-Za-z]/g,''))||/^[A-Z][a-z]+$/.test(before.replace(/[^A-Za-z]/g,''))&&off>0))return pre+rn(w);
    if(WORDS.has(w)||SOUNDS.has(w))return m;
    if(w==='OK')return pre+'okay';
    if(LETTERS.has(w)||!/[AEIOUY]/.test(w))return pre+spell(w);   // known initialisms, or no vowel to say it with
    return m});   // anything else (HAD, YES, NO): shouted word or unknown acronym, left as it is
}
