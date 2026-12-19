/**
 * 束 Q・R2-04：資金が 0 を切った月の「立て直す」札（入のときだけ。docs/ISLAND_UIX.md「画面：立て直す札」）。画面の部品（uxp-）で組む。
 * - 上：資金（マイナス）と月の出費・ランドのつなぎの支度金（1 町に 1 回）の一言
 * - ① バイトに出す：手空きの人を先に。カードのキーで、その場でバイトへ（1 押し）。「人の画面で選ぶ」は今の画面へ
 * - ② 売上 0 のお店を閉める：維持費が止まり、建てた値段の 3 割が戻る（押し直しで確かめる）
 * - ③ 置き場所の品を手放す：素材・商品を 3 割で手放す（置き場所が空くと、止まっていた製造が動く）
 * 計算と押した先は本体（p1/rescue.ts・p1/rescueui.ts）。ここは並べるだけ。
 */
import { t } from "../../../i18n";
import { el } from "../dom";
import { later } from "../loop";
import { uxKey } from "../parts";
import { isCalm } from "../prefs";
import { uxSfx } from "../sound";
import { uxpCard, uxpDrawer, uxpNum, uxpRow, uxpStamp } from "../sparts";
import { B } from "./b-deps";
import { bIcon } from "./b-icons";
import { bHead, payFx } from "./b-kit";
import type { Ctx } from "../../p1/screens";
import type { RescueView } from "../../p1/rescueui";

/** キーの字を替える */
const setText = (k: HTMLElement, s: string) => {
  const b = k.querySelector(".ux-cap b");
  if (b) b.textContent = s;
};
/** 一覧に出すバイトの候補の数 */
const SIDE_MAX = 3;

export function openRescueUx(ctx: Ctx, v: RescueView) {
  const r = v.r;
  const d = uxpDrawer({
    root: ctx.root,
    title: t("立て直す", "Get back on track"),
    note: t(
      "資金がマイナスです。下の手で、お金を入れて出費を止めよう。",
      "Funds are below zero. Use these to bring money in and cut costs.",
    ),
    ico: "coin",
    cls: "uxb-rescue",
    decide: {
      label: t("地図へもどる", "Back to the map"),
      onDecide: () => d.close(),
    },
  });
  const host = el("div.uxb.ux-root");
  d.body.append(host);
  const moneyRow = uxpRow(t("資金", "Funds"), B.money(r.money), {
    ico: "coin",
    tone: "bad",
  });
  host.append(
    moneyRow,
    uxpRow(
      t("月の出費（給料と維持費）", "Monthly costs (pay and upkeep)"),
      t(`約 ${B.money(r.burn)}`, `about ${B.money(r.burn)}`),
      { tone: "dim" },
    ),
  );
  host.append(
    el(
      "p.uxb-dim",
      v.bridge
        ? t(
            `月の締めで資金が ${B.money(-v.bridgeAt)} を下回っていたら、ランドのつなぎの支度金で 0 G に戻ります（この町で 1 回）。`,
            `If funds are below ${B.money(-v.bridgeAt)} at month end, the land's bridge fund resets them to 0 G (once in this town).`,
          )
        : t(
            "この町のつなぎの支度金は、もう出ています。",
            "The bridge fund for this town has been used.",
          ),
    ),
  );
  const done = (card: HTMLElement, label: string, gain: number) => {
    const st = uxpStamp(label);
    card.append(st.el);
    st.hit(card);
    if (gain > 0) payFx(card);
    else uxSfx("confirm");
    card.classList.add("is-off");
    card
      .querySelectorAll<HTMLButtonElement>("button")
      .forEach((b) => (b.disabled = true));
    moneyRow
      .querySelector(".uxp-row-v")
      ?.replaceWith(uxpNum(B.money(v.money()), "uxp-row-v"));
  };

  let no = 0;
  const mark = () => "①②③"[no++];
  const sideSec = () => {
    host.append(
      bHead(t(`${mark()} バイトに出す`, `${no}. Send to part-time work`), {
        ico: "people",
        right: r.onSide
          ? el("span.uxb-dim", t(`いま ${r.onSide} 人`, `${r.onSide} now`))
          : null,
      }),
    );
    const side = r.side.slice(0, SIDE_MAX);
    if (!side.length)
      host.append(
        el(
          "p.uxb-dim",
          t("いまバイトに出せる人はいません。", "Nobody can go right now."),
        ),
      );
    const sideList = el("div.uxp-list");
    for (const x of side) {
      const card: HTMLElement = uxpCard({
        pic: B.heroIcon(x.hero, 48),
        name: B.heroName(x.hero),
        tags: x.idle
          ? el("span.uxb-dim", t("手空き", "Free"))
          : el("span.uxb-dim", t("持ち場から外れます", "Leaves their post")),
        desc: t(`月 約 +${B.money(x.month)}`, `About +${B.money(x.month)}/mo`),
        right: uxKey(t("バイトへ", "Send"), () => {
          if (v.sendSide(x.hero)) return uxSfx("deny");
          done(card, t("バイト中", "Working"), 0);
        }),
        attrs: { "data-side": String(x.hero) },
      });
      sideList.append(card);
    }
    host.append(
      sideList,
      uxKey(
        t("人の画面で選ぶ", "Choose on the staff screen"),
        () => (d.drop(), v.openSide()),
        { kind: "weak" },
      ),
    );
  };
  const shopSec = () => {
    if (r.shops.length) {
      host.append(
        bHead(
          t(
            `${mark()} 売上 0 のお店を閉める`,
            `${no}. Close shops with no sales`,
          ),
          { ico: "shop" },
        ),
      );
      const list = el("div.uxp-list");
      for (const x of r.shops) {
        let armed = false;
        const key = uxKey(
          t("閉める", "Close"),
          () => {
            if (!armed) {
              armed = true;
              setText(key, t("もう一度で閉める", "Tap again to close"));
              later(3000, () => {
                armed = false;
                setText(key, t("閉める", "Close"));
              });
              return;
            }
            const g = v.closeShop(x.uid);
            if (g == null) return uxSfx("deny");
            done(card, t("閉店", "Closed"), g);
          },
          { kind: "danger" },
        );
        const card: HTMLElement = uxpCard({
          pic: el("span.uxb-cut", bIcon("shop", { scale: 2 })),
          name: v.shopName(x.uid),
          desc: t(
            `維持費 −${B.money(x.upkeep)}／月 が止まる・+${B.money(x.back)} 戻る`,
            `Stops −${B.money(x.upkeep)}/mo upkeep · +${B.money(x.back)} back`,
          ),
          right: key,
          attrs: { "data-close": String(x.uid) },
        });
        list.append(card);
      }
      host.append(list);
    }
  };
  const dumpSec = () => {
    if (r.mats.n + r.goods.n > 0) {
      host.append(
        bHead(
          t(`${mark()} 置き場所の品を手放す`, `${no}. Sell off stored items`),
          { ico: "box" },
        ),
      );
      host.append(
        el(
          "p.uxb-dim",
          t(
            "問屋に 3 割の値で引き取ってもらいます。置き場所が空くと、止まっていた製造が動きます。",
            "A wholesaler takes them at 30%. Freeing space restarts stalled production.",
          ),
        ),
      );
      const list = el("div.uxp-list");
      for (const [what, n, back, name] of [
        ["mats", r.mats.n, r.mats.back, t("素材", "Materials")],
        [
          "goods",
          r.goods.n,
          r.goods.back,
          t("運ぶ前の商品", "Goods waiting to ship"),
        ],
      ] as const) {
        if (n <= 0) continue;
        const card: HTMLElement = uxpCard({
          pic: el("span.uxb-cut", bIcon("box", { scale: 2 })),
          name,
          desc: t(`${n} 個 → +${B.money(back)}`, `${n} → +${B.money(back)}`),
          right: uxKey(t("手放す", "Sell off"), () =>
            done(card, t("済み", "Done"), v.dump(what)),
          ),
          attrs: { "data-dump": what },
        });
        list.append(card);
      }
      host.append(list);
    }
  };
  // 置き場所がいっぱいで製造が止まっているときは、手放すを先に（いちばん効く手）
  for (const f of v.full
    ? [dumpSec, sideSec, shopSec]
    : [sideSec, shopSec, dumpSec])
    f();
  if (!isCalm()) uxSfx("open");
}
