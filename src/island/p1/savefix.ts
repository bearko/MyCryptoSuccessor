/**
 * セーブの読み込みの守り（束 Q：R7-03 の残り）。DOM なし。
 * - 版が自分より新しいセーブ（差し戻し・古い束を持ったままの端末）は、読まずに止める（上書きしない）：`saveNewer`
 * - 欠けた・null・型ちがいの項目は、同じ町の新しいゲームの値で補う（起動が止まらない）：`repairTop`
 *   古いセーブの移し替え（`??=`）が決まった値で埋める項目は、移し替えに任せる（古いセーブの読み方を変えない）。
 * 補えない項目（日付・資金）が壊れていたら読めない扱い（savekeep.ts が控えを残して新しく始める）：`saveBroken`
 */

/** いまの版（model.ts の P1State['v'] の最大。版を上げたらここも上げる） */
export const SAVE_V_MAX = 28;

type Bag = Record<string, unknown>;
const kindOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/** セーブの版が自分より新しければ、その版の番号（新しくなければ・読めなければ null） */
export function saveNewer(raw: string, max = SAVE_V_MAX): number | null {
  try {
    const o = JSON.parse(raw) as Bag | null;
    if (!o || typeof o !== 'object' || o.kind !== 'p1') return null;
    return typeof o.v === 'number' && Number.isInteger(o.v) && o.v > max ? o.v : null;
  } catch {
    return null;
  }
}

/** 補えない項目（日付・資金）が壊れていれば、その名前（読める形なら null） */
export function saveBroken(o: Bag): string | null {
  for (const k of ['day', 'money']) if (typeof o[k] !== 'number' || !Number.isFinite(o[k])) return k;
  return null;
}

export interface RepairOpt {
  /** 型の上で必ずある項目（欠けていたら補う） */
  required: ReadonlySet<string>;
  /** null でよい項目 */
  nullable: ReadonlySet<string>;
  /** 欠けた・null のときは移し替え（`??=`）に任せる項目 */
  migrated?: ReadonlySet<string>;
  /** 表（または null）でなければならない項目：型ちがいは null に（見本が null で型が分からない物） */
  objOrNull?: ReadonlySet<string>;
  /** はじめて使うときに作る項目（無くてよい）：型ちがいは消す（使うときに作り直る）。値は 'object' か 'array' */
  lazy?: Readonly<Record<string, 'object' | 'array'>>;
}

/**
 * いちばん上の項目を、見本（同じ町の新しいゲーム）と比べて補う。補った項目の名前を返す（ふつうのセーブでは空）。
 * - 欠けた：必ずある項目で、移し替えが埋めない物だけ補う
 * - null：null でよい項目・移し替えが埋める項目はそのまま。ほかは補う
 * - 型ちがい（配列と表・数と字…）・数でない数（NaN・Infinity）：補う
 * 見本の値が null・無い項目は比べない（型が分からない）。
 */
export function repairTop(o: Bag, ref: Bag, opt: RepairOpt): string[] {
  const fixed: string[] = [];
  for (const k of Object.keys(ref)) {
    if (k === 'v' || k === 'kind' || k === 'ground') continue;
    const r = ref[k];
    if (r === null || r === undefined) continue;
    const v = o[k];
    let bad: boolean;
    if (v === undefined) bad = opt.required.has(k) && !opt.migrated?.has(k);
    else if (v === null) bad = !opt.nullable.has(k) && !opt.migrated?.has(k);
    else bad = kindOf(v) !== kindOf(r) || (typeof v === 'number' && !Number.isFinite(v));
    if (!bad) continue;
    o[k] = structuredClone(r);
    fixed.push(k);
  }
  for (const k of opt.objOrNull ?? []) {
    const v = o[k];
    if (v === null || v === undefined || kindOf(v) === 'object') continue;
    o[k] = null;
    fixed.push(k);
  }
  for (const [k, want] of Object.entries(opt.lazy ?? {})) {
    const v = o[k];
    if (v === undefined || kindOf(v) === want) continue;
    delete o[k];
    fixed.push(k);
  }
  return fixed;
}
