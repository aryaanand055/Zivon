/** Typo- and spelling-tolerant matching for names, used by member search and the dropdown filter. */

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Spellings that sound alike in our names fold to one form: Kartik/Karthik, Deepa/Dipa, Lakshmi/Laxmi, Vijay/Wijay. */
const sound = (s: string) => s.replace(/ksh/g, "x").replace(/ph/g, "f").replace(/([bcdgjkpst])h/g, "$1").replace(/ee|ie/g, "i").replace(/oo|ou/g, "u")
  .replace(/w/g, "v").replace(/y/g, "i").replace(/(.)\1+/g, "$1");

/** Edits (insert, delete, change, swap two neighbours) between a and b, giving up once over max. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      row.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    before = last; last = row;
  }
  return last[b.length];
}

function wordScore(q: string, w: string): number {
  if (w === q) return 100;
  if (w.startsWith(q)) return 85;
  const sq = sound(q), sw = sound(w);
  if (sw === sq) return 75;
  if (sq.length >= 3 && sw.startsWith(sq)) return 68;
  const max = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  if (!max) return 0;
  // Compare with the whole word and with its start, so a typo still matches while the name is half typed.
  const d = Math.min(distance(sq, sw, max), distance(sq, sw.slice(0, sq.length), max), distance(sq, sw.slice(0, sq.length + 1), max));
  if (d <= max) return 62 - 12 * d;
  // Vowels left out: "krthk" for Karthik.
  const bare = (s: string) => s.slice(0, 1) + s.slice(1).replace(/[aeiou]/g, "");
  return q.length >= 4 && bare(q) === q && bare(sw).startsWith(bare(sq)) ? 40 : 0;
}

/** 0 = no match, 100 = exact. Every word typed has to match some word of the text. */
export function fuzzyScore(query: string, text: string): number {
  const q = plain(query), t = plain(text);
  if (!q || !t) return 0;
  if (q === t) return 100;
  if (t.startsWith(q)) return 90;
  const words = t.split(" ");
  const each = q.split(" ").map((part) => Math.max(t.includes(part) ? 60 : 0, ...words.map((w) => wordScore(part, w))));
  const byWord = each.includes(0) ? 0 : each.reduce((a, b) => a + b, 0) / each.length;
  // Spaces typed or missed: "aaravkumar", "dev anand".
  const joined = t.replace(/ /g, ""), jq = q.replace(/ /g, "");
  return Math.round(Math.max(byWord, joined.startsWith(jq) ? 80 : 0));
}
