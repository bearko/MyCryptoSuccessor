/**
 * 束 Q（W3H）：教えのお知らせの列（DOM なし。main.ts の lessonFlush が使う）。
 * 軽いお知らせ（受け取る場面にしない教え：古いセーブを開いて前の節目のぶんを受け取った・4 つ目から）が 2 つ以上たまっていたら、
 * 1 つずつ続けて出さずに「教えを N つ受け継いだ」の 1 つにまとめる。
 */
export type LessonItem = { k: 'lesson'; hero: number } | { k: 'call'; hero: number; win: string | null; call: string };

/**
 * 列の先頭が軽いお知らせの教えで、列の中に軽い教えが 2 つ以上あれば、それを全部取り出して返す（列から外す）。そうでなければ null（列はそのまま）。
 * light：その人の教えを軽いお知らせで出すか
 */
export function takeLight(q: LessonItem[], light: (hero: number) => boolean): number[] | null {
  const first = q[0];
  if (!first || first.k !== 'lesson' || !light(first.hero)) return null;
  const xs = q.filter((x) => x.k === 'lesson' && light(x.hero));
  if (xs.length < 2) return null;
  for (const x of xs) q.splice(q.indexOf(x), 1);
  return xs.map((x) => x.hero);
}
